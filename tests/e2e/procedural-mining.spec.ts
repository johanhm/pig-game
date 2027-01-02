import { expect, test, type Page } from "@playwright/test";
import { PerspectiveCamera, Vector3 } from "three";
import { defaultGameState } from "../../src/application/progression";
import { selectPlannedOpenWorldView } from "../../src/application/plannedOpenWorldView";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../src/application/plannedWorldFacilities";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import { TerrainMaterial } from "../../src/domain/terrain";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";
import type { Vector3Like } from "../../src/domain/model";

async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("[data-terrain-ready]")).toHaveAttribute("data-terrain-ready", "true", {
    timeout: 120_000,
  });
}
async function snapshot(page: Page): Promise<ReadyProceduralGame> {
  return page.evaluate(() => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    return JSON.parse(localStorage.getItem(`find-the-onki-v4-checkpoint:${id}`)!);
  });
}
async function nativeWorld(page: Page) {
  return page.evaluate(async () => {
    const worldId = localStorage.getItem("find-the-onki-v4-active-world");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("pig-game-worlds-v4", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(["worlds", "chunks", "objects", "resource-claims"], "readonly");
      const get = <T>(r: IDBRequest<T>) =>
        new Promise<T>((res, rej) => {
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      const [header, chunks, objects, claims] = await Promise.all([
        get(tx.objectStore("worlds").get(worldId!)),
        get(tx.objectStore("chunks").index("worldId").getAll(worldId!)),
        get(tx.objectStore("objects").index("worldId").getAll(worldId!)),
        get(tx.objectStore("resource-claims").index("worldId").getAll(worldId!)),
      ]);
      return { header, chunks, objects, claims };
    } finally {
      db.close();
    }
  });
}
async function continueGame(page: Page) {
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
}
// Deliberate saved-pose-only fixture to avoid an unrelated long traversal.
// This does not grant resources, manipulate the IndexedDB world, change story
// progression/map memory, or invoke a privileged gameplay API.
async function approach(page: Page, position: Vector3Like) {
  const record = await snapshot(page);
  const before = await nativeWorld(page);
  await page.evaluate(
    ({ record, position }) => {
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({ ...record, story: { ...record.story, worldPosition: position } }),
      );
    },
    { record, position },
  );
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(before);
}

const btn = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
test("real seeded App drill travels and excavates canonical stone, scanner, recall and exit persist native claims", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await btn(page, "Nytt äventyr").click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await btn(page, "Nästa").click();
  await page.getByLabel("Världsfrö").fill("12345");
  await btn(page, "Börja").click();
  await ready(page);
  const initial = await snapshot(page);
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, initial.link.identity)).toBe(true);
  const { drill, construction } = materializePlannedFacilities(bound.plan!).mining;
  expect(
    avatarStandStatus(bound.authority.sampleBase, [
      drill.standoff.x,
      drill.standoff.y + 0.001,
      drill.standoff.z,
    ]),
  ).toBe("safe");
  await approach(page, drill.standoff);
  await page.locator("canvas").evaluate((el) => (el.dataset.testIdentity = "original"));
  await page.screenshot({ path: testInfo.outputPath("dock.png") });
  await btn(page, "Kör gruvborren").click({ timeout: 60_000 });
  await expect(btn(page, "Kliva ur borren")).toBeVisible({ timeout: 60_000 });
  await page.screenshot({ path: testInfo.outputPath("boarded.png") });
  const distanceFromDock = async () => {
    const p = (await snapshot(page)).map.discovery.last?.position;
    return p
      ? (p.x - drill.center[0]) * drill.heading[0] + (p.z - drill.center[2]) * drill.heading[2]
      : 0;
  };
  await page.keyboard.down("w");
  try {
    await expect.poll(distanceFromDock, { timeout: 80_000 }).toBeGreaterThan(1.5);
  } finally {
    await page.keyboard.up("w");
  }
  // Real controls must reverse, not orbit or delete terrain while driving.
  const forwardDistance = await distanceFromDock();
  const uncut = await nativeWorld(page);
  await page.keyboard.down("s");
  try {
    await expect.poll(distanceFromDock, { timeout: 40_000 }).toBeLessThan(forwardDistance - 0.5);
  } finally {
    await page.keyboard.up("s");
  }
  expect(await nativeWorld(page)).toEqual(uncut);
  // The actual authored dock has a higher unprotected voxel step 2 m away.
  // Mine forward until the whole rotating hull clears the protected pad.
  // For seed 12345 the downward sweep still intersects protected grade cells
  // at 7.75 m; use a clear margin instead of relying on polling overshoot.
  await btn(page, "Gräv på").click();
  await page.keyboard.down("w");
  try {
    await expect
      .poll(async () => (await nativeWorld(page)).header.terrainRevision, { timeout: 60_000 })
      .toBeGreaterThan(0);
    await expect.poll(distanceFromDock, { timeout: 80_000 }).toBeGreaterThan(9);
  } finally {
    await page.keyboard.up("w");
  }
  await btn(page, "Nedåt").click();
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () =>
          (await nativeWorld(page)).claims.filter(
            (c) => bound.authority.classifyClaim(c.resourceId) === "stone",
          ).length,
        { timeout: 100_000 },
      )
      .toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("w");
  }
  await btn(page, "Gräv av").click();
  await btn(page, "Skanner").click();
  await expect(page.getByRole("img", { name: /Grovt rutnät/ })).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: testInfo.outputPath("scanner.png") });
  await page.keyboard.press("Escape");
  await btn(page, "Hämta tillbaka borren").click();
  await expect
    .poll(
      async () => {
        const p = (await snapshot(page)).map.discovery.last?.position;
        return p ? Math.hypot(p.x - drill.center[0], p.z - drill.center[2]) : 99;
      },
      { timeout: 80_000 },
    )
    .toBeLessThan(3);
  await btn(page, "Kliva ur borren").click();
  await expect(btn(page, "Kliva ur borren")).not.toBeVisible({ timeout: 30_000 });
  await expect(page.locator("canvas")).toHaveAttribute("data-test-identity", "original");
  const excavated = await nativeWorld(page);
  expect(excavated.header.terrainRevision).toBeGreaterThan(0);
  expect(excavated.chunks.flatMap((c) => Object.values(c.value.cells))).toContain(
    TerrainMaterial.Air,
  );
  expect(new Set(excavated.claims.map((c) => c.resourceId)).size).toBe(excavated.claims.length);
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(excavated);
  // yard fixture follows same exact-world, pose-only rule as dock.
  expect(
    avatarStandStatus(bound.authority.sampleBase, [
      construction.standoff.x,
      construction.standoff.y + 0.001,
      construction.standoff.z,
    ]),
  ).toBe("safe");
  await approach(page, construction.standoff);
  await btn(page, "Bygg något").click({ timeout: 60_000 });
  await expect(page.getByRole("region", { name: "Byggverktyg" })).toBeVisible();
  await page.getByRole("button", { name: /Stenkloss/ }).click();
  await expect(btn(page, "Bygg här")).toBeEnabled({ timeout: 60_000 });
  await btn(page, "Bygg här").click();
  await expect
    .poll(
      async () => (await nativeWorld(page)).objects.filter((o) => o.value.kind === "placed").length,
      { timeout: 30_000 },
    )
    .toBe(1);
  const built = await nativeWorld(page);
  expect(built.header.terrainRevision).toBe(excavated.header.terrainRevision);
  expect(built.header.revision).toBe(excavated.header.revision + 1);
  expect(built.claims).toEqual(excavated.claims);
  await page.screenshot({ path: testInfo.outputPath("built-panel.png") });
  await btn(page, "Lägg undan verktyget").click();
  await page.screenshot({ path: testInfo.outputPath("built-world.png") });
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(built);
  expect(errors).toEqual([]);
});

