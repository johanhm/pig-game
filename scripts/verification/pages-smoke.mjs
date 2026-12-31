/** Stamp and verify the actual built GitHub Pages artifact, not raw source or a stale release. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { JSDOM } from "jsdom";
import { chromium } from "@playwright/test";

export const BASE = "/pig-game/";
const ASSET = /^\/pig-game\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:m?js|css)$/;
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const digestPattern = /^[a-f0-9]{64}$/;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const fail = (message) => {
  throw new Error(message);
};
const requireCommit = (commit) => {
  if (!commitPattern.test(commit ?? "")) fail("expected exact 40- or 64-character Git commit SHA");
};
function normalizedPage(input) {
  const url = new URL(input);
  if (url.pathname === BASE.slice(0, -1)) url.pathname = BASE;
  if (url.pathname !== BASE || url.search || url.hash || url.username || url.password)
    fail(`expected page directory ${BASE}`);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(loopback && url.protocol === "http:"))
    fail("production page must use HTTPS (HTTP only for loopback proof)");
  return url;
}
export function entryAssets(indexBytes, page = `https://example.invalid${BASE}`) {
  const base = normalizedPage(page);
  const dom = new JSDOM(Buffer.from(indexBytes).toString("utf8"));
  try {
    const doc = dom.window.document;
    if (!doc.querySelector("#root")) fail("missing application root in built index");
    const assets = new Map();
    const scripts = [...doc.querySelectorAll('script[type="module"]')];
    if (!scripts.length) fail("no module script in built index");
    function add(reference, kind) {
      if (!reference) fail(`missing ${kind} asset URL`);
      const url = new URL(reference, base);
      if (url.origin !== base.origin || url.search || url.hash || !ASSET.test(url.pathname))
        fail(`not a hashed ${BASE}assets/ production entry: ${reference}`);
      if ((kind === "css") !== url.pathname.endsWith(".css"))
        fail(`asset kind/extension mismatch: ${reference}`);
      const old = assets.get(url.pathname);
      if (old && old !== kind) fail(`conflicting asset kinds: ${reference}`);
      assets.set(url.pathname, kind);
    }
    for (const script of scripts) add(script.getAttribute("src"), "js");
    const styles = [...doc.querySelectorAll('link[rel~="stylesheet"]')];
    if (!styles.length) fail("no stylesheet in built index");
    for (const style of styles) add(style.getAttribute("href"), "css");
    for (const preload of doc.querySelectorAll('link[rel~="modulepreload"]'))
      add(preload.getAttribute("href"), "js");
    return [...assets]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([assetPath, kind]) => ({ path: assetPath, kind }));
  } finally {
    dom.window.close();
  }
}
async function readFileRegular(file) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink()) fail(`not a regular artifact file: ${file}`);
  return fs.readFile(file);
}
export async function stampRelease(dist, commit) {
  requireCommit(commit);
  const index = await readFileRegular(path.join(dist, "index.html"));
  const entries = [];
  for (const asset of entryAssets(index)) {
    const file = path.join(dist, asset.path.slice(BASE.length));
    entries.push({ ...asset, sha256: hash(await readFileRegular(file)) });
  }
  const release = { schemaVersion: 1, commit, base: BASE, indexSha256: hash(index), entries };
  await fs.writeFile(path.join(dist, "release.json"), JSON.stringify(release, null, 2) + "\n", {
    flag: "wx",
  });
  return release;
}
function mediaOkay(contentType, kind) {
  const media = (contentType ?? "").split(";")[0].trim().toLowerCase();
  return kind === "js"
    ? [
        "text/javascript",
        "application/javascript",
        "application/ecmascript",
        "text/ecmascript",
      ].includes(media)
    : kind === "css"
      ? media === "text/css"
      : kind === "html"
        ? media === "text/html"
        : media === "application/json";
}
function requireMedia(contentType, kind, where) {
  if (!mediaOkay(contentType, kind))
    fail(`wrong MIME for ${where}: ${contentType ?? "missing"} (expected ${kind})`);
}
function validateRelease(value, expectedCommit) {
  if (!value || value.schemaVersion !== 1 || value.base !== BASE || value.commit !== expectedCommit)
    fail(
      `stale or invalid release identity: expected ${expectedCommit}, got ${value?.commit ?? "missing"}`,
    );
  if (
    !digestPattern.test(value.indexSha256 ?? "") ||
    !Array.isArray(value.entries) ||
    !value.entries.length
  )
    fail("malformed release digest inventory");
  const seen = new Set();
  for (const entry of value.entries) {
    if (
      !entry ||
      !ASSET.test(entry.path) ||
      !["js", "css"].includes(entry.kind) ||
      (entry.kind === "css") !== entry.path.endsWith(".css") ||
      !digestPattern.test(entry.sha256 ?? "") ||
      seen.has(entry.path)
    )
      fail("invalid or duplicate released asset entry");
    seen.add(entry.path);
  }
}
async function bytesAt(url, kind, fetcher, signal) {
  const response = await fetcher(url.href, {
    redirect: "error",
    cache: "no-store",
    headers: { "cache-control": "no-cache" },
    signal,
  });
  if (response.status !== 200) fail(`HTTP ${response.status} for ${url.pathname}`);
  requireMedia(response.headers.get("content-type"), kind, url.pathname);
  return Buffer.from(await response.arrayBuffer());
}
/** Prove that the public HTTP responses are one coherent, expected artifact. */
export async function inspectPublicArtifact(
  page,
  expectedCommit,
  { fetcher = globalThis.fetch, signal } = {},
) {
  requireCommit(expectedCommit);
  const base = normalizedPage(page);
  const index = await bytesAt(base, "html", fetcher, signal);
  // Diagnose raw-source publication explicitly before a missing marker obscures it.
  const entries = entryAssets(index, base.href);
  const releaseBytes = await bytesAt(new URL("release.json", base), "json", fetcher, signal);
  const release = JSON.parse(releaseBytes.toString("utf8"));
  validateRelease(release, expectedCommit);
  if (hash(index) !== release.indexSha256)
    fail("public index differs from stamped release (stale/mixed CDN artifact)");
  const expected = release.entries
    .map(({ path, kind }) => ({ path, kind }))
    .sort((a, b) => a.path.localeCompare(b.path));
  if (JSON.stringify(entries) !== JSON.stringify(expected))
    fail("public entry set differs from stamped release");
  for (const entry of release.entries) {
    const bytes = await bytesAt(new URL(entry.path, base), entry.kind, fetcher, signal);
    if (hash(bytes) !== entry.sha256)
      fail(`public entry digest differs from release: ${entry.path}`);
  }
  return release;
}
const smokeSeed = 12345;
const starterRoles = ["granbacka", "hub", "kvallsviken", "solglantan", "tulpanfarmen"];

