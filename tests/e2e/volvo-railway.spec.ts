import { expect, test, type Page } from "@playwright/test";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { prepareVolvoRailway } from "../../src/test/volvoRailway";
import { solveVolvoGround } from "../../src/domain/world/volvoSurface";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";

async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".terrain-tool-hud")).not.toContainText("Laddar terräng", {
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
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("pig-game-worlds-v4", 1);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const tx = db.transaction(["worlds", "chunks", "resource-claims"], "readonly");
      const get = <T>(r: IDBRequest<T>) =>
        new Promise<T>((res, rej) => {
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        });
      return await Promise.all([
        get(tx.objectStore("worlds").get(id!)),
        get(tx.objectStore("chunks").index("worldId").getAll(id!)),
        get(tx.objectStore("resource-claims").index("worldId").getAll(id!)),
      ]);
    } finally {
      db.close();
    }
  });
}

test("real Volvo crosses a dry stepped approach underneath Gransjön railway by driving", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill("12345");
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  await ready(page);
  const original = await snapshot(page),
    nativeBefore = await nativeWorld(page);
  const bound = createNewComposedTerrain(original.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(original.link.identity, bound.authority.identity)).toBe(true);
  const fixture = prepareVolvoRailway(bound);
  // Pose-only checkpoint, no manufactured road, no save mutation of any
  // terrain rows or story progress, no pre-authorized vehicle occupancy.
  await page.evaluate(
    ({ record, parked, walker }) => {
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({
          ...record,
          story: {
            ...record.story,
            worldPosition: walker,
            worldVehicle: parked,
            worldVehicles: { ...record.story.worldVehicles, "ow-volvo-amazon": parked },
          },
        }),
      );
    },
    { record: original, parked: fixture.parked, walker: fixture.walker },
  );
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect((await snapshot(page)).story.worldVehicle).toEqual(fixture.parked);
  const canvas = await page.locator("canvas").elementHandle();
  expect(await canvas!.evaluate((el) => !!(el as HTMLCanvasElement).getContext("webgl2"))).toBe(
    true,
  );
  await expect(page.getByRole("button", { name: "Kör Volvo Amazon", exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await page.keyboard.press("e");
  await expect
    .poll(async () => (await snapshot(page)).story.worldVehicle?.occupied, { timeout: 30_000 })
    .toBe(true);
  const boarded = await snapshot(page);
  expect(boarded.story.worldVehicle?.vehicleId).toBe("ow-volvo-amazon");
  const along = (x: number, z: number) =>
    (x - fixture.center.x) * fixture.nx + (z - fixture.center.z) * fixture.nz;
  expect(
    along(boarded.story.worldVehicle!.position.x, boarded.story.worldVehicle!.position.z),
  ).toBeCloseTo(-6, 1);
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const v = (await snapshot(page)).story.worldVehicle;
          return v?.occupied && v.vehicleId === "ow-volvo-amazon"
            ? along(v.position.x, v.position.z)
            : -Infinity;
        },
        { timeout: 90_000, intervals: [100, 150, 200, 250] },
      )
      .toBeGreaterThan(4.8);
  } finally {
    await page.keyboard.up("w");
  }
  const after = await snapshot(page);
  const v = after.story.worldVehicle!;
  expect(v.occupied).toBe(true);
  expect(v.vehicleId).toBe("ow-volvo-amazon");
  // Both ends of the vehicle are beyond the rail center; actual movement was
  // through the valley and up its staircase, not a scene transition/teleport.
  expect(
    Math.abs(
      (v.position.x - fixture.center.x) * fixture.nz -
        (v.position.z - fixture.center.z) * fixture.nx,
    ),
  ).toBeLessThan(0.5);
  expect(along(v.position.x, v.position.z)).toBeGreaterThan(4.8);
  expect(v.position.y).toBeGreaterThan(boarded.story.worldVehicle!.position.y + 1);
  expect(
    solveVolvoGround(
      bound.authority.sampleBase,
      { position: v.position, yaw: v.rotationY },
      v.position.y,
      fixture.obstacles,
    ),
  ).not.toBeNull();
  expect(after.worldId).toBe(original.worldId);
  expect(after.link).toEqual(original.link);
  expect(after.story.detective).toEqual(original.story.detective);
  expect(await nativeWorld(page)).toEqual(nativeBefore);
  expect(
    await canvas!.evaluate((el) => {
      const gl = (el as HTMLCanvasElement).getContext("webgl2");
      return el === document.querySelector("canvas") && !!gl && !gl.isContextLost();
    }),
  ).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("actual-gransjon-road-crossing.png") });
  expect(errors).toEqual([]);
});
