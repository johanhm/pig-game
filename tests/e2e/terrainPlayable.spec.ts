import { test, expect } from "@playwright/test";
import { build } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
const bundle = new Map<string, { body: string | Uint8Array; contentType: string }>();
test.beforeAll(async () => {
  const results = await build({
    configFile: false,
    plugins: [react()],
    base: "/__terrain-playable/",
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      rollupOptions: { input: resolve("tests/e2e/fixtures/terrainPlayable.html") },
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
  if (![...bundle.keys()].some((key) => key.endsWith("terrainPlayable.html")))
    throw Error("Missing terrain fixture HTML");
});
test("real V4 mountain terrain, keyboard movement, shovel hole and durable reload", async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/__terrain-playable/**", (route) => {
    const key = new URL(route.request().url()).pathname.slice("/__terrain-playable/".length);
    const asset = bundle.get(key);
    if (!asset) return route.fulfill({ status: 404, body: "missing fixture asset " + key });
    return route.fulfill({
      contentType: asset.contentType,
      body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
    });
  });
  const html = [...bundle.keys()].find((key) => key.endsWith("terrainPlayable.html"))!;
  await page.goto("/__terrain-playable/" + html);
  const status = page.getByLabel("Terrängstatus");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(status).toHaveAttribute("data-ready", "true");
  await expect
    .poll(async () => Number(await status.getAttribute("data-drawable")))
    .toBeGreaterThan(0);
  await expect(status).toHaveAttribute("data-worker-failures", "0");
  await expect(status).toHaveAttribute("data-worker-pending", "0");
  await expect
    .poll(async () => {
      const selected = Number(await status.getAttribute("data-selected")),
        resident = Number(await status.getAttribute("data-resident"));
      return selected > 0 && selected === resident;
    })
    .toBe(true);
  await expect(status).toHaveAttribute("data-distant-pending", "false");
  await expect(status).toHaveAttribute("data-distant-failed", "false");
  await expect
    .poll(async () => Number(await status.getAttribute("data-distant-columns")))
    .toBeGreaterThan(0);
  await expect
    .poll(async () => Number(await status.getAttribute("data-distant-triangles")))
    .toBeGreaterThan(0);
  await expect(status).toHaveAttribute("data-target-material", String(1));
  const cell = (await status.getAttribute("data-target-cell"))!.split(",").map(Number);
  expect(cell).toHaveLength(3);
  const beforePose = (await status.getAttribute("data-feet"))!.split(",").map(Number);
  expect(beforePose[1]).toBeGreaterThan(20);
  await page.screenshot({ path: testInfo.outputPath("terrain-before.png") });
  await page.keyboard.press("e");
  await expect(page.getByRole("status")).toContainText("Grävt!");
  await expect(page.getByLabel("Sparad terräng")).toHaveAttribute("data-terrain-revision", "1");
  await expect(page.getByLabel("Sparad terräng")).toHaveAttribute("data-resource-count", "1");
  await expect(status).toHaveAttribute("data-scene-revision", "1");
  await expect(status).toHaveAttribute("data-worker-pending", "0");
  await expect
    .poll(async () => {
      const selected = Number(await status.getAttribute("data-selected")),
        resident = Number(await status.getAttribute("data-resident"));
      return selected > 0 && selected === resident;
    })
    .toBe(true);
  await expect(status).toHaveAttribute("data-distant-pending", "false");
  await expect(status).toHaveAttribute("data-ready", "true");
  await page.screenshot({ path: testInfo.outputPath("terrain-after.png") });
  // Direct readonly observation of actual browser database after player action.
  async function stored() {
    return page.evaluate(async (cell) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("pig-game-mountain-v4-playable-fixture", 1);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction(["worlds", "chunks", "resource-claims"], "readonly");
      const getAll = (store: string) =>
        new Promise<unknown[]>((resolve, reject) => {
          const request = tx.objectStore(store).getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const [worlds, chunks, claims] = await Promise.all([
        getAll("worlds"),
        getAll("chunks"),
        getAll("resource-claims"),
      ]);
      db.close();
      const chunk = cell.map((value) => Math.floor(value / 16)),
        local = cell.map((value, index) => value - chunk[index] * 16),
        index = local[0] + 16 * (local[1] + 16 * local[2]);
      const row = (
        chunks as { worldId: string; chunkKey: string; value: { cells: Record<string, number> } }[]
      ).find((row) => row.worldId === "playable-terrain" && row.chunkKey === chunk.join(","));
      return { worlds, claims, material: row?.value.cells[index] };
    }, cell);
  }
  const first = await stored();
  expect(first.material).toBe(0);
  expect(first.worlds).toMatchObject([
    { spec: { generatorVersion: 4, rawGeneratorVersion: 3, siteBaseVersion: 2 } },
  ]);
  expect(first.claims).toHaveLength(1);
  // Actual movement is not a debug teleport.
  // Move beside the excavated cell, then genuinely climb the mountain slope.
  await page.keyboard.down("d");
  try {
    await expect
      .poll(async () => Number((await status.getAttribute("data-feet"))!.split(",")[0]))
      .toBeGreaterThan(beforePose[0] + 0.8);
  } finally {
    await page.keyboard.up("d");
  }
  await page.keyboard.down("w");
  try {
    await expect
      .poll(async () => Number((await status.getAttribute("data-feet"))!.split(",")[1]), {
        timeout: 20000,
      })
      .toBeGreaterThan(beforePose[1] + 1.5);
  } finally {
    await page.keyboard.up("w");
  }
  await page.screenshot({ path: testInfo.outputPath("terrain-climb.png") });
  await page.reload();
  await expect(status).toHaveAttribute("data-ready", "true");
  await expect(page.getByLabel("Sparad terräng")).toHaveAttribute("data-resource-count", "1");
  await expect(page.getByLabel("Sparad terräng")).toHaveAttribute("data-terrain-revision", "1");
  expect(await stored()).toEqual(first);
  expect(errors).toEqual([]);
});

test("fresh V4 hub sees actual generated distant mountain relief, not a backdrop", async ({
  page,
}, testInfo) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/__terrain-playable/**", (route) => {
    const key = new URL(route.request().url()).pathname.slice("/__terrain-playable/".length),
      asset = bundle.get(key);
    if (!asset) return route.fulfill({ status: 404, body: "missing fixture asset " + key });
    return route.fulfill({
      contentType: asset.contentType,
      body: typeof asset.body === "string" ? asset.body : Buffer.from(asset.body),
    });
  });
  const html = [...bundle.keys()].find((key) => key.endsWith("terrainPlayable.html"))!;
  await page.goto("/__terrain-playable/" + html + "?view=hub");
  const status = page.getByLabel("Terrängstatus");
  await expect(page.locator("canvas")).toBeVisible();
  await expect(status).toHaveAttribute("data-ready", "true");
  await expect
    .poll(async () => Number(await status.getAttribute("data-distant-columns")))
    .toBeGreaterThan(0);
  await expect(status).toHaveAttribute("data-worker-pending", "0");
  await expect
    .poll(async () => {
      const selected = Number(await status.getAttribute("data-selected")),
        resident = Number(await status.getAttribute("data-resident"));
      return selected > 0 && selected === resident;
    })
    .toBe(true);
  await expect(status).toHaveAttribute("data-distant-pending", "false");
  await expect(status).toHaveAttribute("data-distant-failed", "false");
  const feet = (await status.getAttribute("data-feet"))!.split(",").map(Number);
  const high = Number(await status.getAttribute("data-distant-max-y"));
  expect(high - feet[1]).toBeGreaterThanOrEqual(40);
  await expect(page.getByLabel("Sparad terräng")).toHaveAttribute("data-terrain-revision", "0");
  await page.screenshot({ path: testInfo.outputPath("hub-mountain-skyline.png") });
  expect(errors).toEqual([]);
});
