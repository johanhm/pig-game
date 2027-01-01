import type { Vector3Like, WorldBounds } from "../model";
import {
  boundsOverlap,
  finitePosition,
  segmentIntersectsBounds,
  WORLD_CHUNK_SIZE,
} from "./spatial";

export const animalSpecies = [
  "cow",
  "horse",
  "sheep",
  "goat",
  "dog",
  "cat",
  "duck",
  "goose",
  "hare",
  "deer",
  "fox",
  "moose",
  "squirrel",
  "magpie",
  "wild-boar",
  "hen",
  "rooster",
  "highland-cow",
  "pig",
  "rabbit",
] as const;
export type AnimalSpecies = (typeof animalSpecies)[number];
export type AnimalHabitatKind = "pasture" | "farmyard" | "meadow" | "woodland" | "wetland";
export type AnimalLod = "high" | "medium" | "low";
export type AnimalBehavior = "idle" | "wander" | "yield";
export const ANIMAL_STEP_SECONDS = 0.25;
export const MAX_ACTIVE_ANIMALS = 32;
export const MAX_HIGH_LOD_ANIMALS = 8;
export const MAX_MEDIUM_LOD_ANIMALS = 12;
const activeRadius = 90;
const retainRadius = 98;
const maxPlanHabitats = 64;
const maxAnimalsPerHabitat = 24;
const separation = 0.08;

export interface AnimalSpeciesSpec {
  /** Conservative XZ disc encompassing the rig's measured visual envelope. */
  readonly radius: number;
  readonly walkSpeed: number;
  readonly yieldSpeed: number;
  readonly alertDistance: number;
  readonly wanderRadius: number;
}
export const animalSpeciesSpecs: Readonly<Record<AnimalSpecies, AnimalSpeciesSpec>> = {
  cow: { radius: 1.8, walkSpeed: 0.65, yieldSpeed: 1.25, alertDistance: 1.6, wanderRadius: 4.5 },
  horse: { radius: 2, walkSpeed: 0.85, yieldSpeed: 1.6, alertDistance: 2, wanderRadius: 5.5 },
  sheep: { radius: 1, walkSpeed: 0.7, yieldSpeed: 1.3, alertDistance: 2.2, wanderRadius: 4 },
  goat: { radius: 1, walkSpeed: 0.85, yieldSpeed: 1.4, alertDistance: 2.2, wanderRadius: 4.5 },
  dog: { radius: 0.94, walkSpeed: 1.1, yieldSpeed: 1.8, alertDistance: 1.1, wanderRadius: 5.5 },
  cat: { radius: 0.76, walkSpeed: 0.75, yieldSpeed: 1.6, alertDistance: 1.4, wanderRadius: 4 },
  duck: { radius: 0.65, walkSpeed: 0.48, yieldSpeed: 1, alertDistance: 1.8, wanderRadius: 3 },
  goose: { radius: 1, walkSpeed: 0.58, yieldSpeed: 1.1, alertDistance: 2, wanderRadius: 3.5 },
  hare: { radius: 0.57, walkSpeed: 0.9, yieldSpeed: 2.2, alertDistance: 4.5, wanderRadius: 4.5 },
  deer: { radius: 1.12, walkSpeed: 1.05, yieldSpeed: 2.3, alertDistance: 5.5, wanderRadius: 6 },
  fox: { radius: 1.16, walkSpeed: 1.05, yieldSpeed: 2.0, alertDistance: 4.8, wanderRadius: 6 },
  moose: { radius: 2, walkSpeed: 0.85, yieldSpeed: 1.55, alertDistance: 5.5, wanderRadius: 6 },
  squirrel: { radius: 0.65, walkSpeed: 0.85, yieldSpeed: 1.9, alertDistance: 3.6, wanderRadius: 4 },
  magpie: { radius: 0.5, walkSpeed: 0.5, yieldSpeed: 1.4, alertDistance: 3.2, wanderRadius: 4 },
  "highland-cow": {
    radius: 1.75,
    walkSpeed: 0.59,
    yieldSpeed: 1.1,
    alertDistance: 1.6,
    wanderRadius: 4.5,
  },
  rabbit: { radius: 0.56, walkSpeed: 0.63, yieldSpeed: 1.4, alertDistance: 1.8, wanderRadius: 3 },
  pig: { radius: 1.1, walkSpeed: 0.72, yieldSpeed: 1.3, alertDistance: 1.8, wanderRadius: 4 },
  rooster: {
    radius: 0.91,
    walkSpeed: 0.62,
    yieldSpeed: 1.2,
    alertDistance: 1.7,
    wanderRadius: 2.8,
  },
  hen: { radius: 0.72, walkSpeed: 0.56, yieldSpeed: 1.15, alertDistance: 1.8, wanderRadius: 3 },
  "wild-boar": {
    radius: 1.25,
    walkSpeed: 0.95,
    yieldSpeed: 1.9,
    alertDistance: 5.0,
    wanderRadius: 5.5,
  },
};

