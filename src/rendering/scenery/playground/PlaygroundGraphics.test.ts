import { describe, expect, it, vi } from "vitest";
import { Mesh } from "three";
import { starterPlayground as def } from "../../../content/playground/starterPlayground";
import {
  initialPlayground,
  resetPlayground,
  stepPlayground,
} from "../../../domain/playground/physics";
import { PlaygroundGraphics } from "./PlaygroundGraphics";
describe("playground visual ownership", () => {
  it("one unique mesh per toy, reparented to ball without duplication; reset restores all, dispose frees each geometry once", () => {
    const graphics = new PlaygroundGraphics(def);
    let state = initialPlayground(def, true);
    graphics.update(state);
    const all = def.toys.map((toy) => graphics.group.getObjectByName(toy.id));
    expect(all.every((m) => m instanceof Mesh)).toBe(true);
    expect(new Set(all).size).toBe(25);
    for (let i = 0; i < 70; i++) state = stepPlayground(def, state, { x: 0, z: -1 });
    expect(state.collected.length).toBeGreaterThan(0);
    graphics.update(state);
    expect(graphics.stats.attached).toBe(state.collected.length);
    expect(def.toys.map((toy) => graphics.group.getObjectByName(toy.id))).toEqual(all);
    for (const id of state.collected) {
      const toy = def.toys.find((t) => t.id === id)!;
      const mesh = graphics.group.getObjectByName(id)!;
      expect(mesh.position.length() + toy.size).toBeLessThanOrEqual(state.ball.radius + 1e-8);
    }
    graphics.update(resetPlayground(def, state));
    expect(graphics.stats.attached).toBe(0);
    expect(def.toys.map((toy) => graphics.group.getObjectByName(toy.id))).toEqual(all);
    const sources: Mesh[] = [];
    graphics.group.traverse((obj) => {
      if (obj instanceof Mesh) sources.push(obj);
    });
    const disposal = sources.map((mesh) => vi.spyOn(mesh.geometry, "dispose"));
    graphics.dispose();
    graphics.dispose();
    expect(disposal.every((spy) => spy.mock.calls.length === 1)).toBe(true);
    expect(graphics.group.children).toHaveLength(0);
  });
});
