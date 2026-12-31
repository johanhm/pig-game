import { test, expect } from "@playwright/test";
import { build } from "vite";
import { resolve } from "node:path";
import type * as Harness from "./fixtures/constructionHarness";
type HarnessWindow = Window & { PigConstructionHarness: typeof Harness };
let script = "";
test.beforeAll(async () => {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: resolve("tests/e2e/fixtures/constructionHarness.ts"),
        name: "PigConstructionHarness",
        formats: ["iife"],
      },
    },
  });
  for (const output of Array.isArray(result) ? result : [result])
    if ("output" in output)
      for (const chunk of output.output)
        if (chunk.type === "chunk" && chunk.isEntry) script = chunk.code;
  if (!script) throw Error("Could not bundle construction fixture");
});
test("actual IndexedDB CAS prevents duplicate spending; reload, undo and replant never mint claims", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/__construction-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Isolated construction fixture</title>",
    }),
  );
  await page.goto("/__construction-fixture");
  await page.addScriptTag({ content: script });
  const first = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigConstructionHarness;
    const codec = {
      decodeSpec: m.decodeTerrainSpec,
      validateJournal: m.validateTerrainJournal,
      isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
    };
    const opened = await m.openWorldStorage(codec, { name: "pig-game-construction-fixture-v1" });
    if (!opened.ok) throw Error(opened.message);
    const db = opened.value;
    const spec = { seed: 123, generatorVersion: 1 as const };
    const created = await db.createWorld("build-world", spec);
    if (!created.ok) throw Error(created.message);
    const origin = [0, 0, 0] as const;
    const tree = {
      entityId: "forest.tree-one",
      position: origin,
      protected: false,
      removed: false,
    };
    const harvest = m.planTreeHarvest(
      { spec, journal: created.value.terrain, resourceClaims: created.value.resourceClaims },
      origin,
      tree,
    );
    if (!harvest.objectTombstone) throw Error("Harvest did not produce tombstone");
    const grantCommit = m.deriveWorldCommit(
      created.value,
      created.value.terrain,
      [harvest.objectTombstone],
      harvest.grants.map((grant) => grant.id),
    );
    const earned = await db.commitWorld(grantCommit);
    if (!earned.ok) throw Error(earned.message);
    const loaded = await db.loadWorld("build-world");
    if (!loaded.ok) throw Error(loaded.message);
    const access = {
      readCell: (cell: readonly [number, number, number]) =>
        cell[1] < 0 ? ("solid" as const) : ("empty" as const),
      classifyClaim: m.classifyRawBuildClaim,
    };
    const selection = { piece: "wood-block" as const, rotation: 0 as const };
    const a = m.planBuild(loaded.value, access, origin, [0, 0, 0], selection),
      b = m.planBuild(loaded.value, access, origin, [1, 0, 0], selection);
    if (!a.ok || !b.ok) throw Error("Missing competing proposals");
    const results = await Promise.all([db.commitWorld(a.commit), db.commitWorld(b.commit)]);
    const after = await db.loadWorld("build-world");
    if (!after.ok) throw Error(after.message);
    db.close();
    return { results, world: after.value, inventory: m.getBuildInventory(after.value, access) };
  });
  expect(first.results.filter((result) => result.ok)).toHaveLength(1);
  expect(first.results.filter((result) => !result.ok)).toMatchObject([
    { ok: false, kind: "conflict" },
  ]);
  expect(first.world.objects.filter((object) => object.kind === "placed")).toHaveLength(1);
  expect(first.world.resourceClaims).toEqual(["tree.forest.tree-one"]);
  expect(first.inventory?.available).toEqual({ wood: 0, stone: 0 });
  await page.reload();
  await page.addScriptTag({ content: script });
  const second = await page.evaluate(async () => {
    const m = (window as unknown as HarnessWindow).PigConstructionHarness;
    const opened = await m.openWorldStorage(
      {
        decodeSpec: m.decodeTerrainSpec,
        validateJournal: m.validateTerrainJournal,
        isChunkKey: (key: string) => m.parseChunkKey(key) !== null,
      },
      { name: "pig-game-construction-fixture-v1" },
    );
    if (!opened.ok) throw Error(opened.message);
    const db = opened.value;
    const world = await db.loadWorld("build-world");
    if (!world.ok) throw Error(world.message);
    const origin = [0, 0, 0] as const;
    const access = {
      readCell: (cell: readonly [number, number, number]) =>
        cell[1] < 0 ? ("solid" as const) : ("empty" as const),
      classifyClaim: m.classifyRawBuildClaim,
    };
    const item = world.value.objects.find((object) => object.kind === "placed");
    if (!item) throw Error("Build lost across reload");
    const remove = m.planRemoveBuild(world.value, access, origin, item.entityId);
    if (!remove.ok) throw Error(remove.reason);
    if (!(await db.commitWorld(remove.commit)).ok) throw Error("Could not undo");
    const refunded = await db.loadWorld("build-world");
    if (!refunded.ok) throw Error(refunded.message);
    const repeat = m.planRemoveBuild(refunded.value, access, origin, item.entityId);
    const replant = m.planReplant(refunded.value, access, origin, {
      entityId: "forest.tree-one",
      anchor: [0, 0, 0],
      occupiedCells: [[0, 0, 0]],
      protected: false,
    });
    if (!replant.ok) throw Error(replant.reason);
    if (!(await db.commitWorld(replant.commit)).ok) throw Error("Could not replant");
    const replanted = await db.loadWorld("build-world");
    if (!replanted.ok) throw Error(replanted.message);
    const harvest = m.planTreeHarvest(
      {
        spec: replanted.value.header.spec,
        journal: replanted.value.terrain,
        resourceClaims: replanted.value.resourceClaims,
      },
      origin,
      { entityId: "forest.tree-one", position: origin, protected: false, removed: false },
    );
    db.close();
    return {
      world: world.value,
      inventory: m.getBuildInventory(world.value, access),
      refunded: m.getBuildInventory(refunded.value, access),
      repeat,
      replanted: replanted.value,
      grants: harvest.grants,
    };
  });
  expect(second.world).toEqual(first.world);
  expect(second.inventory).toEqual(first.inventory);
  expect(second.refunded?.available).toEqual({ wood: 1, stone: 0 });
  expect(second.repeat).toEqual({ ok: false, reason: "not-found" });
  expect(second.replanted.objects).toEqual([]);
  expect(second.replanted.resourceClaims).toEqual(first.world.resourceClaims);
  expect(second.grants).toEqual([]);
  expect(errors).toEqual([]);
});
