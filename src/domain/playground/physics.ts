import type {
  CollectibleToy,
  PlayBall,
  PlaygroundDefinition,
  PlaygroundInput,
  PlaygroundState,
  Point2,
  WobbleProp,
  WobbleState,
} from "./types";
export const PLAYGROUND_DT = 1 / 60;
export const START_RADIUS = 0.6;
export const MAX_RADIUS = 1.65;
export const MAX_SPEED = 5.8;
export const MAX_TOYS = 25;
const WOBBLE_MAX = 0.48;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const finitePoint = (p: Point2) => p.every(Number.isFinite);
const distance = (a: Point2, b: Point2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function wrapAngle(angle: number) {
  return ((((angle + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
}
export function validatePlayground(def: PlaygroundDefinition): boolean {
  if (
    def.id !== "giant-collection-ball" ||
    !Number.isFinite(def.arenaHalfSize) ||
    def.arenaHalfSize < 6 ||
    def.arenaHalfSize > 20 ||
    def.toys.length < 1 ||
    def.toys.length > MAX_TOYS
  )
    return false;
  const inside = (p: Point2, margin = 0) =>
    finitePoint(p) && p.every((n) => Math.abs(n) + margin <= def.arenaHalfSize);
  if (!inside(def.entry) || !inside(def.start, START_RADIUS)) return false;
  for (const prop of [def.trampoline, def.hay, def.buckets, def.friendlyAnimal])
    if (
      !Number.isFinite(prop.radius) ||
      prop.radius <= 0 ||
      prop.radius > 2.5 ||
      !inside(prop.position, 0)
    )
      return false;
  const ids = new Set<string>();
  return def.toys.every((toy) => {
    if (
      !/^toy\.[a-z0-9][a-z0-9-]*$/.test(toy.id) ||
      ids.has(toy.id) ||
      !inside(toy.position, toy.size) ||
      !Number.isFinite(toy.size) ||
      toy.size < 0.1 ||
      toy.size > 0.8 ||
      !toy.label.trim() ||
      !/^#[0-9a-f]{6}$/i.test(toy.color)
    )
      return false;
    ids.add(toy.id);
    return true;
  });
}
function zeroWobble(): WobbleState {
  return { angle: 0, velocity: 0, contact: false, bumps: 0 };
}
export function initialPlayground(def: PlaygroundDefinition, active = false): PlaygroundState {
  if (!validatePlayground(def)) throw new Error("Invalid bounded playground definition");
  return {
    active,
    ball: {
      x: def.start[0],
      y: START_RADIUS,
      z: def.start[1],
      vx: 0,
      vy: 0,
      vz: 0,
      radius: START_RADIUS,
      rollX: 0,
      rollZ: 0,
    },
    collected: [],
    hay: zeroWobble(),
    buckets: zeroWobble(),
    bounceArmed: true,
    bounces: 0,
    animal: { near: false, wave: 0, greetings: 0 },
    tick: 0,
  };
}
/** Caller supplies the player position in the playground's local frame. No teleport or world update. */
export function enterPlayground(
  def: PlaygroundDefinition,
  state: PlaygroundState,
  player: Point2,
): PlaygroundState {
  if (state.active || !finitePoint(player) || distance(player, def.entry) > 2.0) return state;
  return initialPlayground(def, true);
}
export function exitPlayground(def: PlaygroundDefinition, state: PlaygroundState): PlaygroundState {
  return state.active ? initialPlayground(def, false) : state;
}
export function resetPlayground(
  def: PlaygroundDefinition,
  state: PlaygroundState,
): PlaygroundState {
  return state.active ? initialPlayground(def, true) : state;
}
function bump(
  ball: PlayBall,
  prop: WobbleProp,
): { ball: PlayBall; hit: boolean; strength: number } {
  const dx = ball.x - prop.position[0],
    dz = ball.z - prop.position[1],
    dist = Math.hypot(dx, dz),
    limit = ball.radius + prop.radius;
  if (dist >= limit || ball.y - ball.radius > 1.3) return { ball, hit: false, strength: 0 };
  const nx = dist > 1e-6 ? dx / dist : 1,
    nz = dist > 1e-6 ? dz / dist : 0,
    dot = ball.vx * nx + ball.vz * nz;
  const impulse = Math.min(4, Math.max(0, -dot));
  return {
    ball: {
      ...ball,
      x: prop.position[0] + nx * limit,
      z: prop.position[1] + nz * limit,
      vx: ball.vx - nx * Math.min(0, dot) * 1.25,
      vz: ball.vz - nz * Math.min(0, dot) * 1.25,
    },
    hit: true,
    strength: impulse,
  };
}
function wobble(state: WobbleState, hit: boolean, strength: number): WobbleState {
  const impact = hit && !state.contact && strength > 0.12;
  const velocity = clamp(
    state.velocity +
      (-18 * state.angle - 5 * state.velocity) * PLAYGROUND_DT +
      (impact ? Math.min(2.4, strength * 0.62) : 0),
    -3,
    3,
  );
  const angle = clamp(state.angle + velocity * PLAYGROUND_DT, -WOBBLE_MAX, WOBBLE_MAX);
  return {
    angle: Math.abs(angle) < 1e-5 ? 0 : angle,
    velocity: Math.abs(velocity) < 1e-5 ? 0 : velocity,
    contact: hit,
    bumps: state.bumps + (impact ? 1 : 0),
  };
}
function usableToy(toy: CollectibleToy, ball: PlayBall): boolean {
  return (
    toy.size <= ball.radius * 0.9 &&
    Math.hypot(ball.x - toy.position[0], ball.y - toy.size, ball.z - toy.position[1]) <=
      ball.radius + toy.size * 0.82
  );
}
function bound(ball: PlayBall, half: number): PlayBall {
  const limit = half - ball.radius;
  return {
    ...ball,
    x: clamp(ball.x, -limit, limit),
    z: clamp(ball.z, -limit, limit),
    vx: Math.abs(ball.x) > limit ? -ball.vx * 0.22 : ball.vx,
    vz: Math.abs(ball.z) > limit ? -ball.vz * 0.22 : ball.vz,
  };
}
/** One fixed 60 Hz simulation tick. No RNG, timers, storage, mutable global actors or world access. */
export function stepPlayground(
  def: PlaygroundDefinition,
  state: PlaygroundState,
  input: PlaygroundInput,
): PlaygroundState {
  if (!state.active) return state;
  const old = state.ball;
  const ix = Number.isFinite(input.x) ? clamp(input.x, -1, 1) : 0,
    iz = Number.isFinite(input.z) ? clamp(input.z, -1, 1) : 0,
    unit = Math.max(1, Math.hypot(ix, iz));
  let vx = (old.vx + ((19 * ix) / unit) * PLAYGROUND_DT) * (1 - 2.9 * PLAYGROUND_DT),
    vz = (old.vz + ((19 * iz) / unit) * PLAYGROUND_DT) * (1 - 2.9 * PLAYGROUND_DT);
  const speed = Math.hypot(vx, vz);
  if (speed > MAX_SPEED) {
    vx *= MAX_SPEED / speed;
    vz *= MAX_SPEED / speed;
  }
  let vy = old.vy - 9.81 * PLAYGROUND_DT,
    y = old.y + vy * PLAYGROUND_DT;
  if (y <= old.radius) {
    y = old.radius;
    vy = 0;
  }
  let ball: PlayBall = bound(
    { ...old, x: old.x + vx * PLAYGROUND_DT, z: old.z + vz * PLAYGROUND_DT, y, vx, vz, vy },
    def.arenaHalfSize,
  );
  const hay = bump(ball, def.hay);
  ball = hay.ball;
  const buckets = bump(ball, def.buckets);
  ball = buckets.ball;
  // A friendly animal remains behind its static protected zone even if the ball bounces nearby.
  const protectedAnimal = { ...def.friendlyAnimal, radius: def.friendlyAnimal.radius + 0.02 };
  const animal = bump({ ...ball, y: ball.radius }, protectedAnimal);
  ball = { ...animal.ball, y: ball.y, vy: ball.vy };
  ball = bound(ball, def.arenaHalfSize);
  const onPad = distance([ball.x, ball.z], def.trampoline.position) < def.trampoline.radius;
  let bounceArmed = state.bounceArmed || !onPad,
    bounces = state.bounces;
  if (onPad && bounceArmed && ball.y === ball.radius && Math.hypot(ball.vx, ball.vz) > 0.25) {
    ball = { ...ball, vy: 5.2 };
    bounceArmed = false;
    bounces++;
  }
  const collected = [...state.collected];
  let volume = ball.radius ** 3;
  // Only the authored, typed toy list participates. World actors, vehicles, clues and scenery never enter this loop.
  for (const toy of def.toys)
    if (!collected.includes(toy.id) && usableToy(toy, ball)) {
      collected.push(toy.id);
      volume += toy.size ** 3 * 3 + 0.025;
    }
  const radius =
    collected.length === state.collected.length
      ? old.radius
      : Math.min(MAX_RADIUS, Math.cbrt(volume));
  ball = {
    ...ball,
    radius,
    y: ball.y + (radius - old.radius),
    rollX: wrapAngle(old.rollX + (ball.z - old.z) / radius),
    rollZ: wrapAngle(old.rollZ - (ball.x - old.x) / radius),
  };
  // Growing on the same tick must preserve all arena/protected-zone bounds.
  const protect = bump({ ...ball, y: radius }, protectedAnimal);
  ball = { ...protect.ball, y: ball.y, vy: ball.vy };
  ball = bound(ball, def.arenaHalfSize);
  const near =
    distance([ball.x, ball.z], def.friendlyAnimal.position) <
    radius + def.friendlyAnimal.radius + 1.15;
  const greet = near && !state.animal.near;
  return {
    active: true,
    ball,
    collected,
    hay: wobble(state.hay, hay.hit, hay.strength),
    buckets: wobble(state.buckets, buckets.hit, buckets.strength),
    bounceArmed,
    bounces,
    animal: {
      near,
      wave: greet ? 1 : Math.max(0, state.animal.wave - PLAYGROUND_DT * 0.65),
      greetings: state.animal.greetings + (greet ? 1 : 0),
    },
    tick: (state.tick + 1) % 3600000,
  };
}
