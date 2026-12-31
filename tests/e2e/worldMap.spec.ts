import { test, expect, type Page } from "@playwright/test";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
const bundle = new Map<string, { body: string | Uint8Array; contentType: string }>();
let fixtureBase: string;
test.beforeAll(async ({ baseURL }) => {
  if (!baseURL) throw Error("Missing configured production base URL");
  fixtureBase = new URL("__world-map/", baseURL.endsWith("/") ? baseURL : baseURL + "/").pathname;
  const results = await build({
    configFile: false,
    plugins: [react()],
    base: fixtureBase,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve("tests/e2e/fixtures/worldMap.html") },
    },
  });
  for (const output of Array.isArray(results) ? results : [results])
    if ("output" in output)
      for (const item of output.output) {
        const type = item.fileName.endsWith(".html")
          ? "text/html"
          : item.fileName.endsWith(".css")
            ? "text/css"
            : "application/javascript";
        if (item.type === "chunk")
          bundle.set(item.fileName, { body: item.code, contentType: type });
        else
          bundle.set(item.fileName, {
            body: typeof item.source === "string" ? item.source : new Uint8Array(item.source),
            contentType: type,
          });
      }
});
async function open(page: Page) {
  await page.route(
    (url) => url.pathname.startsWith(fixtureBase),
    (route) => {
      const key = new URL(route.request().url()).pathname.slice(fixtureBase.length),
        asset = bundle.get(key);
      if (asset)
        return route.fulfill({
          contentType: asset.contentType,
          body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
        });
      if (/^portraits\/[a-z0-9-]+\.svg$/.test(key))
        return route.fulfill({ path: resolve("public", key), contentType: "image/svg+xml" });
      if (/^assets\/models\/props\/[a-zA-Z0-9_/-]+\.(?:glb|json)$/.test(key))
        return route.fulfill({
          path: resolve("public", key),
          contentType: key.endsWith(".json") ? "application/json" : "model/gltf-binary",
        });
      return route.fulfill({ status: 404, body: "missing actual fixture asset " + key });
    },
  );
  const html = [...bundle.keys()].find((k) => k.endsWith("worldMap.html"));
  if (!html) throw Error("Missing actual map fixture");
  await page.goto(fixtureBase + html);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator('[aria-label="Kartprovsstatus"]')).toHaveAttribute(
    "data-ready",
    "true",
    { timeout: 45000 },
  );
}
const statusSelector = '[aria-label="Kartprovsstatus"]';
const mapRegion = (page: Page) => page.getByRole("region", { name: /Kartyta/ });
async function viewportIsBounded(page: Page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollHeight <= innerHeight + 1 &&
      document.documentElement.scrollWidth <= innerWidth + 1 &&
      document.body.scrollHeight <= innerHeight + 1 &&
      document.body.scrollWidth <= innerWidth + 1,
  );
}
test("actual V4 movement discovers map cells, true compass, map selection never moves player, checkpoint restore", async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  const status = page.locator(statusSelector);
  const initial = (await status.getAttribute("data-feet"))!.split(",").map(Number);
  await page.keyboard.down("s");
  try {
    await expect
      .poll(async () => Number(await status.getAttribute("data-visited")), { timeout: 35000 })
      .toBeGreaterThanOrEqual(2);
  } finally {
    await page.keyboard.up("s");
  }
  await expect(status).toHaveAttribute("data-ready", "true");
  const after = (await status.getAttribute("data-feet"))!.split(",").map(Number);
  expect(Math.hypot(after[0] - initial[0], after[2] - initial[2])).toBeGreaterThan(3);
  const visited = Number(await status.getAttribute("data-visited"));
  await expect(page.getByRole("img", { name: /Riktning S/ })).toBeVisible();
  await expect(page.locator(".pig-compass")).toHaveAttribute("data-bearing", "180");
  expect(await viewportIsBounded(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("map-hud-real-world.png") });
  await page.evaluate(() =>
    Object.assign(window, { mapFixtureCanvas: document.querySelector("canvas") }),
  );
  const mapButton = page.getByRole("button", { name: "Öppna karta" });
  await mapButton.click();
  const dialog = page.getByRole("dialog", { name: "Karta" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Markera Solgläntan" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Markera Tulpanfarmen" })).toHaveCount(0);
  const stationary = await status.getAttribute("data-feet");
  const viewport = mapRegion(page),
    center = await viewport.getAttribute("data-map-center"),
    span = Number(await viewport.getAttribute("data-map-span"));
  await viewport.focus();
  await page.keyboard.press("ArrowRight");
  await expect(viewport).not.toHaveAttribute("data-map-center", center!);
  await page.getByRole("button", { name: "Förstora karta" }).click();
  expect(Number(await viewport.getAttribute("data-map-span"))).toBeLessThan(span);
  await viewport.focus();
  await page.keyboard.press("Home");
  await expect(viewport).toHaveAttribute("data-map-center", center!);
  await dialog.getByRole("button", { name: "Markera Solgläntan" }).click();
  await expect(status).toHaveAttribute("data-selected", "map.site.solglantan");
  await expect(dialog).toContainText("Markerad: Solgläntan");
  await expect(status).toHaveAttribute("data-feet", stationary!);
  expect(await viewportIsBounded(page)).toBe(true);
  await page.screenshot({ path: info.outputPath("map-panel-real-world.png") });
  expect(
    await page.evaluate(
      () =>
        document.querySelector("canvas") ===
        (window as Window & { mapFixtureCanvas?: Element }).mapFixtureCanvas,
    ),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(mapButton).toBeFocused();
  await page.reload();
  await expect(status).toHaveAttribute("data-ready", "true", { timeout: 45000 });
  expect(Number(await status.getAttribute("data-visited"))).toBeGreaterThanOrEqual(visited);
  await expect(status).toHaveAttribute("data-selected", "map.site.solglantan");
  expect(errors).toEqual([]);
});
test("real touch drag pans the bounded map, zoom buttons work and narrow viewport never scrolls page", async ({
  browser,
  baseURL,
}, info) => {
  test.setTimeout(150000);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    baseURL,
  });
  const page = await context.newPage(),
    errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await open(page);
    await page.getByRole("button", { name: "Öppna karta" }).tap();
    const viewport = mapRegion(page);
    await expect(viewport).toBeVisible();
    const before = await viewport.getAttribute("data-map-center"),
      box = await viewport.boundingBox();
    if (!box) throw Error("Missing touch map region");
    const client = await context.newCDPSession(page),
      x = box.x + box.width * 0.5,
      y = box.y + box.height * 0.52;
    await client.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    await client.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: x - 45, y: y + 30, id: 1 }],
    });
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(viewport).not.toHaveAttribute("data-map-center", before!);
    await expect(viewport).toHaveAttribute("data-dragging", "false");
    const previousSpan = Number(await viewport.getAttribute("data-map-span"));
    await page.getByRole("button", { name: "Förstora karta" }).tap();
    expect(Number(await viewport.getAttribute("data-map-span"))).toBeLessThan(previousSpan);
    expect(await viewportIsBounded(page)).toBe(true);
    await page.screenshot({ path: info.outputPath("map-mobile-touch.png") });
    for (const size of [
      { width: 320, height: 568 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await expect.poll(() => viewportIsBounded(page)).toBe(true);
      await expect(page.getByRole("dialog", { name: "Karta" })).toBeVisible();
    }
    await page.screenshot({ path: info.outputPath("map-mobile-landscape.png") });
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
