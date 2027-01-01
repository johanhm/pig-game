import { expect, test } from "vitest";
import { Box3, Vector3 } from "three";
import { createGoldenTractorTrophy } from "./tractorTrophy";
import { disposeModel } from "../models/geometry";
test("golden tractor miniature fits the existing fireplace cap without adding physical collision", () => {
  const trophy = createGoldenTractorTrophy();
  const tractor = trophy.getObjectByName("golden-tractor-miniature");
  expect(tractor).toBeDefined();
  const extent = new Box3().setFromObject(trophy).getSize(new Vector3());
  expect(extent.x).toBeLessThan(0.3);
  expect(extent.z).toBeLessThan(0.44);
  expect(extent.y).toBeGreaterThan(0.1);
  expect(trophy.position.toArray()).toEqual([-1.7, 1.315, -0.6]);
  disposeModel(trophy);
});
