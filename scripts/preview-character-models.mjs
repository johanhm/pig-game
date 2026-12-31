import { build } from "vite";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const out = resolve(process.argv[2] ?? "/tmp/pig-game-character-preview");
await mkdir(out, { recursive: true });
const result = await build({
  configFile: false,
  logLevel: "silent",
  build: {
    write: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: resolve("tests/fixtures/character-models/harness.ts"),
      name: "PigCharacterGallery",
      formats: ["iife"],
    },
  },
});
const bundles = Array.isArray(result) ? result : [result];
let script = "";
for (const output of bundles)
  if ("output" in output)
    for (const chunk of output.output)
      if (chunk.type === "chunk" && chunk.isEntry) script = chunk.code;
assert(script, "Gallery bundle missing");
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1376, height: 1376 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route("http://127.0.0.1:4299/characters", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden;background:#d9dedb}canvas{display:block}</style>',
    }),
  );
  await page.goto("http://127.0.0.1:4299/characters");
  await page.addScriptTag({ content: script });
  const metrics = await page.evaluate(() => globalThis.PigCharacterGallery.render(false));
  await page.screenshot({ path: resolve(out, "front.png") });
  await page.evaluate(() => globalThis.PigCharacterGallery.render(true));
  await page.screenshot({ path: resolve(out, "back.png") });
  await page.evaluate(() => globalThis.PigCharacterGallery.dispose());
  assert.deepEqual(errors, []);
  assert.equal(metrics.length, 16);
  await writeFile(resolve(out, "metrics.json"), JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify({ models: metrics.length, output: out, pageErrors: errors }));
} finally {
  await browser.close();
}