/** A successful UI start must persist a real generated world, not a legacy
 * record, fixture-only canvas or unrelated IndexedDB row. No writes here. */
export function assertV4World({ active, record, header }) {
  const identity = record?.link?.identity;
  const position = record?.story?.worldPosition;
  if (
    typeof active !== "string" ||
    !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(active) ||
    record?.schemaVersion !== 4 ||
    record.status !== "ready" ||
    record.worldId !== active ||
    record.seed !== smokeSeed ||
    record.link?.schemaVersion !== 1 ||
    record.link.worldId !== active ||
    identity?.generatorVersion !== 4 ||
    identity.rawGeneratorVersion !== 3 ||
    identity.siteBaseVersion !== 2 ||
    identity.seed !== smokeSeed ||
    !/^sitebase\.v2\.[a-f0-9]{16}$/.test(identity.sitePlanFingerprint ?? "") ||
    record.story?.gameIdentity !== active ||
    record.story.selectedCharacterId !== "johan" ||
    !position ||
    ![position.x, position.y, position.z].every(Number.isFinite)
  )
    fail("missing or invalid native V4 checkpoint for explicitly selected seed/character");
  if (
    header?.schemaVersion !== 1 ||
    header.worldId !== active ||
    !isDeepStrictEqual(header.spec, identity) ||
    header.terrainRevision !== 0 ||
    !Array.isArray(header.sites) ||
    !isDeepStrictEqual(header.sites.map((site) => site.roleId).sort(), starterRoles) ||
    header.sites.some(
      (site) =>
        !site.templateId ||
        !Array.isArray(site.position) ||
        site.position.length !== 3 ||
        !site.position.every(Number.isFinite) ||
        !Number.isFinite(site.yaw),
    )
  )
    fail("native V4 world header does not match checkpoint identity and generated starter sites");
  return { worldId: active, position, header };
}
async function readNativeV4(page, timeout) {
  return page.evaluate(async (timeoutMs) => {
    const active = globalThis.localStorage.getItem("find-the-onki-v4-active-world");
    const record = active
      ? JSON.parse(
          globalThis.localStorage.getItem(`find-the-onki-v4-checkpoint:${active}`) ?? "null",
        )
      : null;
    if (!active || !record) return { active, record, header: null };
    const db = await new Promise((resolve, reject) => {
      const req = globalThis.indexedDB.open("pig-game-worlds-v4", 1);
      let expired = false;
      const timer = setTimeout(() => {
        expired = true;
        reject(Error("native world database open timed out"));
      }, timeoutMs);
      req.onupgradeneeded = () => {
        req.transaction.abort();
        clearTimeout(timer);
        reject(Error("native world database did not already exist"));
      };
      req.onsuccess = () => {
        clearTimeout(timer);
        if (expired) req.result.close();
        else resolve(req.result);
      };
      req.onerror = () => {
        clearTimeout(timer);
        reject(req.error);
      };
    });
    try {
      const header = await new Promise((resolve, reject) => {
        const tx = db.transaction("worlds", "readonly");
        const req = tx.objectStore("worlds").get(active);
        const timer = setTimeout(() => {
          tx.abort();
          reject(Error("native world header read timed out"));
        }, timeoutMs);
        req.onsuccess = () => {
          clearTimeout(timer);
          resolve(req.result);
        };
        req.onerror = () => {
          clearTimeout(timer);
          reject(req.error);
        };
      });
      return { active, record, header };
    } finally {
      db.close();
    }
  }, timeout);
}

