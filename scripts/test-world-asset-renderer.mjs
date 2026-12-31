// Isolated real WebGL proof of the adapter using the same production base and files,
// without configuring a public debug route or depending on the application's wiring.
import { build, preview } from "vite";
import react from "@vitejs/plugin-react";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { resolve } from "node:path";

const outDir = resolve("test-results/world-assets/dist");
const config = {
  configFile: false,
  root: process.cwd(),
  base: "/pig-game/",
  publicDir: "public",
  plugins: [react()],
  build: {
    outDir,
    emptyOutDir: true,
    rollupOptions: { input: resolve("tests/fixtures/world-assets/index.html") },
  },
};
await build(config);
const server = await preview({
  ...config,
  preview: { host: "127.0.0.1", port: 4279, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  const requests = [];
  const responses = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => requests.push(request.url()));
  page.on("response", (response) =>
    responses.push({ url: response.url(), status: response.status() }),
  );
  await page.goto("http://127.0.0.1:4279/pig-game/tests/fixtures/world-assets/index.html");
  const getProbe = async () => JSON.parse(await page.locator("#probe").textContent());
  await page.waitForFunction(() => {
    const node = globalThis.document.querySelector("#probe");
    if (!node?.textContent) return false;
    const value = JSON.parse(node.textContent);
    return (
      value.scenario === "hub" &&
      value.calls > 0 &&
      value.groups.find((g) => g.name === "world-placement:hub.bench")?.meshes.includes("body") &&
      value.groups.find((g) => g.name === "world-placement:marker.gold-photo")?.literal.length === 1
    );
  });
  let probe = await getProbe();
  assert.equal(probe.contextLost, false);
  assert(!probe.groups.some((g) => g.name.includes("legacy.") || g.name.includes("marker.tulp")));
  const photo = probe.groups.find((g) => g.name === "world-placement:marker.gold-photo");
  assert.deepEqual(photo.literal, ["clue-art:gold-photo"]);
  assert(photo.meshes.length > 0);
  await page.screenshot({ path: "test-results/world-assets/hub.png" });
  // The literal artwork itself must be clickable; a hidden neutral tag cannot
  // substitute for a real clue mesh in this proof.
  for (const point of probe.meshCenters) {
    await page.mouse.click(...point);
    if ((await page.locator("#clicked").textContent()) === "evidence.gold-photo") break;
  }
  assert.equal(await page.locator("#clicked").textContent(), "evidence.gold-photo");

  await page.getByRole("button", { name: "cart", exact: true }).click();
  await page.waitForFunction(() => {
    const value = JSON.parse(globalThis.document.querySelector("#probe").textContent);
    return (
      value.scenario === "cart" &&
      value.groups
        .find((g) => g.name === "world-placement:sol.workbench-handcart")
        ?.meshes.includes("body") &&
      value.meshCenters.length > 0
    );
  });
  probe = await getProbe();
  // Click actual model geometry at its Three.js projected screen position.
  await page.mouse.click(...probe.meshCenters[0]);
  await page.waitForFunction(
    () => globalThis.document.querySelector("#clicked")?.textContent === "evidence.gold-rune-cart",
  );
  assert.equal(await page.locator("#clicked").textContent(), "evidence.gold-rune-cart");

  await page.getByRole("button", { name: "orchard", exact: true }).click();
  await page.waitForFunction(() => {
    const value = JSON.parse(globalThis.document.querySelector("#probe").textContent);
    return (
      value.scenario === "orchard" &&
      value.groups.find((g) => g.name === "world-placement:tulip.greenhouse")?.meshes.length ===
        2 &&
      value.groups.filter((g) => g.name.includes("tulip.apple-") && g.meshes.length === 1)
        .length === 4 &&
      value.groups.find((g) => g.name === "world-placement:marker.tulp-glimpse")?.literal.length ===
        1
    );
  });
  probe = await getProbe();
  assert.equal(probe.contextLost, false);
  assert(!probe.groups.some((g) => g.name.includes("marker.gold")));
  await page.screenshot({ path: "test-results/world-assets/orchard.png" });

  await page.getByRole("button", { name: "expired", exact: true }).click();
  await page.waitForFunction(() => {
    const value = JSON.parse(globalThis.document.querySelector("#probe").textContent);
    return value.scenario === "expired" && !value.groups.some((g) => g.name.includes("marker."));
  });
  assert.equal((await getProbe()).contextLost, false);
  assert.deepEqual(errors, []);
  const glbs = requests.filter((url) => url.endsWith(".glb"));
  assert(glbs.length > 6, "real registered GLBs loaded");
  assert(glbs.every((url) => url.includes("/pig-game/assets/models/props/")));
  assert(responses.filter((r) => r.url.endsWith(".glb")).every((r) => r.status === 200));
  assert(
    requests.every((url) => url.startsWith("http://127.0.0.1:4279/pig-game/")),
    "No external asset requests",
  );
  console.log(
    JSON.stringify(
      {
        result: "passed",
        requests: glbs.length,
        distinctGlbs: new Set(glbs).size,
        errors,
        orchard: probe.groups.filter((g) => g.name.includes("tulip.")).length,
        click: "evidence.gold-rune-cart",
        screenshots: ["test-results/world-assets/hub.png", "test-results/world-assets/orchard.png"],
      },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
