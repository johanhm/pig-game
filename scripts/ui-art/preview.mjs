import { build } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const output = resolve(process.argv[2] ?? "/tmp/pig-game-ui-art");
await mkdir(output, { recursive: true });
const result = await build({
  configFile: false,
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
  base: "/",
  logLevel: "silent",
  build: {
    write: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: resolve("tests/fixtures/ui-art/harness.tsx"),
      name: "PigUiArtGallery",
      formats: ["iife"],
    },
  },
});
const bundles = Array.isArray(result) ? result : [result];
let script = "",
  css = "";
for (const bundle of bundles)
  if ("output" in bundle)
    for (const chunk of bundle.output) {
      if (chunk.type === "chunk" && chunk.isEntry) script = chunk.code;
      if (chunk.type === "asset" && chunk.fileName.endsWith(".css")) css += String(chunk.source);
    }
assert(script && css, "Art gallery requires actual component bundle and stylesheet");
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const fixtureCSS = `body{margin:0;font:14px system-ui}.art-grid-page{padding:24px;color:var(--game-ivory);background:var(--game-ink-panel)}.art-paper{color:var(--game-paper-ink);background:var(--game-paper)}h1{font:700 26px Georgia;margin:0 0 8px}h2{font:650 13px system-ui;letter-spacing:.08em;margin:19px 0 8px}.art-grid{display:grid;grid-template-columns:repeat(9,minmax(0,1fr));gap:7px}.art-icon-card{border:1px solid #b98a4260;border-radius:6px;min-height:84px;display:grid;place-items:center;padding:5px 2px;text-align:center;background:#101f1d2b}.art-paper .art-icon-card{background:#fff8e8}.art-icon-card div{display:flex;align-items:center;gap:14px}.art-icon-card code{font:10.5px system-ui;line-height:1.15;overflow-wrap:anywhere;max-width:100%}.art-states{padding:24px;background:var(--game-ink-panel);color:var(--game-ivory);min-height:720px}.art-buttons{padding:15px;display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-top:16px}.art-buttons h2{width:100%;margin:0}.art-panels{display:grid;grid-template-columns:repeat(4,1fr);gap:20px;margin-top:26px}.art-panels>div{padding:16px}.art-extras{display:flex;align-items:center;justify-content:space-between;margin-top:26px;gap:8px;flex-wrap:wrap}.art-title{color:var(--game-ivory)}@media(max-width:700px) and (orientation:portrait){.art-title-content{place-content:start center!important;padding-top:16px;gap:12px!important}.art-title-menu{padding:16px!important;gap:8px!important}}`;
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const network = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("request", (r) => network.push(r.url()));
  await page.route("http://127.0.0.1:4395/art", (r) =>
    r.fulfill({ contentType: "text/html", body: '<!doctype html><meta charset="utf-8">' }),
  );
  await page.route("http://127.0.0.1:4395/ui-art/title-countryside.svg", (r) =>
    r.fulfill({
      path: resolve("public/ui-art/title-countryside.svg"),
      contentType: "image/svg+xml",
    }),
  );
  for (const asset of ["title-countryside.webp", "title-countryside-mobile.webp"])
    await page.route(`http://127.0.0.1:4395/ui-art/${asset}`, (r) =>
      r.fulfill({ path: resolve("public/ui-art", asset), contentType: "image/webp" }),
    );
  await page.goto("http://127.0.0.1:4395/art");
  await page.addStyleTag({ content: css + fixtureCSS });
  await page.addScriptTag({ content: script });
  const counts = {};
  const failures = [];
  for (const background of ["dark", "paper"]) {
    await page.evaluate((view) => globalThis.PigUiArtGallery.render(view), background);
    await page.locator(`.art-${background}`).waitFor();
    const metrics = await page.locator("[data-art-card]").evaluateAll((cards) =>
      cards.map((card) => ({
        name: card.getAttribute("data-art-card"),
        svgs: Array.from(card.querySelectorAll("svg"), (svg) => {
          const b = svg.getBBox();
          return {
            width: svg.getBoundingClientRect().width,
            ink: [b.x, b.y, b.width, b.height],
            paths: svg.querySelectorAll("path").length,
          };
        }),
      })),
    );
    counts[background] = metrics.length;
    for (const { name, svgs } of metrics) {
      if (
        svgs.length !== 2 ||
        svgs[0].width !== 24 ||
        svgs[1].width !== 48 ||
        svgs.some(
          (s) =>
            s.paths === 0 ||
            !s.ink.every(Number.isFinite) ||
            s.ink[2] < 3 ||
            s.ink[3] < 3 ||
            s.ink[0] < -1.6 ||
            s.ink[1] < -1.6 ||
            s.ink[0] + s.ink[2] > 25.6 ||
            s.ink[1] + s.ink[3] > 25.6,
        )
      )
        failures.push({ name, svgs });
    }
    await page.screenshot({ path: resolve(output, `icons-${background}.png`), fullPage: true });
  }
  await page.evaluate(() => globalThis.PigUiArtGallery.render("states"));
  await page.locator("#states").waitFor();
  const readButton = async () =>
    page.locator("#secondary").evaluate((el) => ({
      background: globalThis.getComputedStyle(el).backgroundColor,
      border: globalThis.getComputedStyle(el).borderTopColor,
      outline: globalThis.getComputedStyle(el).outlineWidth,
      outlineStyle: globalThis.getComputedStyle(el).outlineStyle,
      outlineColor: globalThis.getComputedStyle(el).outlineColor,
      focusVisible: el.matches(":focus-visible"),
      width: el.getBoundingClientRect().width,
      height: el.getBoundingClientRect().height,
    }));
  const normal = await readButton();
  await page.locator("#secondary").hover();
  await page.waitForTimeout(140);
  const hover = await readButton();
  await page.mouse.down();
  await page.waitForTimeout(140);
  const pressed = await readButton();
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await page.locator("#primary").focus();
  await page.keyboard.press("Tab");
  await page.waitForTimeout(140);
  const focus = await readButton();
  await page.screenshot({ path: resolve(output, "controls-and-states.png"), fullPage: true });
  assert.notEqual(normal.background, hover.background);
  assert.notEqual(hover.background, pressed.background);
  assert.equal(focus.outline, "3px");
  assert.equal(focus.outlineStyle, "solid");
  assert.equal(focus.outlineColor, "rgb(120, 219, 238)");
  assert(focus.focusVisible);
  assert(normal.width >= 44 && normal.height >= 44);
  assert(await page.locator("#disabled").isDisabled());
  assert.equal(await page.locator("#selected").getAttribute("aria-pressed"), "true");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => globalThis.PigUiArtGallery.render("title"));
  await page.locator(".art-title").waitFor();
  await page.locator(".game-title-backdrop img").evaluate((el) => el.decode());
  await page.locator(".art-title").screenshot({ path: resolve(output, "title-art.png") });
  const desktopArt = await page
    .locator(".game-title-backdrop img")
    .evaluate((el) => ({ src: el.currentSrc, width: el.naturalWidth, height: el.naturalHeight }));
  assert(desktopArt.src.endsWith("/title-countryside.webp"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() =>
    globalThis.document
      .querySelector(".game-title-backdrop img")
      ?.currentSrc.endsWith("/title-countryside-mobile.webp"),
  );
  await page.locator(".game-title-backdrop img").evaluate((el) => el.decode());
  const mobileArt = await page
    .locator(".game-title-backdrop img")
    .evaluate((el) => ({ src: el.currentSrc, width: el.naturalWidth, height: el.naturalHeight }));
  await page.locator(".art-title").screenshot({ path: resolve(output, "title-mobile.png") });
  // In a fresh page deliberately fail only the WebP request: actual UI must
  // select the light authored fallback, not an external image or blank view.
  const fallback = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
  });
  const fallbackErrors = [];
  fallback.on("pageerror", (e) => fallbackErrors.push(String(e)));
  await fallback.route("http://127.0.0.1:4395/art", (r) =>
    r.fulfill({ contentType: "text/html", body: '<!doctype html><meta charset="utf-8">' }),
  );
  await fallback.route("http://127.0.0.1:4395/ui-art/*.webp", (r) => r.abort());
  await fallback.route("http://127.0.0.1:4395/ui-art/title-countryside.svg", (r) =>
    r.fulfill({
      path: resolve("public/ui-art/title-countryside.svg"),
      contentType: "image/svg+xml",
    }),
  );
  await fallback.goto("http://127.0.0.1:4395/art");
  await fallback.addStyleTag({ content: css + fixtureCSS });
  await fallback.addScriptTag({ content: script });
  await fallback.evaluate(() => globalThis.PigUiArtGallery.render("title"));
  await fallback.waitForFunction(() =>
    globalThis.document
      .querySelector(".game-title-backdrop img")
      ?.currentSrc.endsWith("/title-countryside.svg"),
  );
  await fallback.locator(".game-title-backdrop img").evaluate((el) => el.decode());
  const fallbackArt = await fallback
    .locator(".game-title-backdrop img")
    .evaluate((el) => ({ src: el.currentSrc, width: el.naturalWidth, height: el.naturalHeight }));
  assert.deepEqual(fallbackErrors, []);
  await fallback.close();

  const evidence = {
    counts,
    failures,
    states: { normal, hover, pressed, focus },
    titleArt: { desktop: desktopArt, mobile: mobileArt, fallback: fallbackArt },
    pageErrors: errors,
    network,
  };
  await writeFile(resolve(output, "metrics.json"), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
  assert.equal(counts.dark, counts.paper);
  assert(counts.dark >= 150);
  assert.deepEqual(failures, []);
  assert.deepEqual(errors, []);
  assert(
    network.every((url) => url.startsWith("http://127.0.0.1:4395/")),
    "No third-party asset requests",
  );
} finally {
  await browser.close();
}
