import * as T from "three";
import { expect, it } from "vitest";
import {
  DRILL_MODEL_CENTER,
  DRILL_MODEL_SCALE,
  DRILL_SUPPORT_HEIGHT,
} from "../../../domain/mining";
import { minerAsset } from "../../../content/world/minerAsset";
import { validateAssets } from "../../../domain/world/assets";
import { createMinerModel, MINER_ROLLERS, type MinerLod } from "./minerModel";
import { disposeModel, getModelMaterials, requireJoint } from "../models/geometry";
function measure(lod: MinerLod) {
  const model = createMinerModel(lod);
  const bounds = new T.Box3().setFromObject(model);
  let triangles = 0,
    drawCalls = 0;
  model.traverse((o) => {
    if (o instanceof T.Mesh) {
      drawCalls++;
      triangles += (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3;
    }
  });
  return { model, bounds, triangles, drawCalls };
}
it("has independently animated toy rollers and drill across bounded LODs", () => {
  const results = (["high", "medium", "low"] as const).map(measure);
  expect(validateAssets([minerAsset])).toEqual([]);
  results.forEach(({ model, bounds, triangles, drawCalls }, index) => {
    expect(bounds.min.y).toBeGreaterThanOrEqual(-0.001);
    const trackGap =
      DRILL_SUPPORT_HEIGHT + (bounds.min.y - DRILL_MODEL_CENTER[1]) * DRILL_MODEL_SCALE;
    expect(trackGap).toBeGreaterThanOrEqual(0);
    expect(trackGap).toBeLessThan(0.05);
    expect(bounds.max.y).toBeLessThan(4.5);
    expect(triangles).toBeLessThan(45000);
    expect(drawCalls).toBeLessThan(35);
    ["body", "drill", "track-left", "track-right", ...MINER_ROLLERS].forEach((name) =>
      expect(requireJoint(model, name)).toBeInstanceOf(T.Group),
    );
    expect(triangles).toBeLessThanOrEqual(minerAsset.lods[index].triangleBudget);
    expect(drawCalls).toBeLessThanOrEqual(minerAsset.lods[index].maxDrawCalls);
    bounds.min
      .toArray()
      .forEach((value, i) => expect(value).toBeGreaterThanOrEqual(minerAsset.localBounds.min[i]));
    bounds.max
      .toArray()
      .forEach((value, i) => expect(value).toBeLessThanOrEqual(minerAsset.localBounds.max[i]));
  });
  expect(results[0].triangles).toBeGreaterThan(results[1].triangles);
  expect(results[1].triangles).toBeGreaterThan(results[2].triangles);
  expect(getModelMaterials(results[0].model)[0]).not.toBe(getModelMaterials(results[1].model)[0]);
  const model = results[0].model;
  const mats = getModelMaterials(model);
  let disposedMaterials = 0,
    disposedNose = 0;
  mats.forEach((mat) => mat.addEventListener("dispose", () => disposedMaterials++));
  const nose = model.getObjectByName("rounded candy cone");
  expect(nose).toBeInstanceOf(T.Mesh);
  if (nose instanceof T.Mesh) nose.geometry.addEventListener("dispose", () => disposedNose++);
  results.forEach(({ model }) => disposeModel(model));
  expect(disposedMaterials).toBe(mats.length);
  expect(disposedNose).toBe(1);
});
