import { test, expect } from "@playwright/test";
import { build } from "vite";
import { resolve } from "node:path";
import type * as Harness from "./fixtures/terrainAuthorityHarness";
type FixtureWindow = Window & { PigTerrainAuthorityHarness: typeof Harness };
let script = "";
test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: resolve("tests/e2e/fixtures/terrainAuthorityHarness.ts"),
        name: "PigTerrainAuthorityHarness",
        formats: ["iife"],
      },
    },
  });
  for (const output of Array.isArray(result) ? result : [result])
    if ("output" in output)
      for (const part of output.output)
        if (part.type === "chunk" && part.isEntry) script = part.code;
  if (!script) throw Error("Missing authority fixture bundle");
});
test.beforeEach(async ({ page }) => {
  await page.route("**/__terrain-authority-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Isolated terrain authority test</title>",
    }),
  );
  await page.goto("/__terrain-authority-fixture");
  await page.addScriptTag({ content: script });
});
test("metadata bootstrap and real composed CAS preserve graded-fill excavation and one-time grant over reload", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const first = await page.evaluate(async () => {
    const m = (window as unknown as FixtureWindow).PigTerrainAuthorityHarness;
    const options = { name: "pig-game-authority-generated-fixture" };
    const missing = await m.readWorldMetadata("generated", m.decodeTerrainIdentity, options);
    const missingDidNotCreate = !(await indexedDB.databases()).some(
      (db) => db.name === options.name,
    );
    const port = m.createWorldBootstrapPort(options);
    const boot = await m.bootstrapNewWorld(port, "generated", 12345);
    if (!boot.ok || !boot.value.plan) throw Error("Generated bootstrap failed");
    const { authority, plan, snapshot } = boot.value,
      fill = plan.gradeColumns.find((column) => column.targetY > column.naturalY);
    if (!fill) throw Error("Missing graded fill fixture");
    const cell = [fill.x, fill.targetY - 1, fill.z] as const;
    const key = m.chunkKey(m.splitCell(cell).chunk),
      index = m.splitCell(cell).index;
    const opened = await m.openExistingWorldStorage(authority.codec, options);
    if (!opened.ok) throw Error(opened.message);
    const db = opened.value;
    const subset = await db.loadChunkDeltas("generated", [key]);
    if (!subset.ok) throw Error(subset.message);
    const planned = m.planTerrainMutation(
      authority,
      { header: subset.value.header, journal: subset.value.terrain, knownKeys: new Set([key]) },
      new Set(snapshot.resourceClaims),
      [{ cell, material: m.TerrainMaterial.Air }],
    );
    if (!planned.ok || planned.kind !== "commit") throw Error("No composed edit proposal");
    const races = await Promise.all([
      db.commitWorld(planned.commit),
      db.commitWorld(planned.commit),
    ]);
    const after = await db.loadWorld("generated");
    if (!after.ok) throw Error(after.message);
    db.close();
    const rawAuthority = m.createRawTerrainAuthority({ seed: 321, generatorVersion: 1 });
    const raw = await port.createWorld(rawAuthority, "raw-separate", []);
    if (!raw.ok) throw Error(raw.message);
    const rawReload = await m.bootstrapLinkedWorld(port, {
      schemaVersion: 1,
      worldId: "raw-separate",
      identity: rawAuthority.identity,
    });
    if (!rawReload.ok) throw Error(rawReload.message);
    return {
      link: { schemaVersion: 1 as const, worldId: "generated", identity: authority.identity },
      missing,
      missingDidNotCreate,
      cell,
      key,
      index,
      claims: planned.grants,
      races,
      after: after.value,
      material: authority.generateChunk(m.splitCell(cell).chunk, after.value.terrain).materials[
        index
      ],
      rawIdentity: rawReload.value.authority.identity,
      rawPlan: rawReload.value.plan,
    };
  });
  expect(first.missing).toMatchObject({ ok: false, kind: "not-found" });
  expect(first.missingDidNotCreate).toBe(true);
  expect(first.races.filter((result) => result.ok)).toHaveLength(1);
  expect(first.races.filter((result) => !result.ok)).toMatchObject([
    { ok: false, kind: "conflict" },
  ]);
  expect(first.material).toBe(0);
  expect(first.claims).toMatchObject([{ material: "soil" }]);
  expect(first.after.resourceClaims).toEqual(first.claims.map((grant) => grant.id));
  expect(first.rawIdentity).toEqual({ seed: 321, generatorVersion: 1 });
  expect(first.rawPlan).toBeNull();
  await page.reload();
  await page.addScriptTag({ content: script });
  const result = await page.evaluate(
    async ({ link, cell, key }) => {
      const m = (window as unknown as FixtureWindow).PigTerrainAuthorityHarness;
      const options = { name: "pig-game-authority-generated-fixture" };
      const port = m.createWorldBootstrapPort(options);
      const bound = await m.bootstrapLinkedWorld(port, link);
      if (!bound.ok) throw Error(bound.message);
      const { authority, snapshot } = bound.value;
      const opened = await m.openExistingWorldStorage(authority.codec, options);
      if (!opened.ok) throw Error(opened.message);
      const db = opened.value;
      const loaded = await db.loadChunkDeltas(link.worldId, [key]);
      if (!loaded.ok) throw Error(loaded.message);
      const restore = m.planTerrainMutation(
        authority,
        { header: loaded.value.header, journal: loaded.value.terrain, knownKeys: new Set([key]) },
        new Set(snapshot.resourceClaims),
        [{ cell, material: authority.sampleBase(cell) }],
      );
      if (!restore.ok || restore.kind !== "commit") throw Error("Missing restore");
      if (!(await db.commitWorld(restore.commit)).ok) throw Error("Restore CAS failed");
      const again = await db.loadChunkDeltas(link.worldId, [key]);
      if (!again.ok) throw Error(again.message);
      const remine = m.planTerrainMutation(
        authority,
        { header: again.value.header, journal: again.value.terrain, knownKeys: new Set([key]) },
        new Set(snapshot.resourceClaims),
        [{ cell, material: m.TerrainMaterial.Air }],
      );
      if (!remine.ok || remine.kind !== "commit") throw Error("Missing remine");
      if (!(await db.commitWorld(remine.commit)).ok) throw Error("Remine CAS failed");
      const final = await db.loadWorld(link.worldId);
      if (!final.ok) throw Error(final.message);
      db.close();
      return {
        snapshot,
        restoreRows: restore.commit.chunks,
        afterRestore: again.value.terrain,
        remineClaims: remine.grants,
        final: final.value,
        material: authority.sample(cell, final.value.terrain),
      };
    },
    { link: first.link, cell: first.cell, key: first.key },
  );
  expect(result.snapshot).toEqual(first.after);
  expect(result.restoreRows).toEqual([{ chunkKey: first.key, value: null }]);
  expect(result.afterRestore.chunks).toEqual({});
  expect(result.remineClaims).toEqual([]);
  expect(result.final.resourceClaims).toEqual(first.after.resourceClaims);
  expect(result.material).toBe(0);
  expect(errors).toEqual([]);
});

