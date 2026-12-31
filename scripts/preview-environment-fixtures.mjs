import { build } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const out = resolve(process.argv[2] ?? "/tmp/pig-game-environment-fixtures");
await mkdir(out, { recursive: true });
const result = await build({
  configFile: false,
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
  logLevel: "silent",
  build: {
    write: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: resolve("tests/fixtures/environment-models/fixtures.tsx"),
      name: "PigEnvironmentFixtures",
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
assert(script);
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1364, height: 600 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(String(e));
    console.error(String(e));
  });
  await page.route("http://127.0.0.1:4398/fixtures", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><style>body{margin:0}.world-sign-label{display:flex;flex-direction:column;text-align:center;white-space:nowrap;font:bold 16px Arial;color:#382d20}</style>',
    }),
  );
  await page.goto("http://127.0.0.1:4398/fixtures");
  await page.addScriptTag({ content: script });
  await page.waitForFunction(
    () => globalThis.document.querySelectorAll('[data-rendered="true"]').length === 2,
  );
  await page.screenshot({ path: resolve(out, "fixtures.png") });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ output: out, pageErrors: errors }));
} finally {
  await browser.close();
}
