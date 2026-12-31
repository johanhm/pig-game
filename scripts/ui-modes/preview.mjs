import { build } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
const output = resolve(process.argv[2] ?? "/tmp/pig-game-ui-modes");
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
      entry: resolve("tests/fixtures/ui-modes/harness.tsx"),
      name: "PigUiModeGallery",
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
assert(script && css, "Mode gallery requires actual component bundle and stylesheet");
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const fixtureCSS = `*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden;font:14px system-ui}.mode-fixture{position:relative;width:100vw;height:100dvh;overflow:hidden;background:#5d8265}.mode-fixture-space{position:absolute;inset:0;background:radial-gradient(circle at 54% 46%,#406a82 0 15%,#17334c 16% 28%,#101f2a 29% 42%,#081322 65%)}.mode-fixture-switch{position:absolute;z-index:50;top:8px;left:8px;padding:8px;background:#20342ee8;color:#fff5df;border:1px solid #b98a42;border-radius:6px;max-width:calc(100% - 16px)}.mode-fixture-switch select{margin-left:7px;min-height:32px}.mode-fixture-world-target{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);opacity:.2;padding:8px;border:1px dashed #fff5df;background:#20342e;color:#fff5df}.mode-fixture-tools{position:absolute;bottom:15px;left:50%;transform:translateX(-50%);max-width:calc(100% - 16px);z-index:20}.mode-fixture-pouch{position:absolute;inset:0;display:grid;place-items:center;z-index:30;background:#101f1d55}.mode-fixture-tool-help{position:absolute;right:10px;bottom:90px;padding:5px;z-index:20}@media(max-width:620px){.mode-fixture-tools{bottom:15px}.mode-fixture-switch{font-size:11px;top:4px;padding:3px}.mode-fixture-switch select{min-height:28px}.mode-fixture-tool-help{bottom:86px}}`;
async function setup(context) {
  const page = await context.newPage();
  const errors = [];
  const network = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("request", (r) => network.push(r.url()));
  await page.route("http://127.0.0.1:4394/modes", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
    }),
  );
  for (const asset of [
    "title-countryside.webp",
    "title-countryside-mobile.webp",
    "title-countryside.svg",
  ])
    await page.route(`http://127.0.0.1:4394/ui-art/${asset}`, (r) =>
      r.fulfill({
        path: resolve("public/ui-art", asset),
        contentType: asset.endsWith(".svg") ? "image/svg+xml" : "image/webp",
      }),
    );
  await page.goto("http://127.0.0.1:4394/modes");
  await page.addStyleTag({ content: css + fixtureCSS });
  await page.addScriptTag({ content: script });
  return { page, errors, network };
}
async function mode(page, name) {
  await page.evaluate((name) => globalThis.PigUiModeGallery.render(name), name);
  await page.locator(`.mode-fixture[data-mode="${name}"]`).waitFor();
  await page.waitForTimeout(100);
}
async function probe(page, key) {
  return page
    .locator("#mode-probe")
    .evaluate((el, key) => JSON.parse(el.getAttribute("data-value") || "{}")[key], key);
}
async function waitProbe(page, key, expected) {
  await page.waitForFunction(
    ({ key, expected }) =>
      JSON.stringify(
        JSON.parse(
          globalThis.document.querySelector("#mode-probe")?.getAttribute("data-value") || "{}",
        )[key],
      ) === JSON.stringify(expected),
    { key, expected },
  );
}
async function layout(page) {
  return page.evaluate(() => ({
    width: globalThis.innerWidth,
    height: globalThis.innerHeight,
    scrollWidth: globalThis.document.documentElement.scrollWidth,
    scrollHeight: globalThis.document.documentElement.scrollHeight,
    overflow: globalThis.getComputedStyle(globalThis.document.body).overflow,
    buttons: [...globalThis.document.querySelectorAll(".game-button")]
      .filter(
        (b) => b.getClientRects().length && globalThis.getComputedStyle(b).visibility !== "hidden",
      )
      .map((b) => {
        const r = b.getBoundingClientRect();
        return {
          label: b.getAttribute("aria-label") || b.textContent,
          width: r.width,
          height: r.height,
          x: r.x,
          y: r.y,
        };
      }),
  }));
}
async function shot(page, kind, name, evidence) {
  const l = await layout(page);
  assert(
    l.scrollWidth <= l.width + 1 && l.scrollHeight <= l.height + 1,
    `${kind}/${name} root scroll`,
  );
  assert(
    l.buttons.every((b) => b.width >= 43 && b.height >= 43),
    `${kind}/${name} touch target`,
  );
  assert(
    l.buttons.every(
      (b) =>
        b.x >= -1 && b.y >= -1 && b.x + b.width <= l.width + 1 && b.y + b.height <= l.height + 1,
    ),
    `${kind}/${name} controls outside viewport`,
  );
  evidence.push({ device: kind, mode: name, layout: l });
  await page.screenshot({ path: resolve(output, `${kind}-${name}.png`) });
}
async function center(page, name) {
  const b = await page.getByRole("button", { name, exact: true }).boundingBox();
  assert(b);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
const evidence = [];
try {
  const desktop = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
  });
  const d = await setup(desktop);
  const page = d.page;
  await mode(page, "volvo");
  await shot(page, "desktop", "volvo", evidence);
  const gas = await center(page, "Gasa");
  await page.mouse.move(gas.x, gas.y);
  await page.mouse.down();
  await waitProbe(page, "input", ["up"]);
  await page.getByRole("button", { name: "Gasa" }).dispatchEvent("pointercancel", { pointerId: 1 });
  await page.mouse.up();
  await waitProbe(page, "input", []);
  await page.getByRole("button", { name: "Världsyta" }).click();
  assert.equal(await probe(page, "world"), 1);
  await page.getByRole("button", { name: "Tuta" }).click();
  assert.equal(await probe(page, "horn"), true);
  await page.getByRole("button", { name: "Hoppa ur Volvon" }).click();
  await page.locator('[data-mode="tools"]').waitFor();
  await mode(page, "tractor");
  await page.getByRole("button", { name: "Koppla släp" }).click();
  await page.getByText("Släpet är kopplat. Hämta höet.").waitFor();
  await page.getByRole("button", { name: "Lasta hö" }).click();
  await page.getByText("Hö på släpet! Kör till avlastningen.").waitFor();
  await page.getByRole("button", { name: "Lämna hö" }).click();
  await page.getByText("Hö på släpet! Kör till avlastningen.").waitFor();
  await page.getByRole("button", { name: "Starta tidtagning" }).click();
  await page.getByText(/Tid: 0.0 s/).waitFor();
  await shot(page, "desktop", "tractor", evidence);
  await page.keyboard.down("w");
  await page.waitForFunction(
    () =>
      JSON.parse(
        globalThis.document.querySelector("#mode-probe")?.getAttribute("data-value") || "{}",
      ).input?.up === true,
  );
  await mode(page, "rocket");
  await page.keyboard.up("w");
  await waitProbe(page, "input", { horizontal: 0, vertical: 0 });
  await page.getByRole("button", { name: "Starta!" }).click();
  await page.getByRole("button", { name: "Åk hem" }).waitFor();
  await shot(page, "desktop", "rocket", evidence);
  await mode(page, "playground");
  await shot(page, "desktop", "playground", evidence);
  const roll = await center(page, "Rulla höger");
  await page.mouse.move(roll.x, roll.y);
  await page.mouse.down();
  await waitProbe(page, "playground", { x: 1, z: 0 });
  await page.mouse.up();
  await waitProbe(page, "playground", { x: 0, z: 0 });
  for (const name of ["ball", "scale", "gate", "fika", "tools", "pouch"]) {
    await mode(page, name);
    await shot(page, "desktop", name, evidence);
  }
  await mode(page, "ball");
  await page.getByRole("button", { name: "Ned" }).click();
  await page.getByRole("img", { name: /Boll på rad 4/ }).waitFor();
  assert.deepEqual(d.errors, []);
  assert(d.network.every((url) => url.startsWith("http://127.0.0.1:4394/")));
  await desktop.close();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
  });
  const m = await setup(mobile);
  const phone = m.page;
  const cdp = await mobile.newCDPSession(phone);
  await mode(phone, "volvo");
  await shot(phone, "mobile", "volvo", evidence);
  const throttle = await center(phone, "Gasa");
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: throttle.x, y: throttle.y, id: 1 }],
  });
  await waitProbe(phone, "input", ["up"]);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  await waitProbe(phone, "input", []);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: throttle.x, y: throttle.y, id: 2 }],
  });
  await waitProbe(phone, "input", ["up"]);
  await mode(phone, "tractor");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitProbe(phone, "volvo", []);
  await waitProbe(phone, "input", {
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
  });
  await phone.getByRole("button", { name: "Koppla släp" }).tap();
  await phone.getByRole("button", { name: "Lasta hö" }).tap();
  await phone.getByText("Hö på släpet! Kör till avlastningen.").waitFor();
  await phone.getByRole("button", { name: "Starta tidtagning" }).tap();
  await shot(phone, "mobile", "tractor", evidence);
  await mode(phone, "rocket");
  await phone.getByRole("button", { name: "Starta!" }).tap();
  await phone.getByRole("button", { name: "Åk hem" }).waitFor();
  await shot(phone, "mobile", "rocket", evidence);
  const right = await center(phone, "Höger");
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: right.x, y: right.y, id: 3 }],
  });
  await waitProbe(phone, "input", { horizontal: 1, vertical: 0 });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await waitProbe(phone, "input", { horizontal: 0, vertical: 0 });
  for (const name of ["playground", "ball", "scale", "gate", "fika", "tools", "pouch"]) {
    await mode(phone, name);
    await shot(phone, "mobile", name, evidence);
  }
  await mode(phone, "tools");
  await phone.getByRole("button", { name: "Fler verktyg" }).tap();
  await phone.getByRole("button", { name: "Bygg", exact: true }).tap();
  await waitProbe(phone, "tool", "Bygg");
  await phone
    .getByRole("button", { name: "Bygg", exact: true })
    .getAttribute("aria-pressed")
    .then((value) => assert.equal(value, "true"));
  await shot(phone, "mobile", "selected-tools", evidence);
  await phone.setViewportSize({ width: 844, height: 390 });
  for (const name of ["tractor", "playground", "ball"]) {
    await mode(phone, name);
    await shot(phone, "landscape", name, evidence);
  }
  assert.deepEqual(m.errors, []);
  assert(m.network.every((url) => url.startsWith("http://127.0.0.1:4394/")));
  await mobile.close();
  await writeFile(
    resolve(output, "metrics.json"),
    JSON.stringify(
      {
        evidence,
        desktopErrors: d.errors,
        mobileErrors: m.errors,
        actualTouchAndHandoff: true,
        realDomainFixture: true,
      },
      null,
      2,
    ),
  );
  console.log(
    JSON.stringify({
      screenshots: evidence.length,
      desktopErrors: d.errors,
      mobileErrors: m.errors,
      actualTouchAndHandoff: true,
      realDomainFixture: true,
    }),
  );
} finally {
  await browser.close();
}