test("interrupted seed-zero migration resumes the same verified world without replacing legacy bytes", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const legacyRaw = JSON.stringify({
    version: 3,
    audioEnabled: true,
    selectedCharacterId: "jennie",
    worldPosition: { x: 1, y: 0, z: 2 },
    worldVehicle: { position: { x: 1, y: 0, z: 2 }, rotationY: 0.2, occupied: true },
    detective: { completedStageIds: ["solglantan"], evidenceIds: ["sol-apple"], attempts: 2 },
    pendingStoryStageId: "kvallsviken",
    checkpoint: { screen: "reveal", activeSceneId: "solglantan-reveal" },
  });
  const first = await page.evaluate(async (raw) => {
    const m = (window as unknown as FixtureWindow).PigTerrainAuthorityHarness;
    const options = { name: "pig-game-authority-legacy-fixture" };
    const keys = {
      legacyKey: "fixture-v3",
      pendingKey: "fixture-pending",
      linkKey: "fixture-link",
    };
    localStorage.setItem(keys.legacyKey, raw);
    const port = m.createWorldBootstrapPort(options);
    const checkpoints = m.createMigrationCheckpoints({ storage: localStorage, ...keys });
    let publishAttempts = 0;
    const interrupted = await m.bootstrapLegacyMigration(port, {
      ...checkpoints,
      publishLink() {
        publishAttempts++;
        return { ok: false, kind: "quota", message: "Injected link write failure" };
      },
    });
    const pending = checkpoints.readPending();
    if (
      !pending.ok ||
      !pending.value ||
      typeof pending.value !== "object" ||
      !("worldId" in pending.value) ||
      typeof pending.value.worldId !== "string"
    )
      throw Error("No pending migration");
    const metadata = await port.readMetadata(pending.value.worldId);
    return {
      interrupted,
      publishAttempts,
      pending: pending.value,
      metadata,
      legacy: localStorage.getItem(keys.legacyKey),
      link: localStorage.getItem(keys.linkKey),
    };
  }, legacyRaw);
  expect(first.interrupted).toMatchObject({ ok: false, kind: "quota" });
  expect(first.publishAttempts).toBe(1);
  expect(first.metadata).toMatchObject({
    ok: true,
    value: {
      revision: 0,
      terrainRevision: 0,
      spec: { seed: 0, generatorVersion: 2, sitePlanFingerprint: "sitebase.v1.87e748b9a82ecc85" },
    },
  });
  expect(first.legacy).toBe(legacyRaw);
  expect(first.link).toBeNull();
  await page.reload();
  await page.addScriptTag({ content: script });
  const second = await page.evaluate(async () => {
    const m = (window as unknown as FixtureWindow).PigTerrainAuthorityHarness;
    const keys = {
      legacyKey: "fixture-v3",
      pendingKey: "fixture-pending",
      linkKey: "fixture-link",
    };
    const port = m.createWorldBootstrapPort({ name: "pig-game-authority-legacy-fixture" });
    const checkpoints = m.createMigrationCheckpoints({ storage: localStorage, ...keys });
    const resumed = await m.bootstrapLegacyMigration(port, checkpoints);
    if (!resumed.ok) throw Error(resumed.message);
    const repeated = await m.bootstrapLegacyMigration(port, checkpoints);
    if (!repeated.ok) throw Error(repeated.message);
    return {
      resumed: resumed.value.snapshot,
      repeated: repeated.value.snapshot,
      legacy: localStorage.getItem(keys.legacyKey),
      link: checkpoints.readLink(),
      pending: checkpoints.readPending(),
    };
  });
  if (!first.metadata.ok) throw Error(first.metadata.message);
  expect(second.resumed.header).toEqual(first.metadata.value);
  expect(second.repeated).toEqual(second.resumed);
  expect(second.legacy).toBe(legacyRaw);
  expect(second.link).toMatchObject({
    ok: true,
    value: { worldId: first.metadata.value.worldId, identity: first.metadata.value.spec },
  });
  expect(second.pending).toEqual({ ok: true, value: first.pending });
  expect(second.resumed.resourceClaims).toEqual([]);
  expect(second.resumed.objects).toEqual([]);
  expect(errors).toEqual([]);
});

