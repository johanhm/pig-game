import { describe, expect, it } from "vitest";
import { starterPlayground as def } from "../../../content/playground/starterPlayground";
import { initialPlayground } from "../../../domain/playground/physics";
import { createToyGeometry } from "./toyGeometry";
import { advancePlaygroundFrame } from "./playgroundFrame";
describe("playground render assets", () => {
  it("all 25 unique toy shapes have finite and normalized actual vertex geometry", () => {
    const fingerprints = new Set<string>();
    for (const toy of def.toys) {
      const g = createToyGeometry(toy),
        p = g.getAttribute("position");
      expect(p.count).toBeGreaterThan(10);
      expect(g.getAttribute("color").count).toBe(p.count);
      let sum = 0;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        expect(Math.hypot(x, y, z)).toBeLessThanOrEqual(1.00001);
        sum += Math.abs(x * 2 + y * 3 + z * 5);
      }
      fingerprints.add(`${p.count}:${sum.toFixed(5)}`);
      g.dispose();
    }
    expect(fingerprints.size).toBe(25);
  });
  it("fixed-step grouping gives the same state and caps paused frames", () => {
    const s = initialPlayground(def, true),
      input = { x: 1, z: 0 };
    let a = s;
    for (let i = 0; i < 4; i++) a = advancePlaygroundFrame(def, a, input, 1 / 60, 0).state;
    expect(advancePlaygroundFrame(def, s, input, 4 / 60, 0).state).toEqual(a);
    expect(advancePlaygroundFrame(def, s, input, 100, 0).steps).toBe(4);
  });
});
