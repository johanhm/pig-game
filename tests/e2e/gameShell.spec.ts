import { test, expect } from "@playwright/test";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
const bundle = new Map<string, { body: string | Uint8Array; contentType: string }>();
test.beforeAll(async () => {
  const results = await build({
    configFile: false,
    plugins: [react()],
    base: "/__game-shell/",
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve("tests/e2e/fixtures/gameShell.html") },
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
  if (![...bundle.keys()].some((key) => key.endsWith("gameShell.html")))
    throw Error("Missing game shell fixture HTML");
});

async function openFixture(page: import("@playwright/test").Page) {
  await page.route("**/__game-shell/**", (route) => {
    const key = new URL(route.request().url()).pathname.slice("/__game-shell/".length),
      asset = bundle.get(key);
    if (!asset && /^portraits\/[a-z0-9-]+\.svg$/.test(key))
      return route.fulfill({ path: resolve("public", key), contentType: "image/svg+xml" });
    if (!asset) return route.fulfill({ status: 404, body: "missing fixture asset " + key });
    return route.fulfill({
      contentType: asset.contentType,
      body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
    });
  });
  await page.goto("/__game-shell/" + [...bundle.keys()].find((k) => k.endsWith("gameShell.html"))!);
}
test("native full viewport shell and real canvas pointer input across sizes", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openFixture(page);
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: /Johan/ }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByRole("button", { name: "Börja" }).click();
  await expect(page.locator("canvas")).toBeVisible();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [430, 932],
    [844, 390],
    [1024, 768],
    [1366, 768],
    [1920, 1080],
    [2560, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => {
        return page.evaluate(() => {
          const r = document.querySelector("canvas")!.getBoundingClientRect();
          return (
            Math.abs(r.width - innerWidth) <= 1 &&
            Math.abs(r.height - innerHeight) <= 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1 &&
            document.documentElement.scrollWidth <= innerWidth + 1
          );
        });
      })
      .toBe(true);
    if (width === 390 || width === 844 || width === 1366)
      await page.screenshot({ path: info.outputPath(`world-${width}x${height}.png`) });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.mouse.click(683, 384);
  await expect(page.getByTestId("hits")).toHaveText("1");
  const canvas = await page.locator("canvas").elementHandle();
  await page.getByRole("button", { name: "Paus" }).click();
  await expect(page.getByRole("dialog", { name: "Paus" })).toBeVisible();
  await page.keyboard.press("e");
  await expect(page.getByTestId("hits")).toHaveText("1");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Paus" })).toBeFocused();
  expect(await canvas!.evaluate((el) => el === document.querySelector("canvas"))).toBe(true);
  await page.getByRole("button", { name: "Anteckningsbok" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.locator(".pig-modal-body").evaluate((el) => el.scrollHeight > el.clientHeight))
    .toBe(true);
  await page.locator(".pig-modal-body").evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(page.getByRole("button", { name: "Stäng" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("notebook-mobile.png") });
  await page.getByRole("button", { name: "Stäng" }).click();
  await page.setViewportSize({ width: 1366, height: 768 });
  const fullscreen = page.getByRole("button", { name: "Helskärm", exact: true });
  await fullscreen.click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.getByRole("button", { name: "Avsluta helskärm" }).click();
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  expect(errors).toEqual([]);
});
test("fullscreen rejection truthfully keeps viewport and touch can start menu", async ({
  browser,
}, info) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() => {
    Element.prototype.requestFullscreen = () => Promise.reject(new Error("denied"));
  });
  await openFixture(page);
  await page.screenshot({ path: info.outputPath("title-mobile.png") });
  const fullscreen = page.getByRole("button", { name: "Helskärm", exact: true });
  await fullscreen.tap();
  await expect(page.getByText(/Helskärm inte tillgänglig/)).toBeVisible();
  await page.getByRole("button", { name: "Nytt äventyr" }).tap();
  await page.getByRole("button", { name: /Jennie/ }).tap();
  await page.screenshot({ path: info.outputPath("character-mobile.png") });
  await page.getByRole("button", { name: "Nästa" }).tap();
  await page.screenshot({ path: info.outputPath("seed-mobile.png") });
  await expect(page.getByLabel("Världsfrö")).toHaveCSS("user-select", "text");
  await page.getByRole("button", { name: "Börja" }).tap();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.locator(".pig-shell")).toHaveCSS("user-select", "none");
  await expect(page.locator("canvas")).toHaveCSS("touch-action", "none");
  await page.touchscreen.tap(195, 422);
  await expect(page.getByTestId("hits")).toHaveText("1");
  await page.getByRole("button", { name: "Paus" }).tap();
  await expect(page.getByRole("dialog", { name: "Paus" })).toBeVisible();
  await page.getByRole("button", { name: "Inställningar" }).tap();
  await page.getByLabel("Större text").check();
  await expect(page.locator(".pig-shell")).toHaveAttribute("data-large-text", "true");
  await page.screenshot({ path: info.outputPath("settings-mobile.png") });
  await context.close();
});

test("unsupported fullscreen still fills the visible browser viewport", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(document, "fullscreenEnabled", { value: false }),
  );
  await openFixture(page);
  await expect(page.getByText("Webbläsarvy")).toBeVisible();
  await expect(page.getByRole("button", { name: "Helskärm", exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(
    true,
  );
});
