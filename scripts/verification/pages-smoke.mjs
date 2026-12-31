/** Stamp and verify the actual built GitHub Pages artifact, not raw source or a stale release. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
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
export async function checkInteractivePage(pageUrl, release, timeoutMs) {
  const base = normalizedPage(pageUrl);
  const started = Date.now();
  const remaining = () => Math.max(1, timeoutMs - (Date.now() - started));
  const browser = await chromium.launch({
    timeout: remaining(),
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 900 },
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    const errors = [],
      assetResponses = new Map(),
      assets = new Map(release.entries.map((entry) => [entry.path, entry]));
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      const url = new URL(response.url());
      if (url.origin === base.origin && assets.has(url.pathname))
        assetResponses.set(url.pathname, response);
    });
    const bounded = (ms = 20000) => Math.min(ms, remaining());
    const response = await page.goto(base.href, { waitUntil: "load", timeout: bounded() });
    if (!response || response.status() !== 200 || response.url() !== base.href)
      fail("browser did not load expected production page URL");
    requireMedia(response.headers()["content-type"], "html", base.pathname);
    if (hash(await response.body()) !== release.indexSha256)
      fail("actual browser document differs from stamped production release");
    await page.getByRole("button", { name: /Johan/i }).click({ timeout: bounded() });
    await page.getByRole("button", { name: /Borja 3D-resan/i }).click({ timeout: bounded() });
    await page
      .getByRole("heading", { level: 3, name: /^Önkis landsväg$/i })
      .waitFor({ state: "visible", timeout: bounded() });
    await page.locator("canvas").waitFor({ state: "visible", timeout: bounded() });
    await page.waitForFunction(
      () => {
        const canvas = globalThis.document.querySelector("canvas");
        return !!canvas && canvas.width > 0 && canvas.height > 0 && !!canvas.getContext("webgl2");
      },
      undefined,
      { timeout: bounded() },
    );
    // Real keyboard movement and persisted position are stronger than a mounted blank canvas.
    await page.keyboard.down("w");
    try {
      await page.waitForFunction(
        () =>
          JSON.parse(globalThis.localStorage.getItem("find-the-onki-save-v3") ?? "{}").worldPosition
            ?.z < 8.5,
        undefined,
        { timeout: bounded(30000) },
      );
    } finally {
      await page.keyboard.up("w");
    }
    for (const entry of release.entries) {
      const asset = assetResponses.get(entry.path);
      if (!asset || asset.status() !== 200)
        fail(`actual browser did not load ${entry.path} (HTTP 200 required)`);
      requireMedia(asset.headers()["content-type"], entry.kind, entry.path);
      if (hash(await asset.body()) !== entry.sha256)
        fail(`actual browser asset differs from expected release: ${entry.path}`);
    }
    if (errors.length) fail(`browser errors: ${errors.join(" | ")}`);
    await context.close();
    // The reported incident was a mobile white page. Re-use the same browser with
    // a fresh touch-size context; accept either a real canvas or actual fallback UI.
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 1,
      serviceWorkers: "block",
    });
    const mobile = await mobileContext.newPage();
    const mobileErrors = [];
    mobile.on("pageerror", (error) => mobileErrors.push(error.message));
    mobile.on("console", (message) => {
      if (message.type() === "error") mobileErrors.push(message.text());
    });
    const mobileResponse = await mobile.goto(base.href, { waitUntil: "load", timeout: bounded() });
    if (!mobileResponse || mobileResponse.status() !== 200 || mobileResponse.url() !== base.href)
      fail("mobile-profile browser did not load expected production page URL");
    requireMedia(mobileResponse.headers()["content-type"], "html", base.pathname);
    if (hash(await mobileResponse.body()) !== release.indexSha256)
      fail("mobile-profile browser document differs from stamped release");
    await mobile.getByRole("button", { name: /Johan/i }).tap({ timeout: bounded() });
    await mobile.getByRole("button", { name: /Borja 3D-resan/i }).tap({ timeout: bounded() });
    await mobile
      .getByRole("heading", { level: 3, name: /^Önkis landsväg$/i })
      .waitFor({ state: "visible", timeout: bounded() });
    await mobile.waitForFunction(
      () => {
        const fallback = globalThis.document.querySelector(".world-fallback");
        if (
          fallback &&
          fallback.getBoundingClientRect().width > 0 &&
          fallback.querySelector("button")
        )
          return true;
        const canvas = globalThis.document.querySelector("canvas");
        return (
          !!canvas &&
          canvas.width > 0 &&
          canvas.height > 0 &&
          canvas.getBoundingClientRect().width > 0 &&
          !!canvas.getContext("webgl2")
        );
      },
      undefined,
      { timeout: bounded() },
    );
    if (mobileErrors.length) fail(`mobile-profile browser errors: ${mobileErrors.join(" | ")}`);
    await mobileContext.close();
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
