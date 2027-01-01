import { expect, test } from "vitest";
import { STAR_COUNT, starField } from "./WorldAtmosphere";
import { sampleWorldAtmosphere } from "./worldAtmosphere";

test("the single star point cloud includes visible lower sky, restrained brightness, and deterministic positions", () => {
  const { positions, colors } = starField();
  expect(STAR_COUNT).toBe(360);
  expect(positions.length).toBe(STAR_COUNT * 3);
  expect(colors.length).toBe(positions.length);
  let lower = 0;
  for (let i = 0; i < positions.length; i += 3) {
    if (positions[i + 1] < 130 * 0.38) lower++;
    expect(Math.hypot(positions[i], positions[i + 1], positions[i + 2])).toBeCloseTo(130, 3);
  }
  expect(lower).toBeGreaterThan(100);
  expect([...colors].every((c) => c > 0.2 && c <= 1)).toBe(true);
  expect(starField().positions).toEqual(positions);
  const moon = sampleWorldAtmosphere(290).moonDirection;
  expect(moon[1]).toBeGreaterThan(0.1);
  expect(moon[1]).toBeLessThanOrEqual(0.42);
  expect(Math.hypot(...moon)).toBeCloseTo(1);
});
