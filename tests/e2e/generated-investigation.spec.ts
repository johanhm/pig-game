import { farmhouseBlocksStep, farmhouseForTarget } from "../../src/domain/world/farmhouse";
import { orchardAppleId, orchardBlocksStep } from "../../src/domain/activities/orchard";
import { materializePlannedFacilities } from "../../src/application/plannedWorldFacilities";
import { activityStorageKey } from "../../src/platform/activityPersistence";
import { expectHudDisjoint, expectHudTargets } from "./fixtures/hudGeometry";
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { availableEnvironmentAssets } from "../../src/application/gameView";
import { availableFarmVehicleAssets } from "../../src/application/farmVehicleWorld";
import { createMiningObstacleView } from "../../src/application/miningObstacleView";
import { TerrainMaterial } from "../../src/domain/terrain";
import type { AssetManifest, OpenWorldRenderView } from "../../src/domain/world/types";
import type { TerrainReader } from "../../src/domain/world/terrainCollision";
import type { MiningObstacleVolume } from "../../src/domain/world/miningRuntimePort";
import {
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
  VOLVO_CLEARANCE_HEIGHT,
} from "../../src/domain/world/volvoSurface";
import { campaign } from "../../src/content/story/campaign";
import {
  getActiveStage,
  getAvailableInterviews,
  type EvidenceCard,
} from "../../src/domain/detective";
import {
  createNewComposedTerrain,
  sameTerrainIdentity,
  type BoundTerrain,
} from "../../src/domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../src/content/world/mountainSiteTemplates";
import { avatarStandStatus } from "../../src/domain/world/terrainCollision";
import { createPlannedGameRules } from "../../src/application/plannedProgression";
import {
  canReachPlannedInteraction,
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
} from "../../src/application/plannedOpenWorldView";
import { findNearestNodeId, findShortestPath } from "../../src/domain/navigation";
import type { Vector3Like, WorldInteractable } from "../../src/domain/model";
import type { ReadyProceduralGame } from "../../src/platform/proceduralGameCheckpoint";
const manifest = JSON.parse(
  readFileSync(new URL("../../public/assets/models/props/manifest.json", import.meta.url), "utf8"),
) as AssetManifest;
const assets = [...availableEnvironmentAssets, ...availableFarmVehicleAssets, ...manifest.entries];
const seed = 12345;
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const horizontal = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
async function snapshot(page: Page): Promise<ReadyProceduralGame> {
  return page.evaluate(() => {
    const id = localStorage.getItem("find-the-onki-v4-active-world");
    if (!id) throw Error("No active world");
    return JSON.parse(localStorage.getItem(`find-the-onki-v4-checkpoint:${id}`)!);
  });
}
async function progress(page: Page) {
  return (await snapshot(page)).story.detective!;
}
async function ready(page: Page) {
  await expect(page.locator("canvas")).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("[data-terrain-ready]")).toHaveAttribute("data-terrain-ready", "true", {
    timeout: 120_000,
  });
}
async function newGame(page: Page, requestedSeed = seed, characterName = "Johan") {
  await page.goto("./");
  await page.getByRole("button", { name: "Nytt äventyr" }).click();
  await page.getByRole("button", { name: new RegExp(characterName, "i") }).click();
  await page.getByRole("button", { name: "Nästa" }).click();
  await page.getByLabel("Världsfrö").fill(String(requestedSeed));
  await page.getByRole("button", { name: "Börja", exact: true }).click();
  await ready(page);
  const r = await snapshot(page);
  const bound = createNewComposedTerrain(r.seed, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(bound.authority.identity, r.link.identity)).toBe(true);
  expect(r.story.worldVehicle?.occupied).toBe(false);
  return bound;
}
function actualView(bound: BoundTerrain, record: ReadyProceduralGame, focus?: Vector3Like) {
  const state = createPlannedGameRules(bound.plan!).createInitialState(record.story);
  return selectPlannedOpenWorldView(
    state,
    bound,
    focus ?? state.worldPosition,
    state.worldRegionId,
    getActiveStage(campaign, state.detective)?.id,
  );
}
function itemFor(bound: BoundTerrain, record: ReadyProceduralGame, card: EvidenceCard) {
  if (card.discovery.kind === "reveal") throw Error(`Reveal ${card.id} should already be granted`);
  const view = actualView(bound, record).view;
  const discovery = card.discovery;
  const bindings = new Set(
    view.interactionBindings
      .filter((b) => b.legacySceneId === discovery.sceneId)
      .map((b) => b.interactableId),
  );
  const item = view.worldScene.interactables.find(
    (i) =>
      bindings.has(i.id) &&
      (discovery.kind === "inspect"
        ? i.clueId === discovery.targetId
        : i.npcId === discovery.npcId),
  );
  if (!item) throw Error(`No actual generated physical interaction for ${card.id}`);
  return { item, view };
}
/** Fresh generated campaign does not alter terrain or object ledgers. Reuse the
 * product's explicit static collider projection and measured parked Volvo volume.
 * Runtime moving animals are still handled by real gameplay, never fabricated. */
