import { build } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const out = resolve(process.argv[2] ?? "/tmp/mining-hud-preview");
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
      entry: resolve("tests/fixtures/mining-drive-ui/harness.tsx"),
      name: "MiningHudFixture",
      formats: ["iife"],
    },
  },
});
let script = "",
  css = "";
for (const bundle of Array.isArray(result) ? result : [result])
  if ("output" in bundle)
    for (const chunk of bundle.output) {
      if (chunk.type === "chunk" && chunk.isEntry) script = chunk.code;
      if (chunk.type === "asset" && chunk.fileName.endsWith(".css")) css += String(chunk.source);
    }
assert(script && css);
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const fixtureCSS = `*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{font:14px system-ui}.mining-ui-fixture{position:relative;width:100vw;height:100dvh;overflow:hidden;background:radial-gradient(ellipse at 50% 46%,#50675d,#172f2b 62%,#122423);}.mining-ui-fixture-label{position:absolute;top:8px;left:8px;padding:8px;color:#fff4db;background:#20342e;border:1px solid #b98a42;border-radius:6px;max-width:95%;z-index:30}.mining-ui-fixture-world,.mining-ui-fixture-return{position:absolute;top:38%;left:50%;transform:translate(-50%,-50%);background:#243d31;color:#f5e8ce;border:1px solid #ba9a5c;padding:12px;border-radius:10px}.mining-ui-fixture-return{z-index:35;top:48%}`;
const evidence = [];
async function probe(page, key, value) {
  await page.waitForFunction(
    ({ key, value }) =>
      JSON.stringify(
        JSON.parse(
          globalThis.document.querySelector("#mining-probe")?.getAttribute("data-value") || "{}",
        )[key],
      ) === JSON.stringify(value),
    { key, value },
  );
}
async function shot(page, name) {
  const layout = await page.evaluate(() => ({
    w: globalThis.innerWidth,
    h: globalThis.innerHeight,
    sw: globalThis.document.documentElement.scrollWidth,
    sh: globalThis.document.documentElement.scrollHeight,
    buttons: [...globalThis.document.querySelectorAll(".game-button")]
      .filter((b) => b.getClientRects().length)
      .map((b) => {
        const r = b.getBoundingClientRect();
        return {
          name: b.getAttribute("aria-label") || b.textContent,
          x: r.x,
          y: r.y,
          w: r.width,
          h: r.height,
        };
      }),
  }));
  assert(layout.sw <= layout.w + 1 && layout.sh <= layout.h + 1);
  assert(
    layout.buttons.every(
      (b) =>
        b.w >= 43.99 &&
        b.h >= 43.99 &&
        b.x >= -1 &&
        b.y >= -1 &&
        b.x + b.w <= layout.w + 1 &&
        b.y + b.h <= layout.h + 1,
    ),
    JSON.stringify({ name, layout }),
  );
  evidence.push({ name, layout });
  await page.screenshot({ path: resolve(out, `${name}.png`) });
}
async function center(page, name) {
  const rect = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert(rect);
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
}
try {
  for (const viewport of [
    { name: "desktop", w: 1366, h: 768, mobile: false },
    { name: "portrait", w: 390, h: 844, mobile: true },
    { name: "compact", w: 320, h: 568, mobile: true },
    { name: "landscape", w: 844, h: 390, mobile: true },
  ]) {
    const context = await browser.newContext({
      viewport: { width: viewport.w, height: viewport.h },
      deviceScaleFactor: 1,
      isMobile: viewport.mobile,
      hasTouch: viewport.mobile,
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    );
    await page.addStyleTag({ content: css + fixtureCSS });
    await page.addScriptTag({ content: script });
    await page.getByRole("button", { name: "Gräv på" }).waitFor();
    await shot(page, viewport.name);
    await page.getByRole("button", { name: "Nedåt" }).click();
    await probe(page, "aim", "down");
    await page.getByRole("button", { name: "Gräv på" }).click();
    await probe(page, "dig", true);
    const target = await center(page, "Kör framåt");
    if (viewport.mobile) {
      const cdp = await context.newCDPSession(page);
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ ...target, id: 1 }],
      });
      await probe(page, "held", ["up"]);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
      await probe(page, "held", []);
    } else {
      await page.mouse.move(target.x, target.y);
      await page.mouse.down();
      await probe(page, "held", ["up"]);
      await page.mouse.up();
      await probe(page, "held", []);
    }
    await page.getByRole("button", { name: "Världsyta" }).click();
    await probe(page, "events", ["world"]);
    await page.getByRole("button", { name: "Skanner" }).click();
    await probe(page, "paused", true);
    await probe(page, "held", []);
    assert.equal(await page.getByRole("button", { name: "Kör framåt" }).count(), 0);
    await page.getByRole("button", { name: "Återgå" }).click();
    await page.getByRole("button", { name: "Hämta tillbaka borren" }).click();
    await probe(page, "events", ["world", "scanner", "recall"]);
    await page.getByRole("button", { name: "Kliva ur borren" }).click();
    await probe(page, "closed", true);
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await browser.close();
}
await writeFile(resolve(out, "metrics.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ screenshots: evidence.length, nativeTouch: true, allBounds: true }));
