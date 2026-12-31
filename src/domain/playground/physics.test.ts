import { describe, expect, it } from "vitest";
import { starterPlayground as def } from "../../content/playground/starterPlayground";
import {
  enterPlayground,
  exitPlayground,
  initialPlayground,
  MAX_RADIUS,
  MAX_SPEED,
  resetPlayground,
  START_RADIUS,
  stepPlayground,
  validatePlayground,
} from "./physics";
import type { PlaygroundState, Point2 } from "./types";
const start = () => enterPlayground(def, initialPlayground(def), def.entry);
function approach(
  state: PlaygroundState,
  target: Point2,
  until: (s: PlaygroundState) => boolean,
  limit = 700,
): PlaygroundState {
  for (let tick = 0; tick < limit && !until(state); tick++) {
    const dx = target[0] - state.ball.x,
      dz = target[1] - state.ball.z;
    state = stepPlayground(def, state, { x: dx * 1.6, z: dz * 1.6 });
  }
  return state;
}
describe("independent playful physics", () => {
  it("validates 25 unique authored toy-only definitions, enters solely near the gate, resets locally", () => {
    expect(validatePlayground(def)).toBe(true);
    expect(def.toys).toHaveLength(25);
    expect(new Set(def.toys.map((t) => t.shape)).size).toBe(25);
    const off = initialPlayground(def);
    expect(enterPlayground(def, off, [100, 100])).toBe(off);
    expect(stepPlayground(def, off, { x: 1, z: 1 })).toBe(off);
    const active = start();
    expect(active.active).toBe(true);
    expect(active.ball.radius).toBe(START_RADIUS);
    let moved = active;
    for (let i = 0; i < 80; i++) moved = stepPlayground(def, moved, { x: 0, z: -1 });
    expect(moved.ball.z).toBeLessThan(active.ball.z);
    expect(resetPlayground(def, moved)).toEqual(active);
    expect(exitPlayground(def, moved)).toEqual(off);
    expect(active.collected).toEqual([]);
    expect(validatePlayground({ ...def, toys: [def.toys[0], def.toys[0]] })).toBe(false);
  });
  it("collects every actual toy through realistic steering, each once, and grows only to a bounded radius", () => {
    let state = start();
    for (const toy of def.toys) {
      state = approach(state, toy.position, (s) => s.collected.includes(toy.id));
      expect(state.collected, `could not reach ${toy.id}`).toContain(toy.id);
    }
    expect(new Set(state.collected).size).toBe(25);
    expect(state.ball.radius).toBeGreaterThan(1.3);
    expect(state.ball.radius).toBeLessThanOrEqual(MAX_RADIUS);
    expect(state.collected.every((id) => id.startsWith("toy."))).toBe(true);
    const final = state.ball.radius;
    for (let i = 0; i < 500; i++) state = stepPlayground(def, state, { x: 0, z: 0 });
    expect(state.ball.radius).toBe(final);
    expect(state.collected).toHaveLength(25);
  });
  it("is deterministic across identical fixed ticks and resists nonfinite input, overspeed and unbounded travel", () => {
    let a = start(),
      b = start();
    for (let i = 0; i < 5000; i++) {
      const input = {
        x: i % 173 === 0 ? Infinity : Math.sin(i * 0.031) * 100,
        z: i % 187 === 0 ? NaN : Math.cos(i * 0.022) * 100,
      };
      a = stepPlayground(def, a, input);
      b = stepPlayground(def, b, input);
      expect(Object.values(a.ball).every(Number.isFinite)).toBe(true);
      expect(Math.abs(a.ball.x) + a.ball.radius).toBeLessThanOrEqual(def.arenaHalfSize + 1e-8);
      expect(Math.abs(a.ball.z) + a.ball.radius).toBeLessThanOrEqual(def.arenaHalfSize + 1e-8);
      expect(Math.hypot(a.ball.vx, a.ball.vz)).toBeLessThanOrEqual(MAX_SPEED + 1e-8);
      expect(a.ball.y).toBeGreaterThanOrEqual(a.ball.radius);
      expect(a.ball.y).toBeLessThanOrEqual(MAX_RADIUS + 1.6);
      expect(Math.abs(a.hay.angle)).toBeLessThanOrEqual(0.48);
      expect(Math.abs(a.buckets.angle)).toBeLessThanOrEqual(0.48);
    }
    expect(a).toEqual(b);
  });
  it("both stacks gently wobble and settle after real contacts", () => {
    let state = approach(start(), def.hay.position, (s) => s.hay.bumps > 0);
    expect(state.hay.bumps).toBeGreaterThan(0);
    state = approach(state, [0, 3], (s) => Math.hypot(s.ball.x, s.ball.z - 3) < 0.4);
    state = approach(state, def.buckets.position, (s) => s.buckets.bumps > 0);
    expect(state.buckets.bumps).toBeGreaterThan(0);
    state = approach(state, [0, 3], (s) => Math.hypot(s.ball.x, s.ball.z - 3) < 0.4);
    for (let i = 0; i < 300; i++) state = stepPlayground(def, state, { x: 0, z: 0 });
    expect(Math.abs(state.hay.angle)).toBeLessThan(0.005);
    expect(Math.abs(state.buckets.angle)).toBeLessThan(0.005);
  });
  it("trampoline bounces once until rearmed, nearby protected animal greets without absorption", () => {
    let state = approach(start(), def.trampoline.position, (s) => s.bounces > 0);
    expect(state.bounces).toBe(1);
    const radius = state.ball.radius;
    let peak = state.ball.y;
    for (let i = 0; i < 130; i++) {
      state = stepPlayground(def, state, { x: 0, z: 0 });
      peak = Math.max(peak, state.ball.y);
    }
    expect(peak - radius).toBeGreaterThan(0.9);
    expect(state.bounces).toBe(1);
    state = approach(state, [0, 5], (s) => Math.hypot(s.ball.x, s.ball.z - 5) < 0.4);
    state = approach(state, def.friendlyAnimal.position, (s) => s.animal.greetings > 0);
    expect(state.animal.greetings).toBe(1);
    for (let i = 0; i < 150; i++) {
      state = stepPlayground(def, state, { x: 1, z: 1 });
      expect(
        Math.hypot(
          state.ball.x - def.friendlyAnimal.position[0],
          state.ball.z - def.friendlyAnimal.position[1],
        ),
      ).toBeGreaterThanOrEqual(state.ball.radius + def.friendlyAnimal.radius - 1e-8);
    }
    expect(state.collected.every((id) => def.toys.some((t) => t.id === id))).toBe(true);
    expect(state.animal.greetings).toBe(1);
  });
});