function obstacleReader(
  bound: BoundTerrain,
  record: ReadyProceduralGame,
  view: OpenWorldRenderView,
): TerrainReader {
  const oracle = createMiningObstacleView(view, assets, []);
  const car = record.story.worldVehicle,
    id = view.worldScene.vehicleActors?.[0]?.id;
  const volumes: MiningObstacleVolume[] = [];
  if (car && id) {
    const p = car.position,
      c = Math.abs(Math.cos(car.rotationY)),
      s = Math.abs(Math.sin(car.rotationY));
    const hx = VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s,
      hz = VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s;
    volumes.push({
      entityId: id,
      kind: "vehicle",
      min: [p.x - hx, p.y, p.z - hz],
      max: [p.x + hx, p.y + VOLVO_CLEARANCE_HEIGHT, p.z + hz],
    });
  }
  return (cell) => {
    const material = bound.authority.sampleBase(cell);
    return material === TerrainMaterial.Air && oracle.blockedCell(cell, "exit", volumes)
      ? TerrainMaterial.Stone
      : material;
  };
}
function safeStand(
  bound: BoundTerrain,
  record: ReadyProceduralGame,
  item: WorldInteractable,
  all: readonly WorldInteractable[],
): Vector3Like {
  const read = obstacleReader(bound, record, actualView(bound, record, item.position).view);
  const candidates: Vector3Like[] = [];
  const reachable: Vector3Like[] = [];
  for (
    let x = Math.floor(item.position.x - item.radius - 1);
    x <= Math.ceil(item.position.x + item.radius + 1);
    x++
  )
    for (
      let z = Math.floor(item.position.z - item.radius - 1);
      z <= Math.ceil(item.position.z + item.radius + 1);
      z++
    ) {
      const y = bound.authority.surfaceHeight(x, z) + 0.001,
        p = { x: x + 0.5, y, z: z + 0.5 };
      if (
        avatarStandStatus(read, [p.x, p.y, p.z]) !== "safe" ||
        !canReachPlannedInteraction(bound.authority.sampleBase, p, item)
      )
        continue;
      reachable.push(p);
      const nearest = [...all]
        .filter(
          (i) => Math.abs(i.position.y - p.y) < 1.4 && distance(i.position, p) <= i.radius + 0.7,
        )
        .sort((a, b) => distance(a.position, p) - distance(b.position, p))[0];
      if (nearest?.id === item.id) candidates.push(p);
    }
  candidates.sort((a, b) => distance(a, item.position) - distance(b, item.position));
  reachable.sort((a, b) => distance(a, item.position) - distance(b, item.position));
  if (!reachable.length) throw Error(`No physically safe reachable position for ${item.id}`);
  if (!candidates.length) console.log("Overlapping target; using real context cycle", item.id);
  return candidates[0] ?? reachable[0];
}
/** Key remains held until actual persisted movement reaches an axis goal.
 * Do not assume wall-clock duration equals simulation time under software GL. */