// Compute the actual rendered pointer target from the committed feet and the
// public perspective follow camera geometry. We send an ordinary canvas click,
// never invoke a renderer handler or inject a target/mutation into the app.
async function clickWorldPoint(page: Page, point: readonly [number, number, number]) {
  const feet = (await snapshot(page)).story.worldPosition!;
  const canvas = page.locator("canvas");
  const box = (await canvas.boundingBox())!;
  const camera = new PerspectiveCamera(44, box.width / box.height, 0.1, 240);
  camera.position.set(feet.x, feet.y + 6.8, feet.z + 12.5);
  camera.lookAt(feet.x, feet.y + 1.65, feet.z - 9);
  camera.updateMatrixWorld();
  const projected = new Vector3(...point).project(camera);
  const position = {
    x: ((projected.x + 1) * box.width) / 2,
    y: ((1 - projected.y) * box.height) / 2,
  };
  expect(position.x).toBeGreaterThan(0);
  expect(position.x).toBeLessThan(box.width);
  expect(position.y).toBeGreaterThan(0);
  expect(position.y).toBeLessThan(box.height);
  await canvas.click({ position });
}

test("real generated tree harvest, replant, once-only wood claim, build and refund persist", async ({
  page,
}, testInfo) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await btn(page, "Nytt äventyr").click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await btn(page, "Nästa").click();
  await page.getByLabel("Världsfrö").fill("12345");
  await btn(page, "Börja").click();
  await ready(page);
  const initial = await snapshot(page);
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, initial.link.identity)).toBe(true);
  const a = bound.authority;
  // Find the original generated, legal tree through the same deterministic
  // world selector. Only pose preparation is fixture-assisted; no tree or
  // resource object is synthesized. The tree is in front of the follow camera.
  const focus = { x: 100, y: a.surfaceHeight(100, 0), z: 0 };
  const candidates = selectPlannedOpenWorldView(defaultGameState, bound, focus).view.plannedTerrain!
    .trees;
  const choices = candidates.map((tree) => ({
    tree,
    feet: {
      x: tree.position[0],
      y: a.surfaceHeight(Math.floor(tree.position[0]), Math.floor(tree.position[2] + 2.25)),
      z: tree.position[2] + 2.25,
    },
  }));
  const target = choices.find(
    ({ tree, feet }) =>
      feet.y === tree.position[1] &&
      Math.hypot(feet.x - focus.x, feet.z - focus.z) < 50 &&
      avatarStandStatus(a.sampleBase, [feet.x, feet.y + 0.001, feet.z]) === "safe" &&
      [-1, 0, 1].every((dx) =>
        [-1, 0, 1].every(
          (dz) =>
            a.surfaceHeight(
              Math.floor(tree.position[0]) + dx,
              Math.floor(tree.position[2]) + dz,
            ) === tree.position[1],
        ),
      ),
  );
  expect(target).toBeDefined();
  const { tree, feet } = target!;
  const claimId = `tree.${tree.id}`;
  await approach(page, feet);
  await page.screenshot({ path: testInfo.outputPath("tree-before.png") });
  await btn(page, "Fler verktyg").click();
  await btn(page, "Samla trä").click();
  await expect
    .poll(
      async () =>
        (await nativeWorld(page)).objects.some(
          (o) => o.entityId === tree.id && o.value.kind === "removed",
        ),
      { timeout: 45_000 },
    )
    .toBe(true);
  const removed = await nativeWorld(page);
  expect(removed.header.terrainRevision).toBe(0);
  expect(removed.claims.map((c) => c.resourceId)).toEqual([claimId]);
  await page.screenshot({ path: testInfo.outputPath("tree-removed.png") });
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(removed);
  await btn(page, "Bygg").click();
  await clickWorldPoint(page, [tree.position[0], tree.position[1], tree.position[2]]);
  await expect(btn(page, "Plantera tillbaka trädet")).toBeVisible({ timeout: 30_000 });
  await btn(page, "Plantera tillbaka trädet").click();
  await expect
    .poll(async () => (await nativeWorld(page)).objects.length, { timeout: 30_000 })
    .toBe(0);
  const replanted = await nativeWorld(page);
  expect(replanted.header.revision).toBe(removed.header.revision + 1);
  expect(replanted.claims).toEqual(removed.claims);
  await btn(page, "Lägg undan verktyget").click();
  await page.screenshot({ path: testInfo.outputPath("tree-replanted.png") });
  await btn(page, "Fler verktyg").click();
  await btn(page, "Samla trä").click();
  await expect
    .poll(
      async () =>
        (await nativeWorld(page)).objects.some(
          (o) => o.entityId === tree.id && o.value.kind === "removed",
        ),
      { timeout: 45_000 },
    )
    .toBe(true);
  expect((await nativeWorld(page)).claims).toEqual(removed.claims);
  const yard = materializePlannedFacilities(bound.plan!).mining.construction;
  expect(
    avatarStandStatus(a.sampleBase, [yard.standoff.x, yard.standoff.y + 0.001, yard.standoff.z]),
  ).toBe("safe");
  await approach(page, yard.standoff);
  await btn(page, "Bygg något").click({ timeout: 45_000 });
  await page.getByRole("button", { name: /Träkloss/ }).click();
  await expect(btn(page, "Bygg här")).toBeEnabled({ timeout: 45_000 });
  await btn(page, "Bygg här").click();
  await expect
    .poll(
      async () => (await nativeWorld(page)).objects.filter((o) => o.value.kind === "placed").length,
      { timeout: 30_000 },
    )
    .toBe(1);
  const built = await nativeWorld(page);
  const build = built.objects.find((o) => o.value.kind === "placed")!;
  expect(built.claims).toEqual(removed.claims);
  await expect(page.getByRole("region", { name: "Byggverktyg" })).toContainText("Trä 0 · Sten 0");
  await btn(page, "Lägg undan verktyget").click();
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(built);
  await btn(page, "Bygg").click();
  const p = build.value.placement.position;
  await clickWorldPoint(page, [p[0], p[1] + 0.5, p[2]]);
  await expect(btn(page, "Ta bort bygget")).toBeVisible({ timeout: 30_000 });
  await btn(page, "Ta bort bygget").click();
  await expect
    .poll(
      async () => (await nativeWorld(page)).objects.some((o) => o.entityId === build.entityId),
      { timeout: 30_000 },
    )
    .toBe(false);
  const refunded = await nativeWorld(page);
  expect(refunded.header.revision).toBe(built.header.revision + 1);
  expect(refunded.header.terrainRevision).toBe(0);
  expect(refunded.claims).toEqual(built.claims);
  await expect(page.getByRole("region", { name: "Byggverktyg" })).toContainText("Trä 1 · Sten 0");
  await page.screenshot({ path: testInfo.outputPath("refund.png") });
  await page.reload();
  await continueGame(page);
  expect(await nativeWorld(page)).toEqual(refunded);
  expect(errors).toEqual([]);
});