test("version-two pending migration survives pre-create interruption and refuses changed source or corrupt link", async ({
  page,
}) => {
  test.setTimeout(120000);
  const result = await page.evaluate(async () => {
    const m = (window as unknown as FixtureWindow).PigTerrainAuthorityHarness;
    const options = { name: "pig-game-authority-v2-fixture" };
    const keys = { legacyKey: "fixture-v2", pendingKey: "v2-pending", linkKey: "v2-link" };
    const raw = JSON.stringify({
      version: 2,
      audioEnabled: false,
      checkpoint: { screen: "farm", currentCaseId: "solglantan", activeSceneId: "solglantan-farm" },
      selectedCharacterId: "johan",
      solvedCaseIds: [],
    });
    const updated = JSON.stringify({
      version: 2,
      audioEnabled: true,
      checkpoint: { screen: "farm", activeSceneId: "solglantan-farm" },
    });
    localStorage.setItem(keys.legacyKey, raw);
    const port = m.createWorldBootstrapPort(options),
      checkpoints = m.createMigrationCheckpoints({ storage: localStorage, ...keys });
    const interrupted = await m.bootstrapLegacyMigration(port, {
      ...checkpoints,
      storePending(record, expected) {
        const stored = checkpoints.storePending(record, expected);
        return stored.ok
          ? { ok: false, kind: "aborted", message: "Injected interruption after pending" }
          : stored;
      },
    });
    const pending = localStorage.getItem(keys.pendingKey),
      noDb = !(await indexedDB.databases()).some((db) => db.name === options.name);
    localStorage.setItem(keys.legacyKey, updated);
    const changed = await m.bootstrapLegacyMigration(port, checkpoints);
    const currentSource = localStorage.getItem(keys.legacyKey),
      samePending = localStorage.getItem(keys.pendingKey) === pending;
    localStorage.setItem(keys.linkKey, "{}");
    const corrupt = await m.bootstrapLegacyMigration(port, checkpoints);
    const stillNoDb = !(await indexedDB.databases()).some((db) => db.name === options.name);
    // Fixture-only simulate explicitly restoring old source and removing the injected corrupt link.
    localStorage.setItem(keys.legacyKey, raw);
    localStorage.removeItem(keys.linkKey);
    const resumed = await m.bootstrapLegacyMigration(port, checkpoints);
    if (!resumed.ok) throw Error(resumed.message);
    return {
      interrupted,
      noDb,
      changed,
      currentSource,
      updated,
      samePending,
      corrupt,
      stillNoDb,
      raw,
      finalSource: localStorage.getItem(keys.legacyKey),
      header: resumed.value.snapshot.header,
    };
  });
  expect(result.interrupted).toMatchObject({ ok: false, kind: "aborted" });
  expect(result.noDb).toBe(true);
  expect(result.changed).toMatchObject({ ok: false, kind: "conflict" });
  expect(result.currentSource).toBe(result.updated);
  expect(result.samePending).toBe(true);
  expect(result.corrupt).toMatchObject({ ok: false, kind: "corrupt" });
  expect(result.stillNoDb).toBe(true);
  expect(result.finalSource).toBe(result.raw);
  expect(result.header.worldId).toMatch(/^legacy-v2\./);
  expect(result.header.spec).toMatchObject({ seed: 0, generatorVersion: 2 });
});