async function waitForRenderedFrame(page: Page) {
  // A wall-clock key tap can miss every render in slow software WebGL. Wait
  // for a real browser frame while the hardware-style key event remains held.
  // This does not mutate or advance the game clock artificially.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}
class WalkingBlocked extends Error {
  constructor(
    readonly position: Vector3Like,
    readonly axis: "x" | "z",
    readonly sign: number,
  ) {
    super(`No directed walking progress at ${JSON.stringify(position)} along ${axis}`);
  }
}
async function pointWalk(page: Page, target: Vector3Like, tolerance = 0.7) {
  const stalled = { x: 0, z: 0 };
  for (let attempt = 0; attempt < 35; attempt++) {
    const p = (await snapshot(page)).story.worldPosition!;
    if (horizontal(p, target) <= tolerance) return;
    const dx = target.x - p.x,
      dz = target.z - p.z;
    // The path planner emits cardinal turns. Use a single held key instead of
    // diagonal pulses that can cut the certified narrow corridor. A minor
    // off-axis residual is corrected first if it exceeds the 0.22m clearance
    // between a centred 0.28m-radius avatar and a cell edge.
    let axis: "x" | "z" =
      Math.min(Math.abs(dx), Math.abs(dz)) > 0.22 && Math.max(Math.abs(dx), Math.abs(dz)) > 0.65
        ? Math.abs(dx) < Math.abs(dz)
          ? "x"
          : "z"
        : Math.abs(dx) >= Math.abs(dz)
          ? "x"
          : "z";
    // A blocked short lateral correction must not keep selecting the same
    // cell edge forever. Try the other part of the actual cardinal route;
    // if both directions stall, allow the existing safe obstacle reroute.
    if (stalled[axis] >= 2) {
      const other = axis === "x" ? "z" : "x";
      if (stalled[other] >= 2 || Math.abs(target[other] - p[other]) <= 0.08)
        throw new WalkingBlocked(p, axis, Math.sign(target[axis] - p[axis]));
      axis = other;
    }
    const residual = target[axis] - p[axis],
      sign = Math.sign(residual);
    const key = axis === "x" ? (sign > 0 ? "d" : "a") : sign > 0 ? "s" : "w";
    // Short corrections release before the next coarse persistence tick. Longer
    // runs hold until the persisted pose proves actual directed motion and
    // reaches the goal; a stale, already-small orthogonal residual can never
    // satisfy the stopping condition.
    const short = Math.abs(residual) < 1;
    await page.keyboard.down(key);
    try {
      if (short) {
        await page.waitForTimeout(Math.max(35, Math.min(150, Math.abs(residual) * 145)));
        // Slow SwiftShader runner frames may be hundreds of milliseconds
        // apart. Never release a precision correction before a render tick.
        await waitForRenderedFrame(page);
      } else {
        const started = Date.now();
        let lastAdvance = started,
          best = p[axis];
        while (true) {
          const q = (await snapshot(page)).story.worldPosition!;
          if (
            sign * (q[axis] - p[axis]) > 0.08 &&
            (horizontal(q, target) <= tolerance || sign * (target[axis] - q[axis]) < 0.45)
          )
            break;
          if (sign * (q[axis] - best) > 0.08) {
            best = q[axis];
            lastAdvance = Date.now();
          }
          // Ambient cars now stop for an oncoming pedestrian and physically
          // occupy the lane. Do not spend two minutes pushing into one. Take
          // a real alternate walking route once progress has actually stalled.
          if (Date.now() - lastAdvance > 10_000) throw new WalkingBlocked(q, axis, sign);
          if (Date.now() - started > 120_000)
            throw Error(
              `Actual held ${axis} movement exceeded budget to ${JSON.stringify(target)}`,
            );
          await page.waitForTimeout(300);
        }
      }
    } finally {
      await page.keyboard.up(key);
    }
    // A real short key press can be sampled later than keyup; let the saved
    // position settle before issuing another command, rather than burn through
    // all attempts in a single persistence interval.
    await page.waitForTimeout(300);
    await waitForRenderedFrame(page);
    const settled = (await snapshot(page)).story.worldPosition!;
    if (sign * (settled[axis] - p[axis]) > 0.08) {
      stalled.x = 0;
      stalled.z = 0;
    } else stalled[axis]++;
  }
  throw Error(
    `Actual walking iteration budget exhausted aiming ${JSON.stringify(target)} from ${JSON.stringify((await snapshot(page)).story.worldPosition)}`,
  );
}
/** Bounded cardinal grid search between authored route nodes. The same actual
 * terrain and collider oracle certifies every standing cell. Compress straight
 * runs so normal held controls can traverse them without artificial time scaling. */
function detour(
  bound: BoundTerrain,
  record: ReadyProceduralGame,
  target: Vector3Like,
  exact: boolean,
  avoid: readonly WalkingBlocked[] = [],
): Vector3Like[] {
  const origin = record.story.worldPosition!;
  const read = obstacleReader(bound, record, actualView(bound, record, origin).view);
  const facilities = materializePlannedFacilities(bound.plan!);
  const house = farmhouseForTarget(
    facilities.activities.targets.find((t) => t.id === "squeaky-drawer"),
  );
  const orchard = facilities.activities.targets.find((t) => t.id === orchardAppleId);
  const outside = { ...origin, x: origin.x + 1000, z: origin.z + 1000 };
  const walkingStand = (p: Vector3Like) =>
    avatarStandStatus(read, [p.x, p.y, p.z]) === "safe" &&
    !farmhouseBlocksStep(house, outside, p) &&
    !orchardBlocksStep(orchard, outside, p);
  const minX = Math.floor(Math.min(origin.x, target.x)) - 12,
    maxX = Math.ceil(Math.max(origin.x, target.x)) + 12;
  const minZ = Math.floor(Math.min(origin.z, target.z)) - 12,
    maxZ = Math.ceil(Math.max(origin.z, target.z)) + 12;
  const find = (x: number, z: number): Vector3Like | null => {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return null;
    const p = { x: x + 0.5, y: bound.authority.surfaceHeight(x, z) + 0.001, z: z + 0.5 };
    if (
      avoid.some(({ position, axis, sign }) => {
        const cross = axis === "x" ? "z" : "x";
        const forward = sign * (Math.floor(p[axis]) - Math.floor(position[axis]));
        // Allow the occupied start cell and lateral/backward escape; steer to a
        // parallel shoulder around a conservative short car-length corridor.
        return forward >= 1 && forward <= 5 && Math.abs(p[cross] - position[cross]) < 1.65;
      })
    )
      return null;
    return walkingStand(p) ? p : null;
  };
  const key = (p: Vector3Like) => `${p.x},${p.z}`;
  const start = find(Math.floor(origin.x), Math.floor(origin.z));
  if (!start) throw Error(`Actual walking pose has no safe cell center ${JSON.stringify(origin)}`);
  const targets: Vector3Like[] = [];
  for (let dx = -2; dx <= 2; dx++)
    for (let dz = -2; dz <= 2; dz++) {
      const p = find(Math.floor(target.x) + dx, Math.floor(target.z) + dz);
      if (p && horizontal(p, target) <= (exact ? 0.75 : 2.6)) targets.push(p);
    }
  targets.sort((a, b) => horizontal(a, target) - horizontal(b, target));
  if (!targets.length) throw Error(`No safe stand beside route node ${JSON.stringify(target)}`);
  const targetSet = new Set(targets.map(key));
  const open = [{ p: start, g: 0, f: horizontal(start, target) }],
    best = new Map([[key(start), 0]]),
    previous = new Map<string, Vector3Like>();
  let last: Vector3Like | null = null;
  while (open.length && best.size < 10000) {
    open.sort((a, b) => a.f - b.f);
    const { p, g } = open.shift()!;
    if (g !== best.get(key(p))) continue;
    if (targetSet.has(key(p))) {
      last = p;
      break;
    }
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = find(Math.floor(p.x) + dx, Math.floor(p.z) + dz);
      if (!next || Math.abs(next.y - p.y) > 1.01) continue;
      const middle = { x: (p.x + next.x) / 2, y: Math.min(p.y, next.y), z: (p.z + next.z) / 2 };
      if (
        farmhouseBlocksStep(house, p, middle) ||
        farmhouseBlocksStep(house, middle, next) ||
        orchardBlocksStep(orchard, p, middle) ||
        orchardBlocksStep(orchard, middle, next)
      )
        continue;
      // Prefer corridors with room for real keyboard steering and persisted-pose
      // sampling lag. A safe voxel centre alone is not enough: at the edge of
      // a parked vehicle's collision cells, a 0.225 m lateral offset can stop
      // the 0.28 m-radius avatar. Keep narrow paths eligible, but prefer a
      // wider adjacent lane whenever available.
      const clearance = [p, next].every((point) =>
        [-0.55, 0.55].every((offset) =>
          walkingStand({ x: point.x + dz * offset, y: point.y, z: point.z + dx * offset }),
        ),
      );
      const k = key(next),
        cost = g + 1 + Math.abs(next.y - p.y) * 0.2 + (clearance ? 0 : 6);
      if (cost >= (best.get(k) ?? Infinity)) continue;
      best.set(k, cost);
      previous.set(k, p);
      open.push({ p: next, g: cost, f: cost + horizontal(next, target) });
    }
  }
  if (!last)
    throw Error(
      `No physically validated local route from ${JSON.stringify(origin)} to ${JSON.stringify(target)}`,
    );
  const path = [last];
  while (key(path[0]) !== key(start)) path.unshift(previous.get(key(path[0]))!);
  const waypoints = path.filter(
    (p, i) =>
      i === path.length - 1 ||
      i === 0 ||
      !(
        (p.x === path[i - 1].x && p.x === path[i + 1].x) ||
        (p.z === path[i - 1].z && p.z === path[i + 1].z)
      ),
  );
  return waypoints;
}
async function obstacleWalk(page: Page, bound: BoundTerrain, target: Vector3Like, exact = false) {
  const avoid: WalkingBlocked[] = [];
  for (let retries = 0; retries <= 5; retries++) {
    const record = await snapshot(page);
    const waypoints = detour(bound, record, target, exact, avoid);
    console.log("Physically validated local route", waypoints.length, waypoints);
    try {
      for (const waypoint of waypoints)
        if (horizontal((await snapshot(page)).story.worldPosition!, waypoint) > 0.55)
          await pointWalk(page, waypoint, 0.55);
      return;
    } catch (error) {
      if (!(error instanceof WalkingBlocked) || retries === 5) throw error;
      // Route each genuine obstruction as a new short local detour, using the
      // same actual terrain oracle as the original authored route. No pose
      // fixture, teleport or traffic settings change is used in this journey.
      console.log("Real walking obstacle; finding shoulder", error.position, error.axis);
      avoid.push(error);
    }
  }
}
async function graphWalk(
  page: Page,
  bound: BoundTerrain,
  item: WorldInteractable,
  view: ReturnType<typeof actualView>["view"],
  stand: Vector3Like,
) {
  const origin = (await snapshot(page)).story.worldPosition!,
    nodes = view.worldScene.navigationNodes,
    nearest = findNearestNodeId(nodes, origin),
    path = findShortestPath(nodes, nearest, item.navigationNodeId);
  expect(path.nodeIds[0]).toBe("hub.east-walkway");
  expect(path.nodeIds).toContain("hub.walkway");
  expect(path.nodeIds).toContain("ow-start");
  expect(path.distance).toBeGreaterThan(200);
  console.log("Actual navigation", item.id, path.nodeIds.length, path.distance);
  for (const id of path.nodeIds) {
    const node = nodes.find((n) => n.id === id)!;
    if (horizontal((await snapshot(page)).story.worldPosition!, node.position) > 1.0)
      await obstacleWalk(page, bound, node.position);
    console.log("Reached real route node", id, (await snapshot(page)).story.worldPosition);
  }
  await obstacleWalk(page, bound, stand, true);
}
async function poseOnly(page: Page, stand: Vector3Like) {
  const before = await snapshot(page);
  await page.evaluate(
    ({ worldId, position, expected }) => {
      const key = `find-the-onki-v4-checkpoint:${worldId}`,
        actual = JSON.parse(localStorage.getItem(key)!);
      if (
        actual.worldId !== worldId ||
        JSON.stringify(actual.story.detective) !== JSON.stringify(expected)
      )
        throw Error("Progress changed before pose-only setup");
      localStorage.setItem(
        key,
        JSON.stringify({ ...actual, story: { ...actual.story, worldPosition: position } }),
      );
    },
    { worldId: before.worldId, position: stand, expected: before.story.detective },
  );
  await page.reload();
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  const after = await snapshot(page);
  expect(after.worldId).toBe(before.worldId);
  expect(after.link).toEqual(before.link);
  expect(after.story.detective).toEqual(before.story.detective);
  expect(distance(after.story.worldPosition!, stand)).toBeLessThan(1.0);
}
async function act(page: Page, item: WorldInteractable, card: EvidenceCard) {
  if (item.requiresMagnifier && !(await snapshot(page)).story.magnifierEnabled)
    await page.keyboard.press("f");
  const selected = page.getByRole("button", { name: item.prompt, exact: true });
  const next = page.getByRole("button", { name: "Nästa mål (Q)", exact: true });
  await expect
    .poll(async () => (await selected.isVisible()) || (await next.isVisible()), { timeout: 30000 })
    .toBe(true);
  let cycled = false;
  if (!(await selected.isVisible())) {
    const context = page.locator(".pig-context button").first();
    const advance = async (keyboard: boolean) => {
      const previous = await context.innerText();
      if (keyboard) await page.keyboard.press("q");
      else await next.click();
      // Cycle command is consumed by a real frame. Wait for the displayed
      // target change before issuing another command, even on software GL.
      await expect.poll(() => context.innerText(), { timeout: 30000 }).not.toBe(previous);
    };
    await advance(true);
    // Exercise both public routes, even if the first Q selected this target.
    await advance(false);
    for (let i = 0; i < 24 && !(await selected.isVisible()); i++) await advance(false);
    cycled = true;
  }
  await expect(selected).toBeVisible({ timeout: 30000 });
  if (cycled) await selected.click();
  else await page.keyboard.press("e");
  if (card.discovery.kind === "interview") {
    const d = card.discovery;
    const available = getAvailableInterviews(
      campaign,
      await progress(page),
      d.sceneId,
      d.npcId,
    ).find((q) => q.evidenceIds.includes(card.id));
    if (!available) throw Error(`Interview not publicly available for ${card.id}`);
    await page.locator(`[data-interview-id="${available.id}"]`).click({ timeout: 30000 });
    await expect
      .poll(async () => (await progress(page)).evidenceIds, { timeout: 30000 })
      .toContain(card.id);
    await page.getByRole("button", { name: "Stäng", exact: true }).click();
  } else
    await expect
      .poll(async () => (await progress(page)).evidenceIds, { timeout: 30000 })
      .toContain(card.id);
}
async function gather(page: Page, bound: BoundTerrain, id: string) {
  if ((await progress(page)).evidenceIds.includes(id)) return;
  const card = campaign.evidence.find((c) => c.id === id);
  if (!card) throw Error(`Unknown evidence ${id}`);
  for (const pre of card.requires ?? []) await gather(page, bound, pre);
  if (card.discovery.kind === "interview") {
    const d = card.discovery;
    const interview = campaign.interviews.find(
      (q) => q.sceneId === d.sceneId && q.npcId === d.npcId && q.evidenceIds.includes(id),
    );
    for (const pre of interview?.requires ?? []) await gather(page, bound, pre);
  }
  const record = await snapshot(page),
    { item, view } = itemFor(bound, record, card),
    stand = safeStand(bound, record, item, view.worldScene.interactables);
  if (horizontal(record.story.worldPosition!, stand) > 0.5) {
    console.log(
      "Pose-only checkpoint setup (actual validated terrain; no progress mutation)",
      id,
      stand,
    );
    await poseOnly(page, stand);
  }
  await act(page, item, card);
}
test("V4 short keyboard correction follows a rendered frame at the recorded narrow road turn", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const bound = await newGame(page, 20894);
  // This is the exact *accepted* pose from the failed CI trace. Validate it
  // with the same real collision oracle and use the explicit pose-only test
  // fixture; the separate full journey must still traverse every route node.
  const recorded = { x: -76.388, y: 12, z: -161.819 };
  const initial = await snapshot(page);
  const read = obstacleReader(bound, initial, actualView(bound, initial, recorded).view);
  expect(avatarStandStatus(read, [recorded.x, recorded.y, recorded.z])).toBe("safe");
  await poseOnly(page, recorded);
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const target = { x: -77.5, y: 12.001, z: -161.5 };
    await pointWalk(page, target, 0.55);
    expect(horizontal((await snapshot(page)).story.worldPosition!, target)).toBeLessThanOrEqual(
      0.55,
    );
    expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  } finally {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await cdp.detach();
  }
});