export interface AnimalHabitat {
  readonly id: string;
  readonly kind: AnimalHabitatKind;
  readonly bounds: WorldBounds;
  /** A flat walkable patch; future terrain owner supplies verified suitable ground. */
  readonly groundY: number;
  readonly groups: readonly { readonly species: AnimalSpecies; readonly count: number }[];
}
export interface WildlifeCellPatch {
  readonly cellX: number;
  readonly cellZ: number;
  readonly patchId: string;
  readonly biome: "meadow" | "woodland" | "wetland";
  readonly bounds: WorldBounds;
  readonly groundY: number;
}
export interface AnimalAvoidance {
  readonly position: Vector3Like;
  readonly radius: number;
}
export interface AnimalHome {
  readonly id: string;
  readonly species: AnimalSpecies;
  readonly habitatId: string;
  readonly bounds: WorldBounds;
  readonly position: Vector3Like;
  readonly obstacles: readonly WorldBounds[];
}
export interface AnimalPopulationPlan {
  readonly seed: string;
  readonly homes: readonly AnimalHome[];
}
export interface AnimalAgent {
  readonly id: string;
  readonly home: AnimalHome;
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly mode: AnimalBehavior;
  readonly target?: Vector3Like;
  readonly decisionAt: number;
  readonly nextCallAt: number;
  readonly lastSoundAt: number;
}
export interface AnimalPopulationState {
  readonly seed: string;
  readonly tick: number;
  readonly animals: readonly AnimalAgent[];
}
export interface AnimalSoundEvent {
  readonly animalId: string;
  readonly species: AnimalSpecies;
  readonly position: Vector3Like;
  readonly kind: "call" | "startled";
}
export interface AnimalRenderView {
  readonly id: string;
  readonly species: AnimalSpecies;
  readonly assetId: `actor.${AnimalSpecies}`;
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly lod: AnimalLod;
  readonly walking: boolean;
  readonly phase: number;
  readonly mode: AnimalBehavior;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
function hash(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  // Final avalanche avoids adjacent decimal ordinal patterns.
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
function sample(key: string): number {
  return hash(key) / 4294967296;
}
function distance(a: Vector3Like, b: Vector3Like): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}
function validBounds(bounds: WorldBounds): boolean {
  return (
    [bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite) &&
    bounds.minX < bounds.maxX &&
    bounds.minZ < bounds.maxZ
  );
}
function validId(id: string): boolean {
  return /^[a-z0-9][a-z0-9.-]{0,100}$/.test(id);
}
function validSeed(seed: string): boolean {
  return seed.length > 0 && seed.length <= 128;
}

const wildlifeCandidates: Readonly<
  Record<
    WildlifeCellPatch["biome"],
    readonly {
      species: AnimalSpecies;
      probability: number;
      maximum: number;
    }[]
  >
> = {
  meadow: [
    { species: "hare", probability: 0.86, maximum: 2 },
    { species: "deer", probability: 0.34, maximum: 2 },
    { species: "magpie", probability: 0.75, maximum: 2 },
  ],
  woodland: [
    { species: "deer", probability: 0.68, maximum: 2 },
    { species: "fox", probability: 0.22, maximum: 1 },
    { species: "moose", probability: 0.18, maximum: 1 },
    { species: "squirrel", probability: 0.82, maximum: 2 },
    { species: "wild-boar", probability: 0.28, maximum: 2 },
    { species: "magpie", probability: 0.55, maximum: 2 },
  ],
  wetland: [
    { species: "duck", probability: 0.88, maximum: 3 },
    { species: "goose", probability: 0.58, maximum: 2 },
    { species: "hare", probability: 0.23, maximum: 1 },
    { species: "magpie", probability: 0.34, maximum: 1 },
  ],
};

/** Deterministic ecology for a verified terrain patch. The terrain owner supplies
 * its real biome, walkable bounds and ground height; this does not invent terrain. */
export function makeSeededWildlifeHabitat(
  seed: string,
  patch: WildlifeCellPatch,
): AnimalHabitat | undefined {
  const { cellX, cellZ, bounds, biome, patchId, groundY } = patch;
  const cellMinX = cellX * WORLD_CHUNK_SIZE,
    cellMinZ = cellZ * WORLD_CHUNK_SIZE;
  if (
    !validSeed(seed) ||
    !Number.isSafeInteger(cellX) ||
    !Number.isSafeInteger(cellZ) ||
    !Number.isSafeInteger(cellMinX) ||
    !Number.isSafeInteger(cellMinZ) ||
    !validId(patchId) ||
    !validBounds(bounds) ||
    !Number.isFinite(groundY) ||
    bounds.minX < cellMinX ||
    bounds.maxX > cellMinX + WORLD_CHUNK_SIZE ||
    bounds.minZ < cellMinZ ||
    bounds.maxZ > cellMinZ + WORLD_CHUNK_SIZE
  )
    throw new Error("Invalid wildlife habitat cell");
  const id = `wild.${cellX}.${cellZ}.${patchId}`;
  const groups = wildlifeCandidates[biome].flatMap(({ species, probability, maximum }) => {
    const key = `${seed}:${id}:${species}`;
    return sample(key + ":present") < probability
      ? [{ species, count: 1 + Math.floor(sample(key + ":count") * maximum) }]
      : [];
  });
  return groups.length ? { id, kind: biome, bounds: { ...bounds }, groundY, groups } : undefined;
}

function insideInset(p: Vector3Like, b: WorldBounds, r: number): boolean {
  return p.x >= b.minX + r && p.x <= b.maxX - r && p.z >= b.minZ + r && p.z <= b.maxZ - r;
}
function staticClear(p: Vector3Like, home: AnimalHome): boolean {
  const r = animalSpeciesSpecs[home.species].radius;
  return (
    insideInset(p, home.bounds, r) &&
    !home.obstacles.some((b) => segmentIntersectsBounds(p, p, b, r))
  );
}
function discsOverlap(a: AnimalAvoidance, b: AnimalAvoidance): boolean {
  return distance(a.position, b.position) < a.radius + b.radius + separation;
}
function homeAvoidance(home: AnimalHome): AnimalAvoidance {
  return { position: home.position, radius: animalSpeciesSpecs[home.species].radius };
}
function agentAvoidance(agent: AnimalAgent): AnimalAvoidance {
  return { position: agent.position, radius: animalSpeciesSpecs[agent.home.species].radius };
}

/** Bounded deterministic home compilation. Sort inputs canonically so cell load
 * order never changes actor IDs or positions. A blocked slot is absent, not
 * teleported onto roads. Non-overlapping home habitats keep ownership exclusive. */
export function buildAnimalPopulationPlan(
  seed: string,
  habitats: readonly AnimalHabitat[],
  obstacles: readonly WorldBounds[],
): AnimalPopulationPlan {
  if (
    !validSeed(seed) ||
    habitats.length > maxPlanHabitats ||
    obstacles.some((b) => !validBounds(b))
  )
    throw new Error("Invalid or unbounded animal plan");
  const sorted = [...habitats].sort((a, b) => compareIds(a.id, b.id));
  const homes: AnimalHome[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < sorted.length; i++) {
    const h = sorted[i];
    if (
      !validId(h.id) ||
      !["pasture", "farmyard", "meadow", "woodland", "wetland"].includes(h.kind) ||
      seen.has(h.id) ||
      !validBounds(h.bounds) ||
      !Number.isFinite(h.groundY) ||
      h.groups.length > animalSpecies.length ||
      h.groups.reduce((total, g) => total + g.count, 0) > maxAnimalsPerHabitat ||
      new Set(h.groups.map((g) => g.species)).size !== h.groups.length ||
      h.groups.some(
        (g) =>
          !animalSpecies.includes(g.species) ||
          !Number.isInteger(g.count) ||
          g.count < 1 ||
          g.count > 8,
      )
    )
      throw new Error(`Invalid animal habitat: ${h.id}`);
    if (
      sorted
        .slice(0, i)
        .some(
          (other) =>
            h.bounds.minX < other.bounds.maxX &&
            h.bounds.maxX > other.bounds.minX &&
            h.bounds.minZ < other.bounds.maxZ &&
            h.bounds.maxZ > other.bounds.minZ,
        )
    )
      throw new Error(`Overlapping animal habitats: ${h.id}`);
    seen.add(h.id);
    const localObstacles = [
      ...new Map(
        obstacles
          .filter((b) => boundsOverlap(b, h.bounds))
          .map((b) => [[b.minX, b.maxX, b.minZ, b.maxZ].join(":"), { ...b }]),
      ).values(),
    ].sort((a, b) => a.minX - b.minX || a.maxX - b.maxX || a.minZ - b.minZ || a.maxZ - b.maxZ);
    // Larger animals reserve their clearance first; stable lexical tie-break.
    const groups = [...h.groups].sort(
      (a, b) =>
        animalSpeciesSpecs[b.species].radius - animalSpeciesSpecs[a.species].radius ||
        compareIds(a.species, b.species),
    );
    const local: AnimalHome[] = [];
    for (const { species, count } of groups) {
      const r = animalSpeciesSpecs[species].radius;
      if (h.bounds.maxX - h.bounds.minX < 2 * r || h.bounds.maxZ - h.bounds.minZ < 2 * r) continue;
      for (let index = 0; index < count; index++) {
        const id = `ambient.${hash(seed).toString(36)}.${h.id}.${species}.${index}`;
        for (let attempt = 0; attempt < 64; attempt++) {
          const key = `${seed}:${id}:${attempt}`;
          const p = {
            x: h.bounds.minX + r + sample(key + ":x") * (h.bounds.maxX - h.bounds.minX - 2 * r),
            y: h.groundY,
            z: h.bounds.minZ + r + sample(key + ":z") * (h.bounds.maxZ - h.bounds.minZ - 2 * r),
          };
          const home: AnimalHome = {
            id,
            species,
            habitatId: h.id,
            bounds: { ...h.bounds },
            position: p,
            obstacles: localObstacles,
          };
          if (
            !staticClear(p, home) ||
            local.some((other) => discsOverlap(homeAvoidance(home), homeAvoidance(other)))
          )
            continue;
          local.push(home);
          break;
        }
      }
    }
    homes.push(...local);
  }
  return { seed, homes: homes.sort((a, b) => compareIds(a.id, b.id)) };
}

function validateFocusAndAvoidance(focus: Vector3Like, avoidance: readonly AnimalAvoidance[]) {
  if (
    !finitePosition(focus) ||
    avoidance.some((a) => !finitePosition(a.position) || !Number.isFinite(a.radius) || a.radius < 0)
  )
    throw new Error("Invalid animal simulation focus or moving obstacle");
}
function idleDelay(id: string, tick: number): number {
  return 7 + Math.floor(sample(`${id}:idle:${tick}`) * 17);
}
function callDelay(id: string, tick: number): number {
  return 80 + Math.floor(sample(`${id}:call:${tick}`) * 140);
}

function refreshPopulation(
  state: AnimalPopulationState,
  plan: AnimalPopulationPlan,
  focus: Vector3Like,
  avoidance: readonly AnimalAvoidance[],
): AnimalPopulationState {
  const previous = new Map(state.animals.map((a) => [a.id, a]));
  const active = plan.homes
    .filter(
      (h) => distance(h.position, focus) <= (previous.has(h.id) ? retainRadius : activeRadius),
    )
    .sort(
      (a, b) =>
        distance(a.position, focus) -
          (previous.has(a.id) ? 4 : 0) -
          (distance(b.position, focus) - (previous.has(b.id) ? 4 : 0)) || compareIds(a.id, b.id),
    )
    .slice(0, MAX_ACTIVE_ANIMALS);
  const retained: AnimalAgent[] = [];
  for (const home of active) {
    const old = previous.get(home.id);
    if (old && staticClear(old.position, home)) retained.push({ ...old, home });
  }
  const retainedIds = new Set(retained.map((a) => a.id));
  for (const home of active) {
    if (retainedIds.has(home.id)) continue;
    const candidate = homeAvoidance(home);
    if (
      avoidance.some((a) => discsOverlap(candidate, a)) ||
      retained.some((a) => discsOverlap(candidate, agentAvoidance(a)))
    )
      continue;
    retained.push({
      id: home.id,
      home,
      position: { ...home.position },
      yaw: sample(home.id + ":yaw") * Math.PI * 2,
      mode: "idle",
      decisionAt: state.tick + idleDelay(home.id, state.tick),
      nextCallAt: state.tick + callDelay(home.id, state.tick),
      lastSoundAt: -10000,
    });
  }
  return { ...state, animals: retained.sort((a, b) => compareIds(a.id, b.id)) };
}

export function createAnimalPopulation(
  plan: AnimalPopulationPlan,
  focus: Vector3Like,
  avoidance: readonly AnimalAvoidance[] = [],
): AnimalPopulationState {
  validateFocusAndAvoidance(focus, avoidance);
  return refreshPopulation({ seed: plan.seed, tick: 0, animals: [] }, plan, focus, avoidance);
}

function distanceToSegment(p: Vector3Like, a: Vector3Like, b: Vector3Like): number {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const t =
    dx === 0 && dz === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}
function movingDiscClear(
  start: Vector3Like,
  end: Vector3Like,
  r: number,
  other: AnimalAvoidance,
): boolean {
  const gap = r + other.radius + separation;
  const before = distance(start, other.position);
  if (before >= gap - 1e-8) return distanceToSegment(other.position, start, end) >= gap - 1e-8;
  // A fast player or newly arrived obstacle can begin overlapping. Permit
  // strictly outward movement, never force a teleport or cross through it.
  const forward =
    (start.x - other.position.x) * (end.x - start.x) +
    (start.z - other.position.z) * (end.z - start.z);
  return distance(end, other.position) > before + 1e-8 && forward >= -1e-8;
}
function validStep(
  agent: AnimalAgent,
  end: Vector3Like,
  others: readonly AnimalAvoidance[],
): boolean {
  const { home, position } = agent;
  const r = animalSpeciesSpecs[home.species].radius;
  return (
    insideInset(end, home.bounds, r) &&
    !home.obstacles.some((b) => segmentIntersectsBounds(position, end, b, r)) &&
    others.every((other) => movingDiscClear(position, end, r, other))
  );
}
function moved(agent: AnimalAgent, end: Vector3Like, mode: AnimalBehavior): AnimalAgent {
  return {
    ...agent,
    position: end,
    mode,
    yaw: Math.atan2(end.x - agent.position.x, end.z - agent.position.z),
  };
}
function awayTarget(
  agent: AnimalAgent,
  near: AnimalAvoidance,
  tick: number,
  others: readonly AnimalAvoidance[],
): Vector3Like | undefined {
  const spec = animalSpeciesSpecs[agent.home.species];
  const dx = agent.position.x - near.position.x,
    dz = agent.position.z - near.position.z;
  const angle =
    Math.abs(dx) + Math.abs(dz) < 1e-8
      ? sample(agent.id + ":escape:" + tick) * Math.PI * 2
      : Math.atan2(dx, dz);
  for (const offset of [0, Math.PI / 4, -Math.PI / 4, Math.PI / 2, -Math.PI / 2]) {
    const end = {
      x: agent.position.x + Math.sin(angle + offset) * spec.yieldSpeed * ANIMAL_STEP_SECONDS,
      y: agent.position.y,
      z: agent.position.z + Math.cos(angle + offset) * spec.yieldSpeed * ANIMAL_STEP_SECONDS,
    };
    if (validStep(agent, end, others)) return end;
  }
  return undefined;
}
function chooseTarget(
  agent: AnimalAgent,
  tick: number,
  others: readonly AnimalAvoidance[],
): Vector3Like | undefined {
  const spec = animalSpeciesSpecs[agent.home.species];
  const { home } = agent;
  for (let i = 0; i < 10; i++) {
    const key = `${agent.id}:wander:${tick}:${i}`;
    const angle = sample(key + ":a") * Math.PI * 2;
    const length = 0.8 + sample(key + ":r") * (spec.wanderRadius - 0.8);
    const target = {
      x: home.position.x + Math.sin(angle) * length,
      y: home.position.y,
      z: home.position.z + Math.cos(angle) * length,
    };
    if (distance(agent.position, target) > 0.35 && validStep(agent, target, others)) return target;
  }
  return undefined;
}
function advanceAnimal(
  agent: AnimalAgent,
  tick: number,
  moving: readonly AnimalAvoidance[],
  neighbors: readonly AnimalAvoidance[],
): AnimalAgent {
  const spec = animalSpeciesSpecs[agent.home.species];
  const blockers = [...moving, ...neighbors];
  const near = moving
    .map((a) => ({ a, clearance: distance(a.position, agent.position) - a.radius - spec.radius }))
    .filter((x) => x.clearance < spec.alertDistance)
    .sort((a, b) => a.clearance - b.clearance)[0]?.a;
  if (near) {
    const end = awayTarget(agent, near, tick, blockers);
    return end
      ? {
          ...moved(agent, end, "yield"),
          target: undefined,
          decisionAt: tick + idleDelay(agent.id, tick),
        }
      : { ...agent, mode: "idle", target: undefined, decisionAt: tick + 4 };
  }
  if (agent.mode === "yield")
    return {
      ...agent,
      mode: "idle",
      target: undefined,
      decisionAt: tick + idleDelay(agent.id, tick),
    };
  let next = agent;
  if (next.mode === "idle" && tick >= next.decisionAt) {
    const target = chooseTarget(next, tick, blockers);
    next = target
      ? { ...next, mode: "wander", target, decisionAt: tick + 120 }
      : { ...next, decisionAt: tick + idleDelay(next.id, tick) };
  }
  if (next.mode !== "wander" || !next.target) return next;
  const remaining = distance(next.position, next.target);
  if (remaining < 0.025 || tick >= next.decisionAt || !validStep(next, next.target, []))
    return {
      ...next,
      mode: "idle",
      target: undefined,
      decisionAt: tick + idleDelay(next.id, tick),
    };
  const factor = Math.min(1, (spec.walkSpeed * ANIMAL_STEP_SECONDS) / remaining);
  const end = {
    x: next.position.x + (next.target.x - next.position.x) * factor,
    y: next.position.y,
    z: next.position.z + (next.target.z - next.position.z) * factor,
  };
  if (!validStep(next, end, blockers))
    return {
      ...next,
      mode: "idle",
      target: undefined,
      decisionAt: tick + idleDelay(next.id, tick),
    };
  return moved(next, end, "wander");
}

/** One fixed simulation step. All actors are passive. A vehicle/player can cause
 * an animal to move away, but no attack, damage or navigation obstruction is added. */
export function stepAnimalPopulation(
  state: AnimalPopulationState,
  plan: AnimalPopulationPlan,
  focus: Vector3Like,
  moving: readonly AnimalAvoidance[] = [],
): { state: AnimalPopulationState; soundEvents: readonly AnimalSoundEvent[] } {
  validateFocusAndAvoidance(focus, moving);
  if (
    state.seed !== plan.seed ||
    !Number.isSafeInteger(state.tick) ||
    state.tick < 0 ||
    state.tick >= Number.MAX_SAFE_INTEGER
  )
    throw new Error("Invalid animal state or changed world seed");
  const refreshed = refreshPopulation(state, plan, focus, moving);
  const tick = state.tick + 1;
  const occupancy = new Map(refreshed.animals.map((a) => [a.id, agentAvoidance(a)]));
  const soundEvents: AnimalSoundEvent[] = [];
  const animals = refreshed.animals.map((agent) => {
    const others = [...occupancy.entries()].filter(([id]) => id !== agent.id).map(([, a]) => a);
    let next = advanceAnimal(agent, tick, moving, others);
    occupancy.set(next.id, agentAvoidance(next));
    const startled = next.mode === "yield" && agent.mode !== "yield";
    const scheduled = tick >= next.nextCallAt;
    if (scheduled) next = { ...next, nextCallAt: tick + callDelay(next.id, tick) };
    if (
      (startled || scheduled) &&
      tick - next.lastSoundAt >= 32 &&
      distance(next.position, focus) <= 18
    ) {
      soundEvents.push({
        animalId: next.id,
        species: next.home.species,
        position: { ...next.position },
        kind: startled ? "startled" : "call",
      });
      next = { ...next, lastSoundAt: tick };
    }
    return next;
  });
  return {
    state: { seed: state.seed, tick, animals },
    soundEvents: soundEvents
      .sort(
        (a, b) =>
          distance(a.position, focus) - distance(b.position, focus) ||
          compareIds(a.animalId, b.animalId),
      )
      .slice(0, 2),
  };
}

/** Stable renderer read model. Far actors remain simulation-only or low LOD.
 * Geometry allocation is capped: 8 high, 12 medium, at most 32 visible actors. */
export function selectAnimalRenderViews(
  state: AnimalPopulationState,
  focus: Vector3Like,
  previous?: ReadonlyMap<string, AnimalLod>,
): readonly AnimalRenderView[] {
  const sorted = state.animals
    .filter((a) => distance(a.position, focus) <= activeRadius)
    .sort(
      (a, b) => distance(a.position, focus) - distance(b.position, focus) || compareIds(a.id, b.id),
    );
  let highs = 0,
    mediums = 0;
  return sorted.map((a) => {
    const d = distance(a.position, focus);
    const old = previous?.get(a.id);
    const highDistance = old === "high" ? 20 : old ? 16 : 18;
    const mediumDistance = old === "medium" || old === "high" ? 44 : old === "low" ? 40 : 42;
    const lod: AnimalLod =
      d <= highDistance && highs < MAX_HIGH_LOD_ANIMALS
        ? (highs++, "high")
        : d <= mediumDistance && mediums < MAX_MEDIUM_LOD_ANIMALS
          ? (mediums++, "medium")
          : "low";
    return {
      id: a.id,
      species: a.home.species,
      assetId: `actor.${a.home.species}`,
      position: { ...a.position },
      yaw: a.yaw,
      lod,
      walking: a.mode !== "idle",
      phase: sample(a.id + ":phase") * Math.PI * 2,
      mode: a.mode,
    };
  });
}
