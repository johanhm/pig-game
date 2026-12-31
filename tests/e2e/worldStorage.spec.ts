import { test, expect } from "@playwright/test";
import { build } from "vite";
import { resolve } from "node:path";
import type * as Harness from "./fixtures/worldStorageHarness";

type HarnessWindow = Window & { PigWorldStorageHarness: typeof Harness };
let script = "";
test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: resolve("tests/e2e/fixtures/worldStorageHarness.ts"),
        name: "PigWorldStorageHarness",
        formats: ["iife"],
      },
    },
  });
  const bundles = Array.isArray(result) ? result : [result];
  for (const output of bundles)
    if ("output" in output)
      for (const chunk of output.output)
        if (chunk.type === "chunk" && chunk.isEntry) script = chunk.code;
  if (!script) throw new Error("Could not bundle storage harness");
});

test("IndexedDB stores sparse edits, atomic conflicts and restores in a real browser across reload", async ({
  page,
}) => {
  await page.route("**/__world-storage-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Isolated world persistence test</title>",
    }),
  );
  await page.goto("/__world-storage-fixture");
  await page.addScriptTag({ content: script });
  const first = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    const codec = {
      decodeSpec: m.decodeTerrainSpec,
      validateJournal: m.validateTerrainJournal,
      isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
    };
    const spec = { seed: 123456, generatorVersion: 1 as const };
    const open = await m.openWorldStorage(codec, { name: "pig-game-world-fixture-v1" });
    if (!open.ok) throw new Error(open.message);
    const storage = open.value;
    const created = await storage.createWorld("world-a", spec, [
      { roleId: "home", templateId: "farm-start", position: [0, 0, 0], yaw: 0 },
    ]);
    if (!created.ok) throw new Error(created.message);
    const other = await storage.createWorld("other-world", { seed: 99, generatorVersion: 1 });
    if (!other.ok) throw new Error(other.message);
    const cell = [-1, -80, -1] as const,
      cell2 = [0, -80, 0] as const;
    const edits = m.applyTerrainEdits(spec, created.value.terrain, [
      { cell, material: m.TerrainMaterial.Air },
      { cell: cell2, material: m.TerrainMaterial.Air },
    ]).journal;
    const resource = m.terrainCellId(spec, cell);
    const commit = m.deriveWorldCommit(
      created.value,
      edits,
      [
        { entityId: "tree-1", kind: "removed" },
        {
          entityId: "shelter-1",
          kind: "placed",
          placement: { assetId: "prop.crate", position: [1, 2, 3], yaw: 0, scale: [1, 1, 1] },
        },
      ],
      [resource],
    );
    const saved = await storage.commitWorld(commit);
    if (!saved.ok) throw new Error(saved.message);
    const stale = await storage.commitWorld(commit);
    const loaded = await storage.loadWorld("world-a");
    if (!loaded.ok) throw new Error(loaded.message);
    const subset = await storage.loadChunkDeltas("world-a", ["-1,-5,-1", "99,99,99"]);
    if (!subset.ok) throw new Error(subset.message);
    const further = m.applyTerrainEdits(spec, loaded.value.terrain, [
      { cell, material: m.sampleBaseCell(spec, cell) },
    ]).journal;
    // Duplicate resource claim uses add(), so the actual transaction aborts after other queued writes.
    const repeated = m.deriveWorldCommit(loaded.value, further, [], [resource]);
    const aborted = await storage.commitWorld(repeated);
    const afterAbort = await storage.loadWorld("world-a");
    if (!afterAbort.ok) throw new Error(afterAbort.message);
    const backup = await storage.exportBackup("world-a");
    if (!backup.ok) throw new Error(backup.message);
    const future = JSON.parse(backup.value);
    future.schemaVersion = 999;
    const unsupported = await storage.restoreBackup(JSON.stringify(future), {
      worldId: "world-a",
      replaceExpectedRevision: 1,
    });
    const refused = await storage.restoreBackup(backup.value, { worldId: "world-a" });
    const copy = await storage.restoreBackup(backup.value, { worldId: "world-copy" });
    if (!copy.ok) throw new Error(copy.message);
    const replace = await storage.restoreBackup(backup.value, {
      worldId: "world-a",
      replaceExpectedRevision: 1,
    });
    if (!replace.ok) throw new Error(replace.message);
    storage.close();
    return {
      loaded: loaded.value,
      afterAbort: afterAbort.value,
      stale,
      aborted,
      unsupported,
      refused,
      copy: copy.value,
      replace: replace.value,
      subset: subset.value,
      backup: backup.value,
    };
  });
  expect(first.loaded.header.revision).toBe(1);
  expect(Object.keys(first.loaded.terrain.chunks)).toHaveLength(2);
  expect(first.loaded.objects).toHaveLength(2);
  expect(first.loaded.resourceClaims).toHaveLength(1);
  expect(first.afterAbort).toEqual(first.loaded);
  expect(first.stale).toMatchObject({ ok: false, kind: "conflict" });
  expect(first.aborted).toMatchObject({ ok: false, kind: "conflict" });
  expect(first.unsupported).toMatchObject({ ok: false, kind: "unsupported-version" });
  expect(first.refused).toMatchObject({ ok: false, kind: "conflict" });
  expect(Object.keys(first.subset.terrain.chunks)).toEqual(["-1,-5,-1"]);
  expect(first.subset.header.revision).toBe(1);
  expect(first.copy.header.worldId).toBe("world-copy");
  expect(first.replace.header.revision).toBe(2);
  expect(first.replace.header.terrainRevision).toBeGreaterThan(first.loaded.header.terrainRevision);
  expect(first.replace.terrain.chunks).toEqual(first.loaded.terrain.chunks);
  expect(first.backup).not.toContain('"materials"');
  await page.reload();
  await page.addScriptTag({ content: script });
  const second = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    const open = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "pig-game-world-fixture-v1" },
    );
    if (!open.ok) throw new Error(open.message);
    const storage = open.value;
    const a = await storage.loadWorld("world-a"),
      b = await storage.loadWorld("world-copy"),
      other = await storage.loadWorld("other-world");
    storage.close();
    return { a, b, other };
  });
  expect(second.a).toEqual({ ok: true, value: first.replace });
  expect(second.b).toEqual({ ok: true, value: first.copy });
  expect(second.other).toMatchObject({
    ok: true,
    value: { header: { spec: { seed: 99 }, revision: 0 }, terrain: { revision: 0, chunks: {} } },
  });
});