test("V4 real generated hub to Solgläntan via normal keyboard path, physical track requires magnifier", async ({
  page,
}, info) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const bound = await newGame(page, 20894);
  const before = await snapshot(page);
  // A freshly selected character now starts at the real home farm. Do not
  // use the old hub pose-only fixture or a shortened route for this test.
  expect(
    distance(before.story.worldPosition!, resolvePlannedInitialPose(bound.plan!).position),
  ).toBeLessThan(0.2);
  const card = campaign.evidence.find((c) => c.id === "sol-hoofprints")!;
  const { item, view } = itemFor(bound, before, card),
    stand = safeStand(bound, before, item, view.worldScene.interactables);
  await graphWalk(page, bound, item, view, stand);
  expect(
    horizontal((await snapshot(page)).story.worldPosition!, before.story.worldPosition!),
  ).toBeGreaterThan(10);
  expect(item.requiresMagnifier).toBe(true);
  expect((await snapshot(page)).story.magnifierEnabled).toBe(false);
  await page.keyboard.press("e");
  await page.waitForTimeout(600);
  expect((await progress(page)).evidenceIds).not.toContain(card.id);
  await act(page, item, card);
  await expectHudDisjoint(page, ".detective-conversation-preview", ".pig-context");
  await expectHudTargets(page, ".pig-context button, .detective-conversation-preview button");
  await page.screenshot({ path: info.outputPath("actual-generated-track.png") });
  expect(errors).toEqual([]);
});

