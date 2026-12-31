import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { entryAssets, stampRelease, inspectPublicArtifact } from "./pages-smoke.mjs";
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
