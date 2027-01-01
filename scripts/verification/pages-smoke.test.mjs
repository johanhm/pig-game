import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { entryAssets, stampRelease, inspectPublicArtifact, assertV4World } from "./pages-smoke.mjs";
const commit = "a".repeat(64),
  stale = "b".repeat(64),
  base = "https://example.invalid/pig-game/";
const index =
  '<html><head><script type="module" crossorigin src="/pig-game/assets/index-AZbcDE12.js"></script><link rel="stylesheet" href="/pig-game/assets/index-CSSHASH9.css"></head><body><div id="root"></div></body></html>';
const raw =
  '<html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "pig-game-pages-smoke-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, "assets"));
  await fs.writeFile(path.join(dir, "index.html"), index);
  await fs.writeFile(path.join(dir, "assets/index-AZbcDE12.js"), "export const ok=true;");
  await fs.writeFile(path.join(dir, "assets/index-CSSHASH9.css"), "body { color: red; }");
  const release = await stampRelease(dir, commit);
  const responses = new Map([
    ["/pig-game/", { body: index, type: "text/html; charset=utf-8" }],
    ["/pig-game/release.json", { body: JSON.stringify(release), type: "application/json" }],
    [
      "/pig-game/assets/index-AZbcDE12.js",
      { body: "export const ok=true;", type: "application/javascript" },
    ],
    ["/pig-game/assets/index-CSSHASH9.css", { body: "body { color: red; }", type: "text/css" }],
  ]);
  const fetcher = async (url) => {
    const response = responses.get(new URL(url).pathname);
    return response
      ? new Response(response.body, {
          status: response.status ?? 200,
          headers: { "content-type": response.type },
        })
      : new Response("not found", { status: 404 });
  };
  return {
    dir,
    release,
    responses,
    fetcher,
    check: () => inspectPublicArtifact(base, commit, { fetcher }),
  };
}
test("exact module, stylesheet and release identity stamp and HTTP byte parity", async (t) => {
  const f = await fixture(t);
  assert.equal((await f.check()).commit, commit);
  assert.equal(f.release.entries.length, 2);
  assert.equal(
    JSON.parse(await fs.readFile(path.join(f.dir, "release.json"), "utf8")).indexSha256,
    f.release.indexSha256,
  );
  await assert.rejects(stampRelease(f.dir, commit), /EEXIST/);
});
test("raw source branch root HTTP 200 is a deployment failure", async (t) => {
  const f = await fixture(t);
  f.responses.set("/pig-game/", { body: raw, type: "text/html" });
  await assert.rejects(f.check(), /not a hashed.*production entry.*\/src\/main.tsx/);
});
test("root-base, remote and inline-module pages cannot look deployed", () => {
  for (const body of [
    index.replaceAll("/pig-game/assets/", "/assets/"),
    index.replace(
      "/pig-game/assets/index-AZbcDE12.js",
      "https://other.invalid/pig-game/assets/index-AZbcDE12.js",
    ),
    index.replace('src="/pig-game/assets/index-AZbcDE12.js"', ""),
  ])
    assert.throws(() => entryAssets(body, base), /production entry|missing js asset/);
});
test("stale release SHA and absent marker fail despite correct old index and assets", async (t) => {
  const f = await fixture(t);
  f.responses.set("/pig-game/release.json", {
    type: "application/json",
    body: JSON.stringify({ ...f.release, commit: stale }),
  });
  await assert.rejects(f.check(), /stale or invalid release identity/);
  f.responses.delete("/pig-game/release.json");
  await assert.rejects(f.check(), /HTTP 404.*release.json/);
});
test("stale/mixed CDN index and content don't pass just because paths match", async (t) => {
  const f = await fixture(t);
  f.responses.set("/pig-game/", { type: "text/html", body: index.replace("<body>", "<body> ") });
  await assert.rejects(f.check(), /public index differs/);
  f.responses.set("/pig-game/", { type: "text/html", body: index });
  f.responses.set("/pig-game/assets/index-AZbcDE12.js", {
    type: "application/javascript",
    body: "export const ok=false;",
  });
  await assert.rejects(f.check(), /public entry digest differs/);
});
test("HTTP 404 and HTML-on-JS MIME are not accepted as production assets", async (t) => {
  const f = await fixture(t);
  const url = "/pig-game/assets/index-AZbcDE12.js";
  f.responses.set(url, { type: "text/html", body: "<html>not JavaScript</html>" });
  await assert.rejects(f.check(), /wrong MIME.*\.js/);
  f.responses.set(url, { type: "application/javascript", status: 404, body: "none" });
  await assert.rejects(f.check(), /HTTP 404.*\.js/);
});
test("malformed marker, changed entry list and wrong credentials/base fail closed", async (t) => {
  const f = await fixture(t);
  f.responses.set("/pig-game/release.json", {
    type: "application/json",
    body: JSON.stringify({ ...f.release, entries: [f.release.entries[0], f.release.entries[0]] }),
  });
  await assert.rejects(f.check(), /duplicate released asset/);
  f.responses.set("/pig-game/release.json", {
    type: "application/json",
    body: JSON.stringify({ ...f.release, entries: [f.release.entries[0]] }),
  });
  await assert.rejects(f.check(), /public entry set differs/);
  await assert.rejects(
    inspectPublicArtifact("https://example.invalid/", commit, { fetcher: f.fetcher }),
    /page directory/,
  );
  await assert.rejects(
    inspectPublicArtifact(base, "not-a-sha", { fetcher: f.fetcher }),
    /exact.*Git commit SHA/,
  );
});