test("V4 all six stages using actual generated safe pose-only setup and normal clue/interview/deduction inputs", async ({
  page,
}, info) => {
  test.setTimeout(1_200_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const bound = await newGame(page),
    identity = (await snapshot(page)).worldId;
  for (const stage of campaign.stages) {
    expect(getActiveStage(campaign, await progress(page))?.id).toBe(stage.id);
    const answers = stage.questions.map((q) => ({
      q,
      proof: stage.id === "solglantan" ? (q.proofSets[2] ?? q.proofSets[0]) : q.proofSets[0],
    }));
    for (const { proof } of answers) for (const id of proof) await gather(page, bound, id);
    const found = await progress(page);
    for (const { proof } of answers)
      for (const id of proof) expect(found.evidenceIds, `${stage.id}: ${id}`).toContain(id);
    await page.getByRole("button", { name: /Anteckningsbok(en)?/, exact: true }).click();
    await page.getByRole("button", { name: "Hypotes", exact: true }).click();
    if (stage.id === "solglantan") {
      await page.locator(`[data-option-id="${stage.questions[0].answerId}"]`).check();
      await page.getByRole("button", { name: "Pröva hela hypotesen" }).click();
      await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Fler belägg behövs");
      expect((await progress(page)).evidenceIds).toEqual(found.evidenceIds);
    }
    for (const { q, proof } of answers) {
      await page.locator(`[data-question-id="${q.id}"]`).click();
      await page.locator(`[data-option-id="${q.answerId}"]`).check();
      for (const id of proof) await page.locator(`[data-evidence-id="${id}"]`).check();
    }
    await page.getByRole("button", { name: "Pröva hela hypotesen" }).click();
    await expect
      .poll(async () => (await progress(page)).completedStageIds, { timeout: 30000 })
      .toContain(stage.id);
    await page.screenshot({ path: info.outputPath(`${stage.id}-reveal.png`) });
    await page.getByRole("button", { name: /Fortsätt utforska/i }).click();
    expect((await snapshot(page)).worldId).toBe(identity);
    console.log("Verified normal deduction", stage.id);
  }
  expect((await progress(page)).completedStageIds).toHaveLength(6);
  expect(errors).toEqual([]);
});

test("nonresident Hamna starts at Äppelgläntan, cannot use farm chores, and collects real detective evidence", async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const bound = await newGame(page, 12345, "Hamna");
  const initial = await snapshot(page);
  expect(initial.story.selectedCharacterId).toBe("hamna");
  expect(
    distance(initial.story.worldPosition!, resolvePlannedInitialPose(bound.plan!).position),
  ).toBeLessThan(0.2);
  await expect(page.getByRole("button", { name: "Gårdsdagbok" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sidouppdrag" })).toHaveCount(0);
  const house = materializePlannedFacilities(bound.plan!).activities.targets.find(
    (t) => t.id === "squeaky-drawer",
  )!;
  expect(
    avatarStandStatus(bound.authority.sampleBase, [
      house.approach.x,
      house.approach.y + 0.001,
      house.approach.z,
    ]),
  ).toBe("safe");
  await poseOnly(page, house.approach);
  await expect(page.locator(".world-activity-marker")).toHaveCount(0);
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: "Tillbaka till gården" })).toHaveCount(0);
  expect(
    await page.evaluate((key) => localStorage.getItem(key!), activityStorageKey(initial.worldId)),
  ).toBeNull();
  const card = campaign.evidence.find((c) => c.id === "sol-hoofprints")!;
  const { item, view } = itemFor(bound, await snapshot(page), card);
  const stand = safeStand(bound, await snapshot(page), item, view.worldScene.interactables);
  await poseOnly(page, stand);
  await act(page, item, card);
  expect((await snapshot(page)).story.selectedCharacterId).toBe("hamna");
  expect((await progress(page)).evidenceIds).toContain(card.id);
  await page.goto("./", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /^Fortsätt/ }).click();
  await ready(page);
  expect((await snapshot(page)).story.selectedCharacterId).toBe("hamna");
  expect((await progress(page)).evidenceIds).toContain(card.id);
  expect(errors).toEqual([]);
});