test("injected IndexedDB quota exception aborts native transaction without losing the world", async ({
  page,
}) => {
  await page.route("**/__world-storage-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Quota fixture</title>",
    }),
  );
  await page.goto("/__world-storage-fixture");
  await page.addScriptTag({ content: script });
  const before = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    const open = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "pig-game-quota-fixture" },
    );
    if (!open.ok) throw new Error(open.message);
    const result = await open.value.createWorld("quota-world", {
      seed: 123456,
      generatorVersion: 1,
    });
    open.value.close();
    return result;
  });
  expect(before.ok).toBe(true);
  // Chromium headless accepted writes despite CDP quota overrides (both 1B and 1KB
  // caps). Inject the specified API exception at the last native write instead;
  // the preceding real IndexedDB requests must roll back. This is not a capacity test.
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(String(error)));
  const result = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    const open = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "pig-game-quota-fixture" },
    );
    if (!open.ok) return { write: open, loaded: null };
    const storage = open.value;
    const loaded = await storage.loadWorld("quota-world");
    if (!loaded.ok) throw new Error(loaded.message);
    const edits = m.applyTerrainEdits(loaded.value.header.spec, loaded.value.terrain, [
      { cell: [-1, -80, -1], material: m.TerrainMaterial.Air },
    ]).journal;
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (
      this: IDBObjectStore,
      value: unknown,
      key?: IDBValidKey,
    ) {
      if (this.name === "worlds")
        throw new DOMException("Fixture-injected quota refusal", "QuotaExceededError");
      return key === undefined ? originalPut.call(this, value) : originalPut.call(this, value, key);
    };
    try {
      const write = await storage.commitWorld(
        m.deriveWorldCommit(
          loaded.value,
          edits,
          [{ entityId: "tree-1", kind: "removed" }],
          ["resource.test"],
        ),
      );
      return { write, loaded };
    } finally {
      IDBObjectStore.prototype.put = originalPut;
      storage.close();
    }
  });
  expect(result.write).toMatchObject({ ok: false, kind: "quota" });
  const after = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    const open = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "pig-game-quota-fixture" },
    );
    if (!open.ok) throw new Error(open.message);
    const result = await open.value.loadWorld("quota-world");
    open.value.close();
    return result;
  });
  expect(after).toEqual(before);
  expect(pageErrors).toEqual([]);
});

test("database created by a future version fails closed", async ({ page }) => {
  await page.route("**/__world-storage-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Future world fixture</title>",
    }),
  );
  await page.goto("/__world-storage-fixture");
  await page.addScriptTag({ content: script });
  const result = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigWorldStorageHarness;
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("future-world-fixture", 2);
      request.onupgradeneeded = () => request.result.createObjectStore("future-data");
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
    const refusal = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "future-world-fixture" },
    );
    const preserved = await new Promise<boolean>((resolve, reject) => {
      const request = indexedDB.open("future-world-fixture", 2);
      request.onsuccess = () => {
        const found = request.result.objectStoreNames.contains("future-data");
        request.result.close();
        resolve(found);
      };
      request.onerror = () => reject(request.error);
    });
    return { refusal, preserved };
  });
  expect(result.refusal).toMatchObject({ ok: false, kind: "unsupported-version" });
  expect(result.preserved).toBe(true);
});
