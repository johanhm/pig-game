// @vitest-environment node
import { DECORATIVE_WATER_Y, FARM_GROUND_Y, WORLD_GROUND_Y } from "./surfaceLevels";

it("keeps decorative water separated from both terrain planes and below pier/path surfaces", () => {
  expect(DECORATIVE_WATER_Y).toBeGreaterThan(WORLD_GROUND_Y + 0.01);
  expect(DECORATIVE_WATER_Y).toBeGreaterThan(FARM_GROUND_Y + 0.01);
  expect(DECORATIVE_WATER_Y).toBeLessThan(0.08);
});
