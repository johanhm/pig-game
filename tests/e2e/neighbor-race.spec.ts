import { expect, test, type Page } from "@playwright/test";
import { farmhouseForTarget, farmhouseWorld } from "../../src/domain/world/farmhouse";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../src/application/plannedWorldFacilities";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import {
  farmBoardStandoff,
  initialFarmVehicleSession,
  type FarmVehicleSession,
} from "../../src/domain/farmActivity/worldSession";
import { FARM_VEHICLE_SAVE_KEY } from "../../src/platform/farmVehiclePersistence";
import type { Vector3Like } from "../../src/domain/model";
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
async function newGame(page: Page, seed = 12345, characterName = "Johan") {
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: new RegExp(characterName, "i") }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill(String(seed));
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  await ready(page);
  const initial = await snapshot(page);
  const bound = createNewComposedTerrain(initial.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, initial.link.identity)).toBe(true);
  expect(bound.plan).not.toBeNull();
  return { initial, bound, facilities: materializePlannedFacilities(bound.plan!) };
}
/** Test fixture only: use a verified authored standing pose on the exact generated
 * surface for a distant facility. Never write vehicle, story, progress, IDB or audio. */
async function distantWalkingCheckpoint(
  page: Page,
  point: Vector3Like,
  bound: ReturnType<typeof createNewComposedTerrain>,
) {
  const before = await snapshot(page);
  expect(avatarStandStatus(bound.authority.sampleBase, [point.x, point.y, point.z])).toBe("safe");
  await page.evaluate((position) => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    const key = `find-the-onki-v4-checkpoint:${id}`;
    const save = JSON.parse(localStorage.getItem(key)!);
    save.story.worldPosition = position;
    localStorage.setItem(key, JSON.stringify(save));
  }, point);
  const written = await snapshot(page);
  expect(written).toEqual({ ...before, story: { ...before.story, worldPosition: point } });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect((await snapshot(page)).link).toEqual(before.link);
}
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);

test("drive actual neighbor race gates, win once, return to home and display persistent trophy", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && /shader|WebGLProgram|THREE/i.test(m.text())) errors.push(m.text());
  });
  const { initial, bound, facilities } = await newGame(page, 12345, "Jennie");
  const site = facilities.farmVehicle.site,
    standing = farmBoardStandoff(site, initialFarmVehicleSession(site))!;
  await distantWalkingCheckpoint(page, standing, bound);
  await expect(page.getByText(/^Enter\/E: Kör traktorn$/i)).toBeVisible({ timeout: 60000 });
  await page.keyboard.press("e");
  const hud = page.getByRole("region", { name: "Traktorns reglage och gårdsuppdrag" });
  await expect(hud.getByRole("heading", { name: "På gården" })).toBeVisible();
  await hud.getByRole("button", { name: "Grannracet", exact: true }).click();
  await expect(hud.getByRole("region", { name: "Grannarnas spökvarv" })).toBeVisible();
  const session = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).session as FarmVehicleSession,
      FARM_VEHICLE_SAVE_KEY,
    );
  const speed = () => hud.getByLabel("Traktorns fart").getAttribute("data-speed").then(Number);
  const held = new Set<string>();
  async function keys(next: string[]) {
    for (const key of [...held])
      if (!next.includes(key)) {
        await page.keyboard.up(key);
        held.delete(key);
      }
    for (const key of next)
      if (!held.has(key)) {
        await page.keyboard.down(key);
        held.add(key);
      }
  }
  try {
    for (let i = 0; i < 500; i++) {
      const state = await session(),
        race = state.race!;
      if (race.phase === "finished") break;
      const gate = site.raceRoute.checkpoints[race.cleared];
      if (!gate) break;
      const p = state.tractor.position,
        target = gate.center;
      const raw = Math.atan2(target.x - p.x, target.z - p.z) - state.tractor.yaw;
      const diff = Math.atan2(Math.sin(raw), Math.cos(raw));
      const actualSpeed = await speed();
      const targetSpeed = Math.abs(diff) > 0.5 ? 1.25 : distance(p, target) < 3 ? 1.8 : 3.7;
      const desired: string[] = [];
      if (actualSpeed < targetSpeed) desired.push("ArrowUp");
      else if (actualSpeed > targetSpeed + 0.35) desired.push("ArrowDown");
      if (diff > 0.055) desired.push("ArrowLeft");
      else if (diff < -0.055) desired.push("ArrowRight");
      await keys(desired);
      await page.waitForTimeout(140);
    }
    await keys(["Shift"]);
    await expect.poll(async () => Math.abs(await speed()), { timeout: 20000 }).toBeLessThan(0.22);
  } finally {
    await keys([]);
  }
  const final = await session();
  expect(final.race?.phase).toBe("finished");
  expect(final.race?.cleared).toBe(4);
  expect(final.winningRaceMs).toBeGreaterThan(0);
  await expect(hud.getByText(/Du vann grannracet/)).toBeVisible();
  const won = final.winningRaceMs;
  await hud.getByRole("button", { name: "Grannracet", exact: true }).click();
  expect((await session()).winningRaceMs).toBe(won);
  await hud.getByRole("button", { name: "Stig ur traktorn" }).click();
  await expect(hud).toHaveCount(0);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((t) => t.id === "squeaky-drawer"),
  )!;
  const home = farmhouseWorld(house, { x: 0, y: 0, z: 0.6 });
  await distantWalkingCheckpoint(page, home, bound);
  await expect(
    page.locator(".world-home-farm-sign").filter({ hasText: "Gyllene traktorn" }),
  ).toBeVisible();
  expect((await session()).winningRaceMs).toBe(won);
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  expect(errors).toEqual([]);
});