test("resident Jennie starts at Äppelgläntan and opens an actual local household chore", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const bound = await newGame(page, 12345, "Jennie");
  const initial = await snapshot(page);
  expect(initial.story.selectedCharacterId).toBe("jennie");
  expect(
    distance(initial.story.worldPosition!, resolvePlannedInitialPose(bound.plan!).position),
  ).toBeLessThan(0.2);
  const moreActivities = page.getByRole("button", { name: "Fler aktiviteter" });
  await expect(page.getByRole("button", { name: "Gårdsdagbok" })).toHaveCount(0);
  await moreActivities.click();
  await expect(page.getByRole("button", { name: "Gårdsdagbok" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sidouppdrag" })).toBeVisible();
  await moreActivities.click();
  const house = materializePlannedFacilities(bound.plan!).activities.targets.find(
    (t) => t.id === "squeaky-drawer",
  )!;
  await poseOnly(page, house.approach);
  await page.keyboard.press("e");
  await expect(page.getByRole("button", { name: "Tillbaka till gården" })).toBeVisible({
    timeout: 30000,
  });
  expect((await snapshot(page)).story.detective).toEqual(initial.story.detective);
  await page.getByRole("button", { name: "Tillbaka till gården" }).click();
  expect((await snapshot(page)).story.selectedCharacterId).toBe("jennie");
});
