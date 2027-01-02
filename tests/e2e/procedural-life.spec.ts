import { orchardTarget } from "../../src/content/activities/orchardLocation";
import { trafficRoads, trafficPose, trafficSurface } from "../../src/rendering/shared/roadTraffic";
import { selectGameView } from "../../src/application/gameView";
import { defaultGameState, gameReducer } from "../../src/application/progression";
import { farmShopTarget } from "../../src/content/activities/shopLocation";
import { preserveTargets } from "../../src/content/activities/preserveLocations";
import { createActivityState, reduceActivity } from "../../src/domain/activities";
import { gardenId } from "../../src/domain/activities/garden";
import { worldClockStorageKey } from "../../src/platform/worldClockPersistence";
import { bedApproach } from "../../src/domain/world/sleep";
import {
  farmhouseForTarget,
  farmhouseLocal,
  farmhouseWorld,
  farmhouseZone,
} from "../../src/domain/world/farmhouse";
import { expect, test, type Page, type Locator, type Route } from "@playwright/test";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import {
  materializePlannedFacilities,
  relocateAuthoredPosition,
  plannedSite,
} from "../../src/application/plannedWorldFacilities";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import { giantPlaygroundId, playgroundToWorld } from "../../src/domain/activities/world";
import {
  farmBoardStandoff,
  initialFarmVehicleSession,
  type FarmVehicleSession,
} from "../../src/domain/farmActivity/worldSession";
import { FARM_VEHICLE_SAVE_KEY } from "../../src/platform/farmVehiclePersistence";
import { activityStorageKey } from "../../src/platform/activityPersistence";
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
  const active = await snapshot(page);
  expect(avatarStandStatus(bound.authority.sampleBase, [point.x, point.y, point.z])).toBe("safe");
  const gameUrl = page.url();
  const fixtureUrl = new URL("__pig-game-pose-checkpoint.html", gameUrl).href;
  const serveFixture = (route: Route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Pose fixture</title>" });
  await page.route(fixtureUrl, serveFixture);
  try {
    // Leave the active game document first: its normal frame/map checkpoint
    // writes must not race a test-only pose edit before reload. This inert
    // same-origin fixture has access to the exact same saved world, no app.
    await page.goto(fixtureUrl);
    const before = await snapshot(page);
    expect(before.worldId).toBe(active.worldId);
    expect(before.link).toEqual(active.link);
    expect(before.story.detective).toEqual(active.story.detective);
    await page.evaluate((position) => {
      const id = localStorage.getItem("find-the-onki-v4-active-world");
      const key = `find-the-onki-v4-checkpoint:${id}`;
      const save = JSON.parse(localStorage.getItem(key)!);
      save.story.worldPosition = position;
      localStorage.setItem(key, JSON.stringify(save));
    }, point);
    expect(await snapshot(page)).toEqual({
      ...before,
      story: { ...before.story, worldPosition: point },
    });
    await page.goto(gameUrl);
    await page.getByRole("button", { name: /^Fortsätt/ }).click();
    await ready(page);
    const resumed = await snapshot(page);
    expect(resumed.worldId).toBe(before.worldId);
    expect(resumed.link).toEqual(before.link);
    expect(resumed.story.detective).toEqual(before.story.detective);
    expect(resumed.story.worldPosition).not.toBeNull();
    const position = resumed.story.worldPosition!;
    expect(
      Math.hypot(position.x - point.x, position.y - point.y, position.z - point.z),
    ).toBeLessThan(0.25);
  } finally {
    await page.unroute(fixtureUrl, serveFixture);
  }
}
async function clickWorldMarker(page: Page, marker: Locator) {
  await expect(marker).toBeVisible({ timeout: 45_000 });
  const hit = () =>
    marker.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      const top = document.elementFromPoint(x, y);
      return top && el.contains(top) ? { x, y } : null;
    });
  await expect.poll(hit, { timeout: 30_000 }).not.toBeNull();
  const p = await hit();
  if (!p) throw Error("No genuine marker pointer target");
  await page.mouse.click(p.x, p.y);
}
async function assertSameCanvas(
  canvas: NonNullable<Awaited<ReturnType<Locator["elementHandle"]>>>,
) {
  expect(
    await canvas.evaluate(
      (el) =>
        el === document.querySelector("canvas") && !!(el as HTMLCanvasElement).getContext("webgl2"),
    ),
  ).toBe(true);
}
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
async function pressUntil(page: Page, key: string, assertion: () => Promise<void>) {
  await page.keyboard.down(key);
  try {
    await assertion();
  } finally {
    await page.keyboard.up(key);
  }
}

