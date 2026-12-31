import * as T from "three";
import { expect, it } from "vitest";
import { rocketAsset } from "../../../content/world/rocketAsset";
import { validateAssets } from "../../../domain/world/assets";
import { createRocketModel } from "./rocketModel";
import { disposeModel, getModelMaterials, requireJoint } from "../models/geometry";
it("has a finite compact original model and independent dust animation", () => {
  const model = createRocketModel();
  const bounds = new T.Box3().setFromObject(requireJoint(model, "shell"));
  let draws = 0,
    triangles = 0;
  model.traverse((o) => {
    if (o instanceof T.Mesh) {
      draws++;
      triangles += (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3;
    }
  });
  expect(bounds.min.y).toBeGreaterThanOrEqual(-0.001);
  expect(bounds.max.y).toBeLessThan(6);
  expect(validateAssets([rocketAsset])).toEqual([]);
  expect(draws).toBeLessThanOrEqual(rocketAsset.lods[0].maxDrawCalls);
  expect(triangles).toBeLessThanOrEqual(rocketAsset.lods[0].triangleBudget);
  bounds.min
    .toArray()
    .forEach((value, i) => expect(value).toBeGreaterThanOrEqual(rocketAsset.localBounds.min[i]));
  bounds.max
    .toArray()
    .forEach((value, i) => expect(value).toBeLessThanOrEqual(rocketAsset.localBounds.max[i]));
  expect(requireJoint(model, "stardust").visible).toBe(false);
  const a = createRocketModel();
  expect(getModelMaterials(model)[0]).not.toBe(getModelMaterials(a)[0]);
  disposeModel(model);
  disposeModel(a);
});