test("browser proof requires matching native V4 seed, selected character, generated sites and finite position", () => {
  const active = "f".repeat(32);
  const identity = {
    seed: 12345,
    generatorVersion: 4,
    rawGeneratorVersion: 3,
    siteBaseVersion: 2,
    sitePlanFingerprint: "sitebase.v2.1234567890abcdef",
  };
  const record = {
    schemaVersion: 4,
    status: "ready",
    worldId: active,
    seed: 12345,
    link: { schemaVersion: 1, worldId: active, identity },
    story: {
      gameIdentity: active,
      selectedCharacterId: "johan",
      worldPosition: { x: 0, y: -2, z: 9 },
    },
  };
  const header = {
    schemaVersion: 1,
    worldId: active,
    spec: identity,
    terrainRevision: 0,
    sites: ["hub", "solglantan", "kvallsviken", "granbacka", "tulpanfarmen"].map((roleId) => ({
      roleId,
      templateId: `farm.${roleId}.v2`,
      position: [0, 0, 0],
      yaw: 0,
    })),
  };
  const valid = { active, record, header };
  assert.deepEqual(assertV4World(valid), {
    worldId: active,
    position: record.story.worldPosition,
    header,
  });
  for (const bad of [
    { ...valid, record: { ...record, schemaVersion: 3 } },
    { ...valid, record: { ...record, seed: 20894 } },
    { ...valid, record: { ...record, status: "pending" } },
    { ...valid, record: { ...record, story: { ...record.story, selectedCharacterId: "hamna" } } },
    {
      ...valid,
      record: { ...record, story: { ...record.story, worldPosition: { x: Infinity, y: 0, z: 0 } } },
    },
    { ...valid, header: null },
    {
      ...valid,
      header: {
        ...header,
        spec: { ...identity, sitePlanFingerprint: "sitebase.v2.0000000000000000" },
      },
    },
    { ...valid, header: { ...header, sites: header.sites.slice(0, 4) } },
    { ...valid, header: { ...header, sites: [...header.sites.slice(0, 4), header.sites[0]] } },
    { ...valid, header: { ...header, terrainRevision: 1 } },
  ])
    assert.throws(() => assertV4World(bad), /native V4/);
});

test("CI runs both production bases independently and gates deployment on all verification", async () => {
  const workflow = await fs.readFile(
    new URL("../../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  // Check active workflow lines only: commented-out steps must never count as a gate.
  const active = workflow
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
  const build = active.split("\n  build:\n")[1]?.split("\n  browser:\n")[0];
  const browser = active.split("\n  browser:\n")[1]?.split("\n  gate:\n")[0];
  const deploy = active.split("\n  deploy:\n")[1]?.split("\n  smoke:\n")[0];
  assert.ok(build, "separate build matrix job");
  assert.ok(browser, "separate browser matrix job");
  assert.ok(deploy, "separate deployment job");
  assert.match(build, /- target: root\s+base: \/\s/);
  assert.match(build, /- target: pages\s+base: \/pig-game\/\s/);
  assert.match(build, /vite build --base "\$BASE" --emptyOutDir/);
  assert.match(build, /stamp --dist dist/);
  assert.ok(build.indexOf("stamp --dist dist") < build.indexOf("> production.sha256"));
  assert.doesNotMatch(build, /upload-pages-artifact/);
  assert.match(deploy, /uses: actions\/upload-pages-artifact@v3/);
  assert.match(browser, /needs: \[reuse, build\]/);
  assert.match(browser, /target: \[root, pages\]/);
  assert.match(browser, /shard: \[1, 2, 3, 4, 5, 6, physical-walk, full-campaign\]/);
  assert.match(browser, /uses: actions\/download-artifact@v4/);
  assert.match(
    browser,
    /playwright test --config "\$PLAYWRIGHT_CONFIG" --fully-parallel --workers=1 --grep-invert "\$WALK\|\$CAMPAIGN" --shard="\$SHARD\/6"/,
  );
  assert.match(
    browser,
    /physical-walk\)\s+\.\/node_modules\/\.bin\/playwright test[^\n]*--grep "\$WALK"/,
  );
  assert.match(
    browser,
    /full-campaign\)\s+\.\/node_modules\/\.bin\/playwright test[^\n]*--grep "\$CAMPAIGN"/,
  );
  assert.match(browser, /cmp production\.sha256 "\$\{RUNNER_TEMP\}\/pig-game-before\.sha256"/);
  assert.match(browser, /cmp production\.sha256 "\$\{RUNNER_TEMP\}\/pig-game-after\.sha256"/);
  assert.ok(browser.indexOf('pig-game-before.sha256"') < browser.indexOf("playwright test"));
  assert.ok(browser.indexOf("playwright test") < browser.lastIndexOf("pig-game-after.sha256"));
  assert.match(deploy, /needs: \[reuse, gate\]/);
  assert.match(
    deploy,
    /if: always\(\) && !cancelled\(\) && needs\.reuse\.result == 'success' && needs\.gate\.result == 'success'/,
  );
  assert.doesNotMatch(deploy, /continue-on-error/);
  assert.doesNotMatch(browser, /continue-on-error/);
});