for (const [label, seconds, weather, celestial, lit] of [
  ["day", 36, "clear", "hidden", false],
  ["clear-night", 1048, "clear", "visible", true],
  ["rain-night", 126, "rain", "hidden", true],
] as const) {
  test(`grounded farm lanterns and celestial sky: ${label}`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const { initial, bound, facilities } = await newGame(page);
    const house = farmhouseForTarget(
      facilities.activities.targets.find((t) => t.id === "squeaky-drawer"),
    )!;
    const point = farmhouseWorld(house, { x: 0, y: 0, z: 1.75 });
    const canvas = page.locator("canvas");
    const key = worldClockStorageKey(initial.worldId)!;
    await page.addInitScript(
      ({ key, seconds, label }) => {
        const once = "test-farm-light-" + label;
        if (!sessionStorage.getItem(once)) {
          localStorage.setItem(key, String(seconds));
          sessionStorage.setItem(once, "yes");
        }
      },
      { key, seconds, label },
    );
    await distantWalkingCheckpoint(page, point, bound);
    await expect(page.locator(".world-canvas-shell")).toHaveAttribute(
      "data-farmhouse-ready",
      "true",
    );
    await expect(canvas).toHaveAttribute("data-sky-weather", weather);
    await expect(canvas).toHaveAttribute("data-sky-celestial", celestial);
    await expect
      .poll(async () => Number(await canvas.getAttribute("data-farm-lantern-count")))
      .toBeGreaterThanOrEqual(2);
    await expect(canvas).toHaveAttribute("data-farm-light-count", lit ? /^[12]$/ : "0");
    // Turn the actual camera to face the farmhouse entrance and lower its
    // normal orbit to allow the horizon and sky into the same screenshot.
    const deltaX = -Math.atan2(Math.sin(house.yaw), Math.cos(house.yaw)) / 0.008;
    await page.mouse.move(600, 340);
    await page.mouse.down();
    await page.mouse.move(600 + deltaX, 250, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/v4-farm-light-${label}.png` });
    if (label === "clear-night") {
      // The clear-night clock deliberately puts the lowered moon in the eastern
      // sky. Turn a little farther with the ordinary camera input to frame it.
      await page.mouse.move(600, 340);
      await page.mouse.down();
      await page.mouse.move(690, 340, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(500);
      await page.screenshot({ path: "test-results/v4-farm-light-clear-night-sky.png" });
    }
    expect((await snapshot(page)).link).toEqual(initial.link);
    expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
    expect(errors).toEqual([]);
  });
}

test("generated V4 countryside displays a bounded moving Nordic wildlife population", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { bound, initial } = await newGame(page);
  const position = relocateAuthoredPosition(plannedSite(bound.plan!, "hub"), {
    x: -12,
    y: 0,
    z: -5,
  });
  await distantWalkingCheckpoint(page, position, bound);
  const canvas = (await page.locator("canvas").elementHandle())!;
  const count = () =>
    page.locator("[data-animal-count]").getAttribute("data-animal-count").then(Number);
  await expect.poll(count, { timeout: 60_000 }).toBeGreaterThan(0);
  expect(await count()).toBeLessThanOrEqual(32);
  await expect
    .poll(
      () =>
        page
          .locator("[data-walking-animal-count]")
          .getAttribute("data-walking-animal-count")
          .then(Number),
      { timeout: 60_000 },
    )
    .toBeGreaterThan(0);
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  await assertSameCanvas(canvas);
  await page.screenshot({ path: "test-results/v4-life-wildlife.png" });
  expect(errors).toEqual([]);
});

test("actual generated rocket cruises locally, travels in orbit and lands at the same dock with unchanged story and vehicle", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { bound, facilities } = await newGame(page);
  const dock = facilities.rocketDock.dock;
  await distantWalkingCheckpoint(page, dock.exitPosition, bound);
  const before = await snapshot(page);
  const canvas = (await page.locator("canvas").elementHandle())!;
  await expect(page.getByText(/^Enter\/E: Stig ombord på Stjärnbärsraketen$/i)).toBeVisible({
    timeout: 30_000,
  });
  // A held ground key is released while flight owns keyboard input.
  await page.keyboard.down("w");
  await page.keyboard.press("e");
  await expect(page.getByRole("heading", { name: "Redo för flygäventyr!" })).toBeVisible();
  await page.keyboard.up("w");
  await assertSameCanvas(canvas);
  await page.getByRole("button", { name: "Starta!" }).click();
  await expect(page.getByRole("heading", { name: "Ovanför gården" })).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.getByRole("button", { name: "Stig ur" })).toHaveCount(0);
  const position = async () =>
    JSON.parse(
      (await page
        .getByRole("region", { name: "Stjärnbärsraketen" })
        .getAttribute("data-world-flight-position"))!,
    ) as { x: number; y: number; z: number };
  await expect
    .poll(async () =>
      Math.hypot((await position()).x - dock.position.x, (await position()).z - dock.position.z),
    )
    .toBeGreaterThan(1);
  expect((await position()).y).toBeGreaterThan(dock.position.y + 10);
  const inFlight = await snapshot(page);
  await assertSameCanvas(canvas);
  const instruments = page.getByLabel("Flygvärden");
  await pressUntil(page, "ArrowRight", () =>
    expect
      .poll(async () => Number(await instruments.getAttribute("data-flight-turn")))
      .toBeGreaterThan(0),
  );
  await page.screenshot({ path: "test-results/v4-life-rocket.png" });
  await page.getByRole("button", { name: "Till rymden" }).click();
  await expect(page.getByRole("heading", { name: "I omloppsbana" })).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.locator("canvas")).toHaveAttribute("data-rocket-orbital-rendered", "true");
  await assertSameCanvas(canvas);
  expect((await position()).y - dock.position.y).toBeGreaterThan(100_000);
  expect(distance(await position(), dock.position)).toBeLessThan(0.5);
  const orbitAngle = Number(await instruments.getAttribute("data-orbit-angle"));
  await expect
    .poll(async () => Number(await instruments.getAttribute("data-orbit-angle")))
    .not.toEqual(orbitAngle);
  await pressUntil(page, "ArrowUp", () =>
    expect
      .poll(async () => Number(await instruments.getAttribute("data-flight-altitude")))
      .toBeGreaterThan(150_000),
  );
  await page.screenshot({ path: "test-results/v4-life-rocket-orbit.png" });
  // The actual orbital HUD remains reachable at phone dimensions.
  await page.setViewportSize({ width: 390, height: 844 });
  const goHome = page.getByRole("button", { name: "Åk hem" });
  const higher = page.getByRole("button", { name: "Högre", exact: true });
  await expect(goHome).toBeVisible();
  await expect(higher).toBeVisible();
  const homeBounds = (await goHome.boundingBox())!;
  const higherBounds = (await higher.boundingBox())!;
  expect(homeBounds.x + homeBounds.width).toBeLessThan(higherBounds.x);
  expect(higherBounds.x + higherBounds.width).toBeLessThanOrEqual(390);
  expect(homeBounds.y + homeBounds.height).toBeLessThanOrEqual(844);
  const lower = page.getByRole("button", { name: "Lägre", exact: true });
  const lowerBounds = (await lower.boundingBox())!;
  const touchPoint = {
    x: lowerBounds.x + lowerBounds.width / 2,
    y: lowerBounds.y + lowerBounds.height / 2,
  };
  expect(
    await lower.evaluate(
      (el, point) => el.contains(document.elementFromPoint(point.x, point.y)),
      touchPoint,
    ),
  ).toBe(true);
  const beforeTouch = Number(await instruments.getAttribute("data-flight-altitude"));
  const touchClient = await page.context().newCDPSession(page);
  try {
    await touchClient.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [touchPoint],
    });
    await expect
      .poll(async () => Number(await instruments.getAttribute("data-flight-altitude")))
      .toBeLessThan(beforeTouch - 5000);
  } finally {
    await touchClient.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await touchClient.detach();
  }
  await page.screenshot({ path: "test-results/v4-life-rocket-orbit-phone.png" });
  await page.setViewportSize({ width: 1200, height: 900 });
  const stillFlying = await snapshot(page);
  expect(stillFlying.story.worldPosition).toEqual(inFlight.story.worldPosition);
  expect(stillFlying.map).toEqual(inFlight.map);
  await page.getByRole("button", { name: "Åk hem" }).click();
  await expect(page.getByRole("heading", { name: "Tryggt tillbaka" })).toBeVisible({
    timeout: 45_000,
  });
  await expect(page.locator("canvas")).not.toHaveAttribute("data-rocket-orbital-rendered", "true");
  await assertSameCanvas(canvas);
  await expect(page.getByRole("button", { name: "Stig ur" })).toBeEnabled({ timeout: 45_000 });
  await page.getByRole("button", { name: "Stig ur" }).click();
  await expect(page.getByRole("heading", { name: "Redo för flygäventyr!" })).toHaveCount(0);
  await expect(page.getByText(/^Enter\/E: Stig ombord på Stjärnbärsraketen$/i)).toBeVisible();
  await expect
    .poll(async () => distance((await snapshot(page)).story.worldPosition!, dock.exitPosition))
    .toBeLessThan(0.5);
  // Observe several walking persistence ticks: stale input must not walk off the dock.
  await page.waitForTimeout(650);
  const after = await snapshot(page);
  expect(distance(after.story.worldPosition!, dock.exitPosition)).toBeLessThan(0.5);
  expect(after.story.worldVehicle).toEqual(before.story.worldVehicle);
  expect(after.story.detective).toEqual(before.story.detective);
  expect(after.story.checkpoint.activeSceneId).toBe("overworld");
  expect(after.link).toEqual(before.link);
  await assertSameCanvas(canvas);
  expect(errors).toEqual([]);
});

test("generated playground captures one eager held key and real touch without replacing world", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { bound, facilities, initial } = await newGame(page);
  const gate = facilities.activities.targets.find((t) => t.id === giantPlaygroundId)!;
  await distantWalkingCheckpoint(page, gate.approach, bound);
  const canvas = (await page.locator("canvas").elementHandle())!;
  // Compute real world-space heading before opening, then send exactly one
  // genuine held key immediately after the marker click, without waiting for
  // either the HUD or an animation/frame. This previously lost the down event.
  const from = playgroundToWorld(
    facilities.activities.playground,
    facilities.activities.playground.definition.start,
  );
  const to = playgroundToWorld(facilities.activities.playground, [0, 5.6]);
  const dx = to.x - from.x,
    dz = to.z - from.z;
  const key = Math.abs(dx) >= Math.abs(dz) ? (dx > 0 ? "d" : "a") : dz > 0 ? "s" : "w";
  const hud = page.getByRole("region", { name: "Leksaksrally" });
  const count = async () => {
    const readout = hud.locator(".game-mode-readout");
    if (!(await readout.count())) return -1; // waiting for real renderer HUD, not fake zero
    const text = await readout.textContent();
    const match = /^\s*Leksaker:\s*(\d+)\s*\/\s*25\s*$/.exec(text ?? "");
    return match ? Number(match[1]) : -1;
  };
  await clickWorldMarker(page, page.getByRole("button", { name: "Öppna Leksaksrally" }));
  await page.keyboard.down(key);
  let entry: ReadyProceduralGame;
  try {
    await expect(hud).toBeVisible();
    entry = await snapshot(page);
    expect(distance(entry.story.worldPosition!, gate.approach)).toBeLessThan(2);
    // Collection, not a fictional loading counter, proves first input reached
    // actual bounded physics and rendering despite separate DOM/Canvas commits.
    await expect.poll(count, { timeout: 40000 }).toBeGreaterThan(0);
  } finally {
    await page.keyboard.up(key);
  }
  await page.screenshot({ path: "test-results/v4-life-playground-eager.png" });
  await page.keyboard.press("r");
  await expect.poll(count).toBe(0);
  // Actual Chromium touch, not a synthetic React handler invocation. The
  // correctly oriented direction button must collect again from fresh state.
  const label = { a: "Rulla vänster", d: "Rulla höger", w: "Rulla upp", s: "Rulla ned" }[key];
  const direction = hud.getByRole("button", { name: label, exact: true });
  await expect(direction).toBeVisible();
  const box = await direction.boundingBox();
  if (!box) throw Error("No genuine touch target");
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  expect(
    await direction.evaluate((el, { x, y }) => el.contains(document.elementFromPoint(x, y)), {
      x,
      y,
    }),
  ).toBe(true);
  const client = await page.context().newCDPSession(page);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  });
  try {
    await expect.poll(count, { timeout: 40000 }).toBeGreaterThan(0);
  } finally {
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
  }
  await page.screenshot({ path: "test-results/v4-life-playground-touch.png" });
  await page.keyboard.press("r");
  await expect.poll(count).toBe(0);
  await page.keyboard.press("Escape");
  await expect(hud).toHaveCount(0);
  expect((await snapshot(page)).story.worldPosition).toEqual(entry.story.worldPosition);
  await assertSameCanvas(canvas);
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  expect((await snapshot(page)).story.worldVehicle).toEqual(initial.story.worldVehicle);
  expect(errors).toEqual([]);
});

test("generated village puzzle solves and persists without changing detective progress", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { bound, facilities, initial } = await newGame(page);
  // Far-side village facility; independent safe standing setup rather than rewriting the activity.
  const puzzle = facilities.activities.targets.find((t) => t.id === "toy-ball-target")!;
  await distantWalkingCheckpoint(page, puzzle.approach, bound);
  const puzzleCanvas = (await page.locator("canvas").elementHandle())!;
  await clickWorldMarker(page, page.getByRole("button", { name: "Öppna Rulla bollen" }));
  const dialog = page.getByRole("dialog", { name: "Rulla bollen" });
  await expect(dialog).toBeVisible();
  for (const direction of ["Upp", "Upp", "Höger", "Höger", "Höger", "Höger", "Ned", "Ned"]) {
    await dialog.getByRole("button", { name: direction, exact: true }).click();
  }
  await expect(dialog.getByText("Mitt i prick! Bollen hittade stjärnan.")).toBeVisible();
  const scope = activityStorageKey(initial.worldId)!;
  const completed = () =>
    page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}").completed ?? [], scope);
  await expect.poll(completed).toContain("toy-ball-target");
  const after = await snapshot(page);
  expect(after.story.detective).toEqual(initial.story.detective);
  expect(after.story.worldVehicle).toEqual(initial.story.worldVehicle);
  await assertSameCanvas(puzzleCanvas);
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(page.getByRole("dialog", { name: "Rulla bollen" })).toHaveCount(0);
  expect(await completed()).toContain("toy-ball-target");
  expect(errors).toEqual([]);
});

test("generated tractor loads, drives to real drop, exits and reloads retained delivery", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { bound, facilities } = await newGame(page);
  const site = facilities.farmVehicle.site;
  const standing = farmBoardStandoff(site, initialFarmVehicleSession(site))!;
  await distantWalkingCheckpoint(page, standing, bound);
  const before = await snapshot(page);
  const canvas = (await page.locator("canvas").elementHandle())!;
  await expect(page.getByText(/^Enter\/E: Kör traktorn$/i)).toBeVisible({ timeout: 60_000 });
  await page.keyboard.press("e");
  const hud = page.getByRole("region", { name: "Traktorns reglage och gårdsuppdrag" });
  await expect(hud.getByRole("heading", { name: "På gården" })).toBeVisible();
  await hud.getByRole("button", { name: "Koppla släp" }).click();
  await hud.getByRole("button", { name: "Lasta hö" }).click();
  await expect(hud.getByText("Hö på släpet! Kör till avlastningen.")).toBeVisible();
  const session = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).session as FarmVehicleSession,
      FARM_VEHICLE_SAVE_KEY,
    );
  const speed = () => hud.getByLabel("Traktorns fart").getAttribute("data-speed").then(Number);
  // Reuse the authored steering route as local coordinates, rotate/translate using the actual seed plan.
  const sol = plannedSite(bound.plan!, "solglantan");
  const targets = [
    { x: 35, y: 0, z: -62 },
    { x: 43.7, y: 0, z: -59.6 },
  ].map((p) => relocateAuthoredPosition(sol, p));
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
    for (const target of targets) {
      let reached = false;
      for (let i = 0; i < 240; i++) {
        const state = await session();
        const p = state.tractor.position;
        if (distance(p, target) < 0.85) {
          reached = true;
          break;
        }
        const bearing = Math.atan2(target.x - p.x, target.z - p.z) - state.tractor.yaw;
        const diff = Math.atan2(Math.sin(bearing), Math.cos(bearing));
        const actualSpeed = await speed(),
          targetSpeed = Math.abs(diff) > 0.45 ? 1.5 : 2.5;
        const desired: string[] = [];
        if (actualSpeed < targetSpeed) desired.push("ArrowUp");
        else if (actualSpeed > targetSpeed + 0.3) desired.push("ArrowDown");
        if (diff > 0.05) desired.push("ArrowLeft");
        else if (diff < -0.05) desired.push("ArrowRight");
        await keys(desired);
        await page.waitForTimeout(140);
      }
      expect(reached, `real steering reaches generated ${JSON.stringify(target)}`).toBeTruthy();
    }
    await keys(["Shift"]);
    await expect.poll(async () => Math.abs(await speed()), { timeout: 20_000 }).toBeLessThan(0.22);
  } finally {
    await keys([]);
  }
  await hud.getByRole("button", { name: "Lämna hö" }).click();
  await expect(hud.getByText("Höet är levererat! Bra jobbat.")).toBeVisible();
  await page.screenshot({ path: "test-results/v4-life-tractor.png" });
  await hud.getByRole("button", { name: "Stig ur traktorn" }).click();
  await expect(hud).toHaveCount(0);
  const parked = await session();
  expect(parked.occupied).toBe(false);
  expect(parked.delivery.completed).toBe(true);
  const exitPoint = farmBoardStandoff(site, parked)!;
  const persistedExitDistance = async () =>
    distance((await snapshot(page)).story.worldPosition!, exitPoint);
  // The HUD and the Canvas commit separately. Wait for the accepted story pose,
  // then prove the ordinary walking/persistence frames cannot overwrite it with
  // the old tractor center once that ownership handoff has settled.
  await expect.poll(persistedExitDistance).toBeLessThan(0.5);
  await page.waitForTimeout(600);
  const after = await snapshot(page);
  expect(after.story.worldVehicle).toEqual(before.story.worldVehicle);
  expect(after.story.detective).toEqual(before.story.detective);
  expect(distance(after.story.worldPosition!, exitPoint)).toBeLessThan(0.5);
  await assertSameCanvas(canvas);
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(page.getByText(/^Enter\/E: Kör traktorn$/i)).toBeVisible();
  expect(await session()).toEqual(parked);
  expect(errors).toEqual([]);
});

test.describe("generated mobile natural activity", () => {
  test.use({
    viewport: { width: 393, height: 852 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  });
  test("native mobile touches a real activity marker and returns to the same full-screen world", async ({
    page,
  }) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const { bound, facilities, initial } = await newGame(page);
    const gate = facilities.activities.targets.find((target) => target.id === giantPlaygroundId)!;
    await distantWalkingCheckpoint(page, gate.approach, bound);
    const canvas = (await page.locator("canvas").elementHandle())!;
    const marker = page.getByRole("button", { name: "Öppna Leksaksrally" });
    await expect(marker).toBeVisible({ timeout: 45000 });
    await marker.tap();
    const hud = page.getByRole("region", { name: "Leksaksrally" });
    await expect(hud).toBeVisible();
    await expect(hud.locator(".game-mode-readout")).toBeVisible();
    await page.screenshot({ path: "test-results/v4-life-mobile-marker.png" });
    await hud.getByRole("button", { name: /Lämna/ }).tap();
    await expect(hud).toHaveCount(0);
    await assertSameCanvas(canvas);
    expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
    expect((await snapshot(page)).story.worldVehicle).toEqual(initial.story.worldVehicle);
    expect(
      await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
});

test("walk into the real village farmhouse, switch automatic outfits and retain a manual wardrobe choice", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { initial, bound, facilities } = await newGame(page);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((target) => target.id === "squeaky-drawer"),
  )!;
  expect(house).toBeDefined();
  const outside = farmhouseWorld(house, { x: 0, y: 0, z: 1.75 });
  await distantWalkingCheckpoint(page, outside, bound);
  const shell = page.locator(".world-canvas-shell");
  await expect(shell).toHaveAttribute("data-farmhouse-ready", "true", { timeout: 45000 });
  await expect(page.locator(".pig-location")).toContainText("Äppelgläntans gård");
  await expect(page.locator(".world-home-farm-sign")).toContainText("Äppelgläntans gård");
  await expect(shell).toHaveAttribute("data-player-outfit", "work");
  const dir = farmhouseWorld(house, { x: 0, y: 0, z: -1 });
  const dx = dir.x - house.origin.x,
    dz = dir.z - house.origin.z;
  const forward = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "d" : "a") : dz > 0 ? "s" : "w";
  const backward = { w: "s", s: "w", a: "d", d: "a" }[forward];
  const moveUntil = async (zone: "indoor" | "kitchen" | undefined) => {
    const targetZ = zone === "indoor" ? 0.65 : zone === "kitchen" ? -0.2 : 1.7;
    for (let i = 0; i < 32; i++) {
      const current = (await snapshot(page)).story.worldPosition!;
      if (farmhouseZone(house, current) === zone) return current;
      // The persisted pose may cross a whole narrow room in one slow browser
      // checkpoint. Correct back toward the requested zone using real keys,
      // rather than keep walking into the counter after an overshoot.
      const key = farmhouseLocal(house, current).z > targetZ ? forward : backward;
      await page.keyboard.down(key);
      try {
        await page.evaluate(
          () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
        );
      } finally {
        await page.keyboard.up(key);
      }
      await page.waitForTimeout(250);
      const p = (await snapshot(page)).story.worldPosition!;
      if (farmhouseZone(house, p) === zone) return p;
    }
    throw Error(
      "Did not reach " +
        (zone ?? "exterior") +
        "; local " +
        JSON.stringify(farmhouseLocal(house, (await snapshot(page)).story.worldPosition!)),
    );
  };
  const entry = await moveUntil("indoor");
  expect(farmhouseZone(house, entry)).toBe("indoor");
  await expect(shell).toHaveAttribute("data-player-outfit", /^(indoor|pajamas)$/);
  await page.screenshot({ path: "test-results/v4-farmhouse-lounge.png" });
  const kitchen = await moveUntil("kitchen");
  expect(farmhouseZone(house, kitchen)).toBe("kitchen");
  await expect(shell).toHaveAttribute("data-player-outfit", "kitchen");
  await page.screenshot({ path: "test-results/v4-farmhouse-kitchen.png" });
  // The actual kitchen action uses the corrected Swedish label and displays
  // honest empty stock in a fresh adventure, rather than inventing harvest.
  await clickWorldMarker(
    page,
    page.getByRole("button", { name: "Öppna Saft- och syltköket", exact: true }),
  );
  const pantry = page.getByRole("dialog", { name: "Saft- och syltköket", exact: true });
  await expect(pantry).toBeVisible();
  await expect(pantry.getByRole("heading", { name: "Receptbok" })).toBeVisible();
  await expect(pantry.getByText("1 korg äpplen · 0 korgar tillgängliga")).toBeVisible();
  await expect(pantry.getByRole("button", { name: "Gör äppeljuice", exact: true })).toBeDisabled();
  await pantry.getByRole("button", { name: "Tillbaka till gården", exact: true }).click();
  await expect(pantry).toHaveCount(0);
  await moveUntil(undefined);
  await expect(shell).toHaveAttribute("data-player-outfit", "work");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Garderob" }).click();
  await page.getByRole("button", { name: /Pyjamas/ }).click();
  await expect(page.getByRole("button", { name: /Pyjamas/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(async () => (await snapshot(page)).story.wardrobeMode).toBe("pajamas");
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(shell).toHaveAttribute("data-player-outfit", "pajamas");
  const final = await snapshot(page);
  expect(final.link).toEqual(initial.link);
  expect(final.story.detective).toEqual(initial.story.detective);
  expect(errors).toEqual([]);
});

test("the indoor family phone opens fictional dialogue, returns to play, and stays hidden outdoors", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound, facilities } = await newGame(page);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((target) => target.id === "squeaky-drawer"),
  )!;
  const button = page.getByRole("button", { name: "Ring mamma och pappa", exact: true });
  const door = farmhouseWorld(house, { x: 0, y: 0, z: 1.75 });
  const lounge = farmhouseWorld(house, { x: 0, y: 0, z: 0.6 });
  const kitchen = farmhouseWorld(house, { x: 0, y: 0, z: -0.2 });
  await distantWalkingCheckpoint(page, door, bound);
  await expect(page.locator(".world-canvas-shell")).toHaveAttribute("data-farmhouse-ready", "true");
  await expect(button).toHaveCount(0);
  await distantWalkingCheckpoint(page, lounge, bound);
  const moreActivities = page.getByRole("button", { name: "Fler aktiviteter" });
  await expect(button).toHaveCount(0);
  await moreActivities.click();
  await expect(button).toBeVisible();
  const before = await snapshot(page);
  await button.click();
  const phone = page.getByRole("dialog", { name: "Ring mamma och pappa", exact: true });
  await expect(phone).toBeVisible();
  await expect(phone.getByText("Mamma:")).toBeVisible();
  await expect(phone.getByText("Pappa:")).toBeVisible();
  await phone.getByRole("button", { name: "Berätta om gården" }).click();
  await expect(phone.getByText(/djuren och odlingarna/)).toBeVisible();
  await expect(phone.getByText(/njuta av allt ni har byggt upp/)).toBeVisible();
  await page.screenshot({ path: "test-results/v4-home-phone-dialog.png" });
  await phone.getByRole("button", { name: "Lägg på" }).click();
  await expect(phone).toHaveCount(0);
  await expect(button).toHaveCount(0);
  await expect(moreActivities).toBeFocused();
  expect((await snapshot(page)).story.detective).toEqual(before.story.detective);
  await distantWalkingCheckpoint(page, kitchen, bound);
  await moreActivities.click();
  await expect(button).toBeVisible();
  await page.screenshot({ path: "test-results/v4-home-phone-kitchen.png" });
  const after = await snapshot(page);
  expect(after.link).toEqual(initial.link);
  expect(after.story.detective).toEqual(initial.story.detective);
  expect(errors).toEqual([]);
});

test("generated farmhouse kitchen preserves a real harvest and cellar stock survives reload", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound, facilities } = await newGame(page);
  const targets = preserveTargets(facilities.activities.targets);
  const kitchen = targets.find((t) => t.id === "preserve-kitchen")!;
  const cellar = targets.find((t) => t.id === "root-cellar")!;
  expect(kitchen).toBeTruthy();
  expect(cellar).toBeTruthy();
  const key = activityStorageKey(initial.worldId)!;
  // Generate a genuine autumn harvest through the same game reducer instead
  // of waiting seven real-time minutes for the seasonal clock. No pantry data
  // is seeded: all crafting, storage and retrieval happen with live UI inputs.
  let harvest = createActivityState();
  harvest = reduceActivity(harvest, { type: "enter", id: gardenId, season: "autumn" });
  harvest = reduceActivity(harvest, { type: "tend", id: gardenId, plot: 0 });
  harvest = reduceActivity(harvest, { type: "tend", id: gardenId, plot: 1 });
  harvest = reduceActivity(harvest, { type: "leave", id: gardenId });
  await page.evaluate(({ key, progress }) => localStorage.setItem(key, JSON.stringify(progress)), {
    key,
    progress: harvest.progress,
  });
  await distantWalkingCheckpoint(page, kitchen.approach, bound);
  await expect(page.locator(".world-canvas-shell")).toHaveAttribute("data-farmhouse-ready", "true");
  await expect(page.getByRole("button", { name: /Den knasiga kökslådan/ })).toHaveCount(0);
  await clickWorldMarker(page, page.getByRole("button", { name: "Öppna Saft- och syltköket" }));
  const cooking = page.getByRole("dialog", { name: "Saft- och syltköket" });
  await expect(cooking).toBeVisible();
  await expect(cooking.getByRole("button", { name: "Gör jordgubbssylt" })).toBeDisabled();
  await cooking.getByRole("button", { name: "Gör äppeljuice" }).click();
  await expect(cooking.getByRole("button", { name: "Gör äppeljuice" })).toBeDisabled();
  const stock = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), key);
  await expect.poll(async () => (await stock()).pantry?.produced[0]).toBe(1);
  await page.screenshot({ path: "test-results/v4-preserve-kitchen.png" });
  await cooking.getByRole("button", { name: "Tillbaka till gården" }).click();
  await distantWalkingCheckpoint(page, cellar.approach, bound);
  await clickWorldMarker(page, page.getByRole("button", { name: "Öppna Jordkällaren" }));
  let shelf = page.getByRole("dialog", { name: "Jordkällaren" });
  await expect(shelf).toBeVisible();
  await shelf.getByRole("button", { name: "Lagra äppeljuice" }).click();
  await shelf.getByRole("button", { name: "Lagra päron" }).click();
  await expect.poll(async () => (await stock()).pantry?.storedPreserves[0]).toBe(1);
  await expect.poll(async () => (await stock()).pantry?.storedProduce[1]).toBe(1);
  await expect(shelf.getByRole("button", { name: "Lagra äppeljuice" })).toBeDisabled();
  await page.screenshot({ path: "test-results/v4-root-cellar.png" });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(shelf).toHaveCount(0);
  await clickWorldMarker(page, page.getByRole("button", { name: "Öppna Jordkällaren" }));
  shelf = page.getByRole("dialog", { name: "Jordkällaren" });
  await shelf.getByRole("button", { name: "Hämta äppeljuice" }).click();
  await expect.poll(async () => (await stock()).pantry?.storedPreserves[0]).toBe(0);
  expect((await stock()).pantry?.storedProduce[1]).toBe(1);
  expect((await stock()).garden.harvest.slice(0, 2)).toEqual([1, 1]);
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  expect((await snapshot(page)).link).toEqual(initial.link);
  expect(errors).toEqual([]);
});

test("generated farm shop sells real collected eggs with explicit confirmation and retains the wallet on reload", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const { initial, bound, facilities } = await newGame(page);
  const care = facilities.activities.targets.find((t) => t.id === "animal-care")!;
  const shop = farmShopTarget(facilities.activities.targets)!;
  expect(care).toBeTruthy();
  expect(shop).toBeTruthy();
  const key = activityStorageKey(initial.worldId)!;
  const stock = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), key);
  await distantWalkingCheckpoint(page, care.approach, bound);
  await clickWorldMarker(
    page,
    page.getByRole("button", { name: "Öppna Djurens skötsel", exact: true }),
  );
  const animalCare = page.getByRole("dialog", { name: "Djurens skötsel", exact: true });
  await animalCare.getByRole("button", { name: "Plocka ägg", exact: true }).click();
  await expect(animalCare.getByRole("button", { name: "Plocka ägg", exact: true })).toBeDisabled();
  await expect.poll(async () => (await stock()).care?.totals.eggs).toBe(2);
  await animalCare.getByRole("button", { name: "Tillbaka till gården" }).click();
  await expect(animalCare).toHaveCount(0);
  // the accepted ground pose is recorded after leaving the modal; wait for its
  // real map checkpoint before the next pose-only test setup, so its live save
  // cannot race the fixture write.
  await expect
    .poll(async () => {
      const p = (await snapshot(page)).map.discovery.last?.position;
      return p ? distance(p, care.approach) : Infinity;
    })
    .toBeLessThan(0.15);
  await distantWalkingCheckpoint(page, shop.approach, bound);
  const shopMarker = page.getByRole("button", {
    name: "Öppna Äppelgläntans gårdsbutik",
    exact: true,
  });
  await clickWorldMarker(page, shopMarker);
  const shopDialog = page.getByRole("dialog", { name: "Äppelgläntans gårdsbutik", exact: true });
  const sell = shopDialog.getByRole("button", { name: "Sälj ägg", exact: true });
  await expect(shopDialog.getByText("Plånbok: 0 mynt")).toBeVisible();
  await sell.click();
  await expect(shopDialog.getByRole("group", { name: "Bekräfta försäljning" })).toBeVisible();
  await expect(shopDialog.getByText("Plånbok: 0 mynt")).toBeVisible();
  await shopDialog.getByRole("button", { name: "Avbryt", exact: true }).click();
  await expect(sell).toBeEnabled();
  for (let i = 1; i <= 2; i++) {
    await sell.click();
    await shopDialog.getByRole("button", { name: "Bekräfta försäljning", exact: true }).click();
    await expect.poll(async () => (await stock()).pantry?.shop?.soldEggs).toBe(i);
    await expect(shopDialog.getByText(`Plånbok: ${i * 2} mynt`)).toBeVisible();
  }
  await expect(sell).toBeDisabled();
  await page.screenshot({ path: "test-results/v4-farm-shop.png" });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await clickWorldMarker(page, shopMarker);
  await expect(shopDialog.getByText("Plånbok: 4 mynt")).toBeVisible();
  await expect(sell).toBeDisabled();
  expect((await stock()).care.totals.eggs).toBe(2);
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  expect((await snapshot(page)).link).toEqual(initial.link);
  expect(errors).toEqual([]);
});

test("sleep by the actual home bed advances to morning once and preserves the same saved world", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound, facilities } = await newGame(page);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((t) => t.id === "squeaky-drawer"),
  )!;
  const bed = farmhouseWorld(house, bedApproach),
    key = worldClockStorageKey(initial.worldId)!;
  // Set just the world's clock to a validated night checkpoint at the next
  // document load, after the outgoing page's normal clock save. No sleep state,
  // inventory, story, or completed chore is written by the fixture.
  await page.addInitScript(
    ({ key }) => {
      if (!sessionStorage.getItem("test-evening-clock")) {
        localStorage.setItem(key, "140");
        sessionStorage.setItem("test-evening-clock", "yes");
      }
    },
    { key },
  );
  await distantWalkingCheckpoint(page, bed, bound);
  const action = page.getByRole("button", { name: "Sov till morgonen", exact: true });
  await expect(action).toBeVisible();
  await expect(action).toBeEnabled();
  await page.screenshot({ path: "test-results/v4-home-sleep-before.png" });
  await action.click();
  const dayAction = page.getByRole("button", { name: "Sängen · sov när det blir kväll" });
  await expect(dayAction).toBeDisabled();
  const worldTime = () => page.evaluate((k) => Number(localStorage.getItem(k)), key);
  await expect.poll(worldTime).toBeGreaterThanOrEqual(180);
  expect(await worldTime()).toBeLessThan(205);
  await page.screenshot({ path: "test-results/v4-home-sleep-after.png" });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(dayAction).toBeDisabled();
  expect(await worldTime()).toBeGreaterThanOrEqual(180);
  const after = await snapshot(page);
  expect(after.link).toEqual(initial.link);
  expect(after.story.detective).toEqual(initial.story.detective);
  expect(after.story.worldVehicle).toEqual(initial.story.worldVehicle);
  expect(errors).toEqual([]);
});

test("a real motorway car yields to a walker, can be driven and exits without replacing the parked fleet", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound } = await newGame(page);
  const generated = selectGameView(
    {
      ...gameReducer(defaultGameState, { type: "startGame", characterId: "johan" }),
      worldPosition: initial.story.worldPosition!,
    },
    bound,
  ).worldView!;
  const traffic = trafficRoads(generated.roadNavigationNodes, generated.plannedTerrain!.roadCells);
  const point = traffic.roads
    .flatMap((road) =>
      [0, 1].map((lane) => {
        const car = trafficPose(road, 0, lane);
        const x = car.x + Math.sin(car.yaw) * 3,
          z = car.z + Math.cos(car.yaw) * 3;
        const y = trafficSurface(traffic.heights, x, z);
        return y === undefined ? null : { x, y, z };
      }),
    )
    .find(
      (p): p is Vector3Like =>
        !!p && avatarStandStatus(bound.authority.sampleBase, [p.x, p.y, p.z]) === "safe",
    );
  expect(point).toBeTruthy();
  await distantWalkingCheckpoint(page, point!, bound);
  const board = page.getByRole("button", { name: "Hoppa in i trafikbilen", exact: true });
  await expect(board).toBeVisible({ timeout: 60000 });
  await page.screenshot({ path: "test-results/v4-traffic-yield.png" });
  await board.click();
  const gear = page.getByLabel("Växel och varvtal");
  await expect(gear).toBeVisible({ timeout: 30000 });
  expect((await snapshot(page)).story.worldVehicle).toEqual(initial.story.worldVehicle);
  await page.keyboard.down("w");
  try {
    await expect
      .poll(async () => parseInt((await page.getByLabel("Bilens fart").textContent()) ?? "0", 10), {
        timeout: 20000,
      })
      .toBeGreaterThan(0);
  } finally {
    await page.keyboard.up("w");
  }
  await page.screenshot({ path: "test-results/v4-traffic-drive.png" });
  await page.keyboard.press("e");
  await expect(gear).toHaveCount(0, { timeout: 30000 });
  const parked = await snapshot(page);
  expect(parked.story.worldVehicle).toEqual(initial.story.worldVehicle);
  expect(parked.story.detective).toEqual(initial.story.detective);
  const feet = parked.story.worldPosition!;
  expect(avatarStandStatus(bound.authority.sampleBase, [feet.x, feet.y, feet.z])).toBe("safe");
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  await expect(gear).toHaveCount(0);
  expect((await snapshot(page)).story.worldVehicle).toEqual(initial.story.worldVehicle);
  expect(errors).toEqual([]);
});

test("real orchard ladder animates apple picking; cancelling grants nothing and completing grants exactly one basket", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound, facilities } = await newGame(page);
  const orchard = orchardTarget(facilities.activities.targets)!;
  expect(orchard).toBeTruthy();
  const clockKey = worldClockStorageKey(initial.worldId)!;
  await page.addInitScript(
    ({ key }) => {
      if (!sessionStorage.getItem("test-orchard-autumn")) {
        localStorage.setItem(key, "576");
        sessionStorage.setItem("test-orchard-autumn", "yes");
      }
    },
    { key: clockKey },
  );
  await distantWalkingCheckpoint(page, orchard.approach, bound);
  const button = page.getByRole("button", { name: "Plocka äpplen", exact: true });
  await expect(button).toBeVisible({ timeout: 30000 });
  const canvas = (await page.locator("canvas").elementHandle())!;
  const key = activityStorageKey(initial.worldId)!;
  const harvest = () =>
    page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? "{}").garden?.harvest?.[0] ?? 0,
      key,
    );
  await clickWorldMarker(page, button);
  const picking = page.getByRole("region", { name: "Plockar äpplen" });
  await expect(picking).toBeVisible();
  expect(await harvest()).toBe(0);
  await picking.getByRole("button", { name: "Avbryt plockning" }).click();
  await expect(picking).toHaveCount(0);
  expect(await harvest()).toBe(0);
  await clickWorldMarker(page, button);
  await expect(picking).toBeVisible();
  await page.waitForTimeout(1600);
  await page.screenshot({ path: "test-results/v4-orchard-climb.png" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "test-results/v4-orchard-pick.png" });
  await expect.poll(harvest, { timeout: 30000 }).toBe(1);
  await expect(picking).toHaveCount(0);
  await expect(button).toHaveCount(0);
  const after = await snapshot(page);
  expect(distance(after.story.worldPosition!, orchard.approach)).toBeLessThan(0.0001);
  expect(after.story.detective).toEqual(initial.story.detective);
  expect(after.link).toEqual(initial.link);
  await assertSameCanvas(canvas);
  await page.screenshot({ path: "test-results/v4-orchard-harvested.png" });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect(await harvest()).toBe(1);
  await expect(button).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Jennie asks fictional Johan to climb and thanks him safely on the ground", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound, facilities } = await newGame(page, 12345, "Jennie");
  const orchard = orchardTarget(facilities.activities.targets)!;
  const clockKey = worldClockStorageKey(initial.worldId)!;
  await page.addInitScript(
    ({ key }) => {
      if (!sessionStorage.getItem("test-tall-orchard-autumn")) {
        localStorage.setItem(key, "576");
        sessionStorage.setItem("test-tall-orchard-autumn", "yes");
      }
    },
    { key: clockKey },
  );
  await distantWalkingCheckpoint(page, orchard.approach, bound);
  const low = page.getByRole("button", { name: "Plocka äpplen", exact: true });
  const help = page.getByRole("button", { name: "Be Johan plocka", exact: true });
  const key = activityStorageKey(initial.worldId)!;
  const harvest = () =>
    page.evaluate(
      (k) => JSON.parse(localStorage.getItem(k) ?? "{}").garden?.harvest?.[0] ?? 0,
      key,
    );
  await clickWorldMarker(page, low);
  const picking = page.getByRole("region", { name: "Plockar äpplen" });
  await expect(picking.getByText(/Ingen stege behövs/)).toBeVisible();
  await page.screenshot({ path: "test-results/v4-jennie-low-apple.png" });
  await picking.getByRole("button", { name: "Avbryt plockning" }).click();
  await expect(picking).toHaveCount(0);
  expect(await harvest()).toBe(0);
  await clickWorldMarker(page, help);
  await expect(
    picking.getByText(/Absolut, mitt hjärtas fröjd och eviga längtan. Det fixar jag!/),
  ).toBeVisible();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "test-results/v4-johan-helps-tall-tree.png" });
  await expect(page.getByText("♥ Tack Johan! Puss på kinden.")).toBeVisible({ timeout: 30000 });
  await page.screenshot({ path: "test-results/v4-jennie-johan-cheek-thanks.png" });
  await expect.poll(harvest, { timeout: 30000 }).toBe(1);
  await expect(picking).toHaveCount(0);
  const after = await snapshot(page);
  expect(after.story.selectedCharacterId).toBe("jennie");
  expect(distance(after.story.worldPosition!, orchard.approach)).toBeLessThan(0.0001);
  expect(after.story.detective).toEqual(initial.story.detective);
  expect(after.link).toEqual(initial.link);
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect(await harvest()).toBe(1);
  expect((await snapshot(page)).story.selectedCharacterId).toBe("jennie");
  expect(errors).toEqual([]);
});

test("whistle brings parked car and rocket to a safe nearby spot without moving the player", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const { initial, bound } = await newGame(page);
  // Authored grade on the distant farm: original fleet/dock remain unchanged.
  const point = relocateAuthoredPosition(plannedSite(bound.plan!, "solglantan"), {
    x: 35,
    y: 0,
    z: -62,
  });
  await distantWalkingCheckpoint(page, point, bound);
  const before = await snapshot(page);
  await page.getByRole("button", { name: "Fler verktyg" }).click();
  await page.getByRole("button", { name: "Vissla på bilen", exact: true }).click();
  await expect(page.getByText(/Bilen har kommit!/)).toBeVisible({ timeout: 45000 });
  const car = await snapshot(page);
  expect(distance(car.story.worldPosition!, point)).toBeLessThan(0.02);
  expect(distance(car.story.worldVehicle!.position, point)).toBeGreaterThan(3.8);
  expect(distance(car.story.worldVehicle!.position, point)).toBeLessThanOrEqual(12.01);
  expect(car.story.worldVehicle!.occupied).toBe(false);
  expect(car.story.worldVehicle!.position).not.toEqual(before.story.worldVehicle!.position);
  await page.screenshot({ path: "test-results/v4-whistle-car.png" });
  await page.getByRole("button", { name: "Fler verktyg" }).click();
  await page.getByRole("button", { name: "Vissla på raketen", exact: true }).click();
  await expect(page.getByText(/Raketen har landat!/)).toBeVisible({ timeout: 45000 });
  const rocket = await snapshot(page);
  expect(rocket.story.worldRocket).toBeTruthy();
  expect(distance(rocket.story.worldRocket!.position, point)).toBeGreaterThan(4.99);
  expect(distance(rocket.story.worldRocket!.position, point)).toBeLessThanOrEqual(12.01);
  expect(rocket.story.worldVehicle).toEqual(car.story.worldVehicle);
  expect(rocket.story.worldPosition).toEqual(car.story.worldPosition);
  expect(rocket.link).toEqual(initial.link);
  expect(rocket.story.detective).toEqual(initial.story.detective);
  await page.screenshot({ path: "test-results/v4-whistle-rocket.png" });
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect((await snapshot(page)).story.worldRocket).toEqual(rocket.story.worldRocket);
  expect((await snapshot(page)).story.worldVehicle).toEqual(car.story.worldVehicle);
  expect(errors).toEqual([]);
});