export async function checkInteractivePage(pageUrl, release, timeoutMs) {
  const base = normalizedPage(pageUrl);
  const started = Date.now();
  const remaining = () => Math.max(1, timeoutMs - (Date.now() - started));
  const bounded = (ms = 20000) => Math.min(ms, remaining());
  const browser = await chromium.launch({
    timeout: remaining(),
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const assets = new Map(release.entries.map((entry) => [entry.path, entry]));
  async function checkProfile(profile, touch) {
    const context = await browser.newContext({ ...profile, serviceWorkers: "block" });
    try {
      const page = await context.newPage();
      const errors = [],
        assetResponses = new Map();
      const label = touch ? "mobile-profile" : "desktop";
      page.on("pageerror", (error) => errors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("response", (response) => {
        const url = new URL(response.url());
        if (url.origin === base.origin && assets.has(url.pathname))
          assetResponses.set(url.pathname, response);
      });
      const response = await page.goto(base.href, { waitUntil: "load", timeout: bounded() });
      if (!response || response.status() !== 200 || response.url() !== base.href)
        fail(`${label} browser did not load expected production page URL`);
      requireMedia(response.headers()["content-type"], "html", base.pathname);
      if (hash(await response.body()) !== release.indexSha256)
        fail(`${label} actual browser document differs from stamped release`);
      const click = (locator) =>
        touch ? locator.tap({ timeout: bounded() }) : locator.click({ timeout: bounded() });
      const newAdventure = page.getByRole("button", { name: "Nytt äventyr", exact: true });
      await newAdventure.waitFor({ state: "visible", timeout: bounded() });
      const fullscreen = page.getByRole("button", { name: "Helskärm", exact: true });
      if (!touch && (await fullscreen.isVisible()) && (await fullscreen.isEnabled())) {
        await fullscreen.click({ timeout: bounded() });
        await page.waitForFunction(
          () => globalThis.document.fullscreenElement?.id === "root",
          undefined,
          {
            timeout: bounded(),
          },
        );
      }
      await click(newAdventure);
      await click(
        page
          .getByRole("group", { name: "Spelbara figurer" })
          .getByRole("button", { name: /Johan/i }),
      );
      await click(page.getByRole("button", { name: "Nästa", exact: true }));
      await page
        .getByLabel("Världsfrö", { exact: true })
        .fill(String(smokeSeed), { timeout: bounded() });
      await click(page.getByRole("button", { name: "Börja", exact: true }));
      // The generated native world must be ready, have an actual full-viewport
      // WebGL canvas and no page scroll; a fallback or white screen is a failure.
      await page.waitForFunction(
        () => {
          const canvas = globalThis.document.querySelector("canvas"),
            rect = canvas?.getBoundingClientRect();
          return (
            !!globalThis.document.querySelector('.pig-shell[data-screen="world"]') &&
            !!globalThis.document.querySelector('[data-terrain-ready="true"]') &&
            !!canvas &&
            canvas.width > 0 &&
            canvas.height > 0 &&
            !!canvas.getContext("webgl2") &&
            !!rect &&
            Math.abs(rect.width - globalThis.innerWidth) < 2 &&
            Math.abs(rect.height - globalThis.innerHeight) < 2 &&
            globalThis.document.documentElement.scrollHeight <= globalThis.innerHeight + 1
          );
        },
        undefined,
        { timeout: bounded(120000) },
      );
      const before = assertV4World(await readNativeV4(page, bounded()));
      async function waitForMovement(minimum) {
        await page.waitForFunction(
          ({ worldId, position, minimum }) => {
            const active = globalThis.localStorage.getItem("find-the-onki-v4-active-world");
            const record = JSON.parse(
              globalThis.localStorage.getItem(`find-the-onki-v4-checkpoint:${active}`) ?? "null",
            );
            const current = record?.story?.worldPosition;
            return (
              active === worldId &&
              record?.worldId === worldId &&
              record.status === "ready" &&
              !!current &&
              Math.hypot(current.x - position.x, current.z - position.z) > minimum
            );
          },
          { worldId: before.worldId, position: before.position, minimum },
          { timeout: bounded(60000) },
        );
      }
      if (touch) {
        const pad = page.getByRole("button", { name: "Gå upp", exact: true });
        await pad.waitFor({ state: "visible", timeout: bounded() });
        const box = await pad.boundingBox();
        if (!box || box.width <= 0 || box.height <= 0)
          fail("mobile touch movement control is absent");
        const client = await context.newCDPSession(page);
        try {
          await client.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
          });
          try {
            await waitForMovement(0.8);
          } finally {
            await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
          }
        } finally {
          await client.detach();
        }
      } else {
        await page.keyboard.down("w");
        try {
          await waitForMovement(1);
        } finally {
          await page.keyboard.up("w");
        }
      }
      const after = assertV4World(await readNativeV4(page, bounded()));
      if (after.worldId !== before.worldId || !isDeepStrictEqual(after.header, before.header))
        fail(`${label} movement changed native world identity/header`);
      for (const entry of release.entries) {
        const asset = assetResponses.get(entry.path);
        if (!asset || asset.status() !== 200)
          fail(`${label} actual browser did not load ${entry.path} (HTTP 200 required)`);
        requireMedia(asset.headers()["content-type"], entry.kind, entry.path);
        if (hash(await asset.body()) !== entry.sha256)
          fail(`${label} actual browser asset differs from expected release: ${entry.path}`);
      }
      if (errors.length) fail(`${label} browser errors: ${errors.join(" | ")}`);
      return before.worldId;
    } finally {
      await context.close();
    }
  }
  try {
    const desktopId = await checkProfile({ viewport: { width: 1200, height: 900 } }, false);
    // The reported incident was a mobile white page. Use genuinely native
    // touch events on a fresh context and prove persistent movement again.
    const mobileId = await checkProfile(
      {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
      },
      true,
    );
    if (desktopId === mobileId) fail("fresh desktop and mobile contexts reused one game world ID");
    if (Date.now() - started >= timeoutMs) fail("deadline expired during browser verification");
  } finally {
    await browser.close();
  }
}
export async function smokeWithRetry(page, expectedCommit, timeoutSeconds) {
  requireCommit(expectedCommit);
  normalizedPage(page);
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 300)
    fail("timeout must be between 1 and 300 seconds");
  const deadline = Date.now() + timeoutSeconds * 1000;
  let attempts = 0,
    last;
  while (Date.now() < deadline) {
    attempts++;
    try {
      const release = await inspectPublicArtifact(page, expectedCommit, {
        signal: AbortSignal.timeout(Math.max(1, Math.min(20000, deadline - Date.now()))),
      });
      if (Date.now() >= deadline) fail("deadline expired before browser verification");
      await checkInteractivePage(page, release, deadline - Date.now());
      return {
        passed: true,
        commit: expectedCommit,
        url: page,
        attempts,
        entries: release.entries.length,
        desktopMovement: true,
        mobileTouchStart: true,
        mobileTouchMovement: true,
        nativeV4World: true,
      };
    } catch (error) {
      last = error;
      console.error(`Pages smoke attempt ${attempts}: ${error.message}`);
    }
    const wait = Math.min(5000, deadline - Date.now());
    if (wait > 0) await delay(wait);
  }
  fail(`Pages smoke failed after ${attempts} attempt(s): ${last?.message ?? "deadline expired"}`);
}
async function main(args) {
  const [mode, ...values] = args;
  if (values.length % 2 !== 0) fail("expected named option/value pairs");
  const options = new Map();
  for (let i = 0; i < values.length; i += 2) {
    if (options.has(values[i])) fail("duplicate option: " + values[i]);
    options.set(values[i], values[i + 1]);
  }
  if (mode === "stamp" && options.size === 2 && options.has("--dist") && options.has("--sha")) {
    const expected = options.get("--sha");
    requireCommit(expected);
    const actual = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (actual !== expected) fail(`refuse to stamp a different checkout: ${actual} != ${expected}`);
    console.log(JSON.stringify(await stampRelease(options.get("--dist"), expected), null, 2));
  } else if (
    mode === "check" &&
    [...options.keys()].every((k) => ["--url", "--sha", "--timeout"].includes(k)) &&
    options.has("--url") &&
    options.has("--sha")
  )
    console.log(
      JSON.stringify(
        await smokeWithRetry(
          options.get("--url"),
          options.get("--sha"),
          Number(options.get("--timeout") ?? 180),
        ),
        null,
        2,
      ),
    );
  else
    fail(
      "usage: pages-smoke.mjs stamp --dist dist --sha SHA | check --url https://host/pig-game/ --sha SHA [--timeout 180]",
    );
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
