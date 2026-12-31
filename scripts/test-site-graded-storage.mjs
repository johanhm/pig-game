// Real browser IndexedDB regression. The intercepted fixture has a unique
// loopback origin, no deployed debug route, no user database and no network.
import { build } from "vite";
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const result = await build({
  configFile: false,
  logLevel: "silent",
  build: {
    write: false,
    minify: false,
    target: "es2020",
    lib: {
      entry: resolve("tests/fixtures/site-graded-storage/harness.ts"),
      name: "PigSiteGradedHarness",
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
assert(script, "Could not bundle site storage fixture");
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
    : {}),
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.route("http://127.0.0.1:4297/site-graded-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Isolated site graded terrain persistence fixture</title>",
    }),
  );
  await page.goto("http://127.0.0.1:4297/site-graded-fixture");
  await page.addScriptTag({ content: script });
  const first = await page.evaluate(async () => {
    const m = globalThis.PigSiteGradedHarness;
    const raw = { seed: 12345, generatorVersion: 1 };
    const plan = m.createProceduralStarterPlan(raw);
    const legacy = m.createProceduralStarterPlan({ seed: 0, generatorVersion: 1 });
    const base = m.createSiteTerrainBase(plan, m.starterSiteTemplates);
    const codec = m.createSiteGradedTerrainCodec(base);
    const filled = plan.gradeColumns.find((c) => c.targetY > c.naturalY);
    if (!filled) throw new Error("Missing actual generated fill");
    const cell = [filled.x, filled.targetY - 1, filled.z];
    const rawMaterial = m.sampleBaseCell(raw, cell),
      gradedMaterial = base.sampleBase(cell);
    const removal = base.normalize(cell, m.TerrainMaterial.Air);
    if (
      rawMaterial !== m.TerrainMaterial.Air ||
      gradedMaterial !== m.TerrainMaterial.Grass ||
      removal !== m.TerrainMaterial.Air
    )
      throw new Error("Wrong generated fill/edit semantics");
    const { chunk, index } = m.splitCell(cell),
      key = m.chunkKey(chunk);
    const journal = {
      revision: 1,
      chunks: { [key]: { revision: 1, cells: { [index]: removal } } },
    };
    const opened = await m.openWorldStorage(codec, { name: "site-graded-fixture" });
    if (!opened.ok) throw new Error(opened.message);
    const storage = opened.value;
    const created = await storage.createWorld("graded", base.identity, plan.savedSites);
    if (!created.ok) throw new Error(created.message);
    const saved = await storage.commitWorld(m.deriveWorldCommit(created.value, journal, []));
    if (!saved.ok) throw new Error(saved.message);
    const loaded = await storage.loadWorld("graded");
    if (!loaded.ok) throw new Error(loaded.message);
    storage.close();
    // Same real persistence adapter, separate legacy composed identity/database.
    const legacyBase = m.createSiteTerrainBase(legacy, m.starterSiteTemplates);
    const legacyProof = legacyBase.legacyCompatibility.proof;
    if (!legacyProof || legacyProof.entrances.length !== 1)
      throw new Error("Missing verified legacy entrance proof");
    const opening = legacyProof.entrances[0].apertureCells[0];
    const { chunk: legacyChunk, index: legacyIndex } = m.splitCell(opening),
      legacyKey = m.chunkKey(legacyChunk);
    const legacyCodec = m.createSiteGradedTerrainCodec(legacyBase);
    const legacyOpen = await m.openWorldStorage(legacyCodec, {
      name: "legacy-site-graded-fixture",
    });
    if (!legacyOpen.ok) throw new Error(legacyOpen.message);
    const legacyStore = legacyOpen.value;
    const legacyCreated = await legacyStore.createWorld(
      "legacy",
      legacyBase.identity,
      legacy.savedSites,
    );
    if (!legacyCreated.ok) throw new Error(legacyCreated.message);
    const legacyJournal = {
      revision: 1,
      chunks: { [legacyKey]: { revision: 1, cells: { [legacyIndex]: m.TerrainMaterial.Stone } } },
    };
    const legacyCommit = await legacyStore.commitWorld(
      m.deriveWorldCommit(legacyCreated.value, legacyJournal, []),
    );
    if (!legacyCommit.ok) throw new Error(legacyCommit.message);
    legacyStore.close();
    return {
      legacyOpening: opening,
      legacyKey,
      legacyIndex,
      legacyIdentity: legacyBase.identity,
      legacySites: legacy.savedSites,
      legacyApertures: legacyProof.entrances[0].apertureCells.length,
      cell,
      key,
      index,
      rawMaterial,
      gradedMaterial,
      removed: base.sample(cell, loaded.value.terrain),
      revision: loaded.value.header.revision,
      fingerprint: plan.fingerprint,
      sites: plan.savedSites,
      legacyConflicts: legacy.legacyConflicts,
    };
  });
  assert.equal(first.removed, 0);
  assert.equal(first.revision, 1);
  await page.reload();
  await page.addScriptTag({ content: script });
  const second = await page.evaluate(
    async ({ cell, key, index, legacyOpening, legacyKey, legacyIndex }) => {
      const m = globalThis.PigSiteGradedHarness;
      // First read only the validated header identity. Journal access fails closed
      // until the exact persisted site plan is materialized and pinned.
      const headerReader = await m.openWorldStorage(
        {
          decodeSpec: m.decodeSiteGradedTerrainIdentity,
          validateJournal: () => false,
          isChunkKey: (key) => m.parseChunkKey(key) !== null,
        },
        { name: "site-graded-fixture" },
      );
      if (!headerReader.ok) throw new Error(headerReader.message);
      const header = await headerReader.value.loadWorldHeader("graded");
      if (!header.ok) throw new Error(header.message);
      headerReader.value.close();
      const raw = {
        seed: header.value.spec.seed,
        generatorVersion: header.value.spec.rawGeneratorVersion,
      };
      const plan = m.createProceduralStarterPlan(raw, { savedSites: header.value.sites });
      m.requireExactSavedSites(plan, header.value.sites);
      const base = m.createSiteTerrainBase(plan, m.starterSiteTemplates);
      const codec = m.createSiteGradedTerrainCodec(base);
      const opened = await m.openWorldStorage(codec, { name: "site-graded-fixture" });
      if (!opened.ok) throw new Error(opened.message);
      const storage = opened.value;
      const loaded = await storage.loadWorld("graded");
      if (!loaded.ok) throw new Error(loaded.message);
      const backup = await storage.exportBackup("graded");
      if (!backup.ok) throw new Error(backup.message);
      const copied = await storage.restoreBackup(backup.value, { worldId: "graded-copy" });
      if (!copied.ok) throw new Error(copied.message);
      const persistedDelta = loaded.value.terrain.chunks[key]?.cells[index];
      const removed = base.sample(cell, loaded.value.terrain);
      const restored = base.sample(cell, copied.value.terrain);
      storage.close();
      // Raw V1 storage must fail closed even on the header, not discard the pin.
      const rawStore = await m.openWorldStorage(
        { decodeSpec: m.decodeTerrainSpec, validateJournal: m.validateTerrainJournal },
        { name: "site-graded-fixture" },
      );
      if (!rawStore.ok) throw new Error(rawStore.message);
      const rawRefusal = await rawStore.value.loadWorldHeader("graded");
      rawStore.value.close();
      const legacyHeaderReader = await m.openWorldStorage(
        {
          decodeSpec: m.decodeSiteGradedTerrainIdentity,
          validateJournal: () => false,
          isChunkKey: (key) => m.parseChunkKey(key) !== null,
        },
        { name: "legacy-site-graded-fixture" },
      );
      if (!legacyHeaderReader.ok) throw new Error(legacyHeaderReader.message);
      const legacyHeader = await legacyHeaderReader.value.loadWorldHeader("legacy");
      if (!legacyHeader.ok) throw new Error(legacyHeader.message);
      legacyHeaderReader.value.close();
      const legacyRaw = {
        seed: legacyHeader.value.spec.seed,
        generatorVersion: legacyHeader.value.spec.rawGeneratorVersion,
      };
      const legacyPlan = m.createProceduralStarterPlan(legacyRaw, {
        savedSites: legacyHeader.value.sites,
      });
      m.requireExactSavedSites(legacyPlan, legacyHeader.value.sites);
      const legacyBase = m.createSiteTerrainBase(legacyPlan, m.starterSiteTemplates);
      const legacyStore = await m.openWorldStorage(m.createSiteGradedTerrainCodec(legacyBase), {
        name: "legacy-site-graded-fixture",
      });
      if (!legacyStore.ok) throw new Error(legacyStore.message);
      const legacyLoaded = await legacyStore.value.loadWorld("legacy");
      if (!legacyLoaded.ok) throw new Error(legacyLoaded.message);
      const legacyBackup = await legacyStore.value.exportBackup("legacy");
      if (!legacyBackup.ok) throw new Error(legacyBackup.message);
      const legacyCopy = await legacyStore.value.restoreBackup(legacyBackup.value, {
        worldId: "legacy-copy",
      });
      if (!legacyCopy.ok) throw new Error(legacyCopy.message);
      legacyStore.value.close();
      return {
        legacyIdentity: legacyBase.identity,
        legacySites: legacyPlan.savedSites,
        legacyApertures: legacyBase.legacyCompatibility.proof.entrances[0].apertureCells.length,
        legacyPersistedDelta: legacyLoaded.value.terrain.chunks[legacyKey]?.cells[legacyIndex],
        legacyEdited: legacyBase.sample(legacyOpening, legacyLoaded.value.terrain),
        legacyRestored: legacyBase.sample(legacyOpening, legacyCopy.value.terrain),
        legacyOriginal: legacyBase.sampleBase(legacyOpening),
        legacyRaw: m.sampleBaseCell(legacyRaw, legacyOpening),
        persistedDelta,
        removed,
        restored,
        rawRefusal,
        fingerprint: plan.fingerprint,
        sites: plan.savedSites,
      };
    },
    {
      cell: first.cell,
      key: first.key,
      index: first.index,
      legacyOpening: first.legacyOpening,
      legacyKey: first.legacyKey,
      legacyIndex: first.legacyIndex,
    },
  );
  assert.equal(second.persistedDelta, 0);
  assert.equal(second.removed, 0);
  assert.equal(second.restored, 0);
  assert.equal(second.fingerprint, first.fingerprint);
  assert.deepEqual(second.sites, first.sites);
  assert.equal(second.rawRefusal.ok, false);
  assert.equal(second.rawRefusal.kind, "unsupported-version");
  assert.deepEqual(second.legacyIdentity, first.legacyIdentity);
  assert.deepEqual(second.legacySites, first.legacySites);
  assert.equal(first.legacyApertures, 14);
  assert.equal(second.legacyApertures, 14);
  assert.equal(second.legacyPersistedDelta, 3);
  assert.equal(second.legacyEdited, 3);
  assert.equal(second.legacyRestored, 3);
  assert.equal(second.legacyOriginal, 0);
  assert.equal(second.legacyRaw, 0);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        result: "passed",
        cell: first.cell,
        rawMaterial: first.rawMaterial,
        composedBase: first.gradedMaterial,
        removedAfterReload: second.removed,
        restoredCopy: second.restored,
        identity: first.fingerprint,
        rawV1Refused: true,
        sites: second.sites.length,
        legacyConflicts: first.legacyConflicts,
        legacyIdentity: second.legacyIdentity,
        legacyApertures: second.legacyApertures,
        legacyJournalAfterReload: second.legacyEdited,
        legacyBackupRestored: second.legacyRestored,
        legacyRawUnchanged: second.legacyRaw,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
