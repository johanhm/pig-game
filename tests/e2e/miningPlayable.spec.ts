import { test, expect } from "@playwright/test";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const bundle = new Map<string, { body: string | Uint8Array; contentType: string }>();
test.beforeAll(async () => {
  const results = await build({
    configFile: false,
    plugins: [react()],
    base: "/__mining-playable/",
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve("tests/e2e/fixtures/miningPlayable.html") },
    },
  });
  for (const output of Array.isArray(results) ? results : [results])
    if ("output" in output)
      for (const item of output.output) {
        const contentType = item.fileName.endsWith(".html")
          ? "text/html"
          : item.fileName.endsWith(".css")
            ? "text/css"
            : "application/javascript";
        bundle.set(item.fileName, {
          body:
            item.type === "chunk"
              ? item.code
              : typeof item.source === "string"
                ? item.source
                : new Uint8Array(item.source),
          contentType,
        });
      }
});
test("actual V4 streamed drill and scanner, persisted excavation/shovel/build and safe recall", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/__mining-playable/**", (route) => {
    const key = new URL(route.request().url()).pathname.slice("/__mining-playable/".length);
    const asset = bundle.get(key);
    if (!asset) return route.fulfill({ status: 404, body: "Missing fixture asset " + key });
    return route.fulfill({
      contentType: asset.contentType,
      body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
    });
  });
  const html = [...bundle.keys()].find((key) => key.endsWith("miningPlayable.html"));
  if (!html) throw Error("Missing mining fixture HTML");
  const url = "/__mining-playable/" + html;
  await page.goto(url);
  const status = page.locator("output");
  const number = async (name: string) => Number(await status.getAttribute("data-" + name));
  const point = async (name: string) =>
    (await status.getAttribute("data-" + name))!.split(",").map(Number);
  await expect(page.locator("canvas")).toBeVisible();
  await expect(status).toHaveAttribute("data-generator", "4");
  await expect.poll(() => number("ready-count"), { timeout: 45_000 }).toBeGreaterThanOrEqual(4);
  const dock = await point("dock");
  expect(dock[1] - (await point("player"))[1]).toBeCloseTo(1.25, 8);
  await expect(page.getByRole("button", { name: "Kliv in" })).toBeEnabled({ timeout: 45_000 });
  await page.getByRole("button", { name: "Kliv in" }).click();
  await expect(status).toHaveAttribute("data-occupied", "true");
  await page.screenshot({ path: testInfo.outputPath("boarded.png") });
  await page.getByRole("button", { name: "Kör framåt" }).click();
  await expect
    .poll(async () => (await point("body"))[2] - dock[2], { timeout: 60_000 })
    .toBeGreaterThanOrEqual(6.5);
  await page.getByRole("button", { name: "Stanna" }).click();
  await page.getByRole("button", { name: "Borra nedåt" }).click();
  await expect.poll(() => number("terrain-revision"), { timeout: 75_000 }).toBeGreaterThan(0);
  await expect.poll(() => number("stone"), { timeout: 100_000 }).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Stanna" }).click();
  await expect
    .poll(async () => dock[1] - (await point("body"))[1], { timeout: 45_000 })
    .toBeGreaterThan(2);
  expect((await point("heading"))[1]).toBeLessThan(-0.9);
  await page.getByRole("button", { name: "Skanna", exact: true }).click();
  await expect(page.getByRole("img", { name: /Grovt rutnät/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("drilled-and-scanner.png") });
  await page.getByRole("button", { name: "Hämta tillbaka" }).click();
  await expect(status).toHaveAttribute("data-recall", "false", { timeout: 45_000 });
  await expect.poll(() => point("body")).toEqual(dock);
  await expect.poll(() => point("heading")).toEqual([0, 0, 1]);
  await page.getByRole("button", { name: "Kliv ur" }).click();
  await expect(status).toHaveAttribute("data-occupied", "false");
  await expect(status).toHaveAttribute("data-status", "exited");
  const before = await number("terrain-revision");
  await page.getByRole("button", { name: "Gräv med spade" }).click();
  await expect.poll(() => number("terrain-revision")).toBe(before + 1);
  // Wait for actual new revision visible/occupancy before an object proposal.
  await expect.poll(() => number("ready-count")).toBeGreaterThanOrEqual(4);
  await page.getByRole("button", { name: "Bygg stenblock" }).click();
  await expect(status).toHaveAttribute("data-builds", "1");
  const terrain = await number("terrain-revision"),
    revision = await number("world-revision"),
    claims = await number("claims"),
    stone = await number("stone");
  expect(revision).toBe(terrain + 1);
  await page.screenshot({ path: testInfo.outputPath("built.png") });
  await page.reload();
  await expect(status).toHaveAttribute("data-generator", "4");
  await expect(status).toHaveAttribute("data-builds", "1");
  await expect.poll(() => number("terrain-revision")).toBe(terrain);
  await expect.poll(() => number("world-revision")).toBe(revision);
  await expect.poll(() => number("claims")).toBe(claims);
  await expect.poll(() => number("stone")).toBe(stone);
  await expect(status).toHaveAttribute("data-occupied", "false");
  expect(errors).toEqual([]);
});
