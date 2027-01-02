import { expect, test, type Page } from "@playwright/test";
import { createNewComposedTerrain } from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import {
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
} from "../../src/application/plannedOpenWorldView";
import { defaultGameState } from "../../src/application/progression";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";
import type { Vector3Like } from "../../src/domain/model";
import { expectHudDisjoint, expectHudTargets } from "./fixtures/hudGeometry";
import { readyStandingSurface } from "../../src/domain/world/facilitySurface";
async function snapshot(page: Page): Promise<ReadyProceduralGame> {
  return page.evaluate(() => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    return JSON.parse(localStorage.getItem(`find-the-onki-v4-checkpoint:${id}`)!);
  });
}
async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator(".terrain-tool-hud")).not.toContainText("Laddar terräng", {
    timeout: 120_000,
  });
}
test("fly, land, exit and reboard the actual grass-strip airplane across streamed ground", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: /Johan/i }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill("12345");
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  await ready(page);
  const record = await snapshot(page),
    bound = createNewComposedTerrain(record.seed, mountainStarterSiteTemplates);
  const spawn = resolvePlannedInitialPose(bound.plan!);
  const plane = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position).view.airplane!
    .parking;
  // Pose-only precondition at the legitimate walk-up point; preserves world,
  // story and all terrain rows. Never seeds an occupied or airborne state.
  await page.evaluate(
    ({ record, pose }) =>
      localStorage.setItem(
        `find-the-onki-v4-checkpoint:${record.worldId}`,
        JSON.stringify({ ...record, story: { ...record.story, worldPosition: pose } }),
      ),
    { record, pose: plane.exitPosition },
  );
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  const board = page.getByRole("button", { name: "Stig ombord på Gräshoppsplanet", exact: true });
  await expect(board).toBeVisible({ timeout: 60_000 });
  await board.click();
  const controls = page.getByRole("region", { name: "Flygplansreglage" });
  await expect(controls).toHaveAttribute("data-airplane-phase", "taxi");
  await expect(page.locator(".terrain-tool-hud")).toBeHidden();
  await expect(page.locator(".pig-hotbar")).toHaveCount(0);
  await expect(page.locator(".pig-touch-pad")).toHaveCount(0);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await page.setViewportSize({ width: 720, height: 390 });
  await expectHudDisjoint(page, ".airplane-readout", ".pig-hud-top-left");
  await expectHudDisjoint(page, ".airplane-readout", ".pig-hud-top-right");
  await expectHudTargets(page, ".airplane-directions button, .airplane-actions button");
  await page.setViewportSize({ width: 320, height: 720 });
  await expectHudDisjoint(page, ".airplane-directions", ".airplane-actions");
  await expectHudTargets(page, ".airplane-directions button, .airplane-actions button");
  const pose = async (): Promise<Vector3Like> =>
    JSON.parse((await controls.getAttribute("data-airplane-position"))!);
  const throttle = await page
    .getByRole("button", { name: "Gasa / lyft", exact: true })
    .boundingBox();
  expect(throttle).not.toBeNull();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: throttle!.x + throttle!.width / 2, y: throttle!.y + throttle!.height / 2 }],
  });
  try {
    await expect
      .poll(
        async () => {
          const p = await pose();
          return Math.hypot(p.x - plane.position.x, p.z - plane.position.z);
        },
        { timeout: 60_000 },
      )
      .toBeGreaterThan(25);
    await expect
      .poll(async () => (await pose()).y - plane.position.y, { timeout: 60_000 })
      .toBeGreaterThan(9);
  } finally {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  }
  await expect(controls).toHaveAttribute("data-airplane-phase", "airborne");
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await page.setViewportSize({ width: 1200, height: 900 });
  const before = await pose();
  await page.keyboard.down("d");
  try {
    await expect
      .poll(async () => Math.hypot((await pose()).x - before.x, (await pose()).z - before.z), {
        timeout: 30_000,
      })
      .toBeGreaterThan(10);
  } finally {
    await page.keyboard.up("d");
  }
  await expect(page.getByRole("button", { name: "Landa", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Landa", exact: true }).click();
  await expect(controls).toHaveAttribute("data-airplane-phase", "landing");
  // An airborne checkpoint must remain the actual safe standing pose, not
  // the transient simulated aircraft coordinate. Reload remains same world.
  const airborne = await snapshot(page);
  expect(airborne.worldId).toBe(record.worldId);
  expect(airborne.link).toEqual(record.link);
  expect(airborne.story.worldPosition).toEqual(plane.exitPosition);
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(controls).toHaveCount(0);
  expect((await snapshot(page)).worldId).toBe(record.worldId);
  // The unparked first flight was intentionally abandoned on reload. Board the
  // original plane and fly the independently checked straight landing route
  // through actual seed-12345 terrain; no preseeded flight or landing state.
  await expect(board).toBeVisible({ timeout: 60_000 });
  await board.click();
  await expect(controls).toHaveAttribute("data-airplane-phase", "taxi");
  await page.keyboard.down("w");
  try {
    await expect
      .poll(
        async () => {
          const p = await pose();
          return Math.hypot(p.x - plane.position.x, p.z - plane.position.z);
        },
        { timeout: 60_000, intervals: [50, 80, 120] },
      )
      .toBeGreaterThan(25);
    await expect(controls).toHaveAttribute("data-airplane-phase", "airborne");
  } finally {
    await page.keyboard.up("w");
  }
  await page.getByRole("button", { name: "Landa", exact: true }).click();
  await expect(controls).toHaveAttribute("data-airplane-phase", "landing");
  await expect(controls).toHaveAttribute("data-airplane-phase", "taxi", { timeout: 120_000 });
  const exit = page.getByRole("button", { name: "Stig ur flygplanet", exact: true });
  await expect(exit).toBeEnabled({ timeout: 45_000 });
  const landed = await pose();
  expect(Math.hypot(landed.x - plane.position.x, landed.z - plane.position.z)).toBeGreaterThan(50);
  await exit.click();
  await expect(controls).toHaveCount(0);
  await expect.poll(async () => !!(await snapshot(page)).story.worldAirplane).toBe(true);
  const parked = await snapshot(page);
  const parking = parked.story.worldAirplane!;
  expect(parked.worldId).toBe(record.worldId);
  expect(parked.link).toEqual(record.link);
  expect(parked.story.detective).toEqual(record.story.detective);
  expect(Math.hypot(parking.position.x - landed.x, parking.position.z - landed.z)).toBeLessThan(1);
  expect(readyStandingSurface(bound.authority.sampleBase, parking.exitPosition)).toBe(true);
  expect(
    Math.hypot(
      parked.story.worldPosition!.x - parking.exitPosition.x,
      parked.story.worldPosition!.z - parking.exitPosition.z,
    ),
  ).toBeLessThan(0.1);
  // A real reload keeps the relocated aircraft, not its original grass strip.
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect((await snapshot(page)).story.worldAirplane).toEqual(parking);
  await expect(board).toBeVisible({ timeout: 60_000 });
  await board.click();
  await expect(controls).toHaveAttribute("data-airplane-phase", "taxi");
  expect(await pose()).toEqual(parking.position);
  await expect(exit).toBeEnabled({ timeout: 45_000 });
  await exit.click();
  await expect(controls).toHaveCount(0);
  expect((await snapshot(page)).story.worldAirplane).toEqual(parking);
  expect(errors).toEqual([]);
});
