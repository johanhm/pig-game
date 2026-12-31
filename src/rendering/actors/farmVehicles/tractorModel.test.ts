import * as T from "three";
import { expect, it } from "vitest";
import {
  createFarmTractorModel,
  createFarmTrailerModel,
  createHayBaleModel,
  TRACTOR_STEER_JOINTS,
  TRACTOR_WHEEL_JOINTS,
  TRAILER_WHEEL_JOINTS,
  type FarmVehicleLod,
} from "./tractorModel";
import { requireJoint, disposeModel, getModelMaterials } from "../models/geometry";
import { farmVehicleAssets } from "../../../content/world/farmVehicleAssets";
import { validateAssets } from "../../../domain/world/assets";
import { TRACTOR_HITCH, TRAILER_HITCH } from "../../../domain/farmActivity/tow";
const variants = ["high", "medium", "low"] as const;
function measure(factory: (lod: FarmVehicleLod) => T.Group, lod: FarmVehicleLod) {
  const model = factory(lod),
    bounds = new T.Box3().setFromObject(model);
  let triangles = 0,
    drawCalls = 0;
  model.traverse((o) => {
    if (o instanceof T.Mesh) {
      triangles += (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3;
      drawCalls++;
    }
  });
  return { model, bounds, triangles, drawCalls };
}
it("original tractor/trailer/hay rigs, measured LODs, hitch sockets and independent ownership", () => {
  expect(validateAssets(farmVehicleAssets)).toEqual([]);
  for (const [name, factory] of [
    ["tractor", createFarmTractorModel],
    ["trailer", createFarmTrailerModel],
    ["hay", createHayBaleModel],
  ] as const) {
    const results = variants.map((lod) => measure(factory, lod));
    results.forEach(({ model, bounds, triangles, drawCalls }, i) => {
      expect(bounds.min.y).toBeGreaterThanOrEqual(-0.001);
      expect(triangles).toBeLessThan(40000);
      expect(drawCalls).toBeLessThan(40);
      if (name === "tractor") {
        [...TRACTOR_STEER_JOINTS, ...TRACTOR_WHEEL_JOINTS, "driver-seat"].forEach((id) =>
          expect(requireJoint(model, id)).toBeInstanceOf(T.Group),
        );
        expect(requireJoint(model, "tractor-hitch").position.toArray()).toEqual([
          TRACTOR_HITCH.x,
          TRACTOR_HITCH.y,
          TRACTOR_HITCH.z,
        ]);
      }
      if (name === "trailer") {
        [...TRAILER_WHEEL_JOINTS, "cargo-A", "cargo-B"].forEach((id) =>
          expect(requireJoint(model, id)).toBeInstanceOf(T.Group),
        );
        expect(requireJoint(model, "trailer-hitch").position.toArray()).toEqual([
          TRAILER_HITCH.x,
          TRAILER_HITCH.y,
          TRAILER_HITCH.z,
        ]);
      }
      const asset = farmVehicleAssets[name === "tractor" ? 0 : name === "trailer" ? 1 : 2];
      expect(triangles).toBeLessThanOrEqual(asset.lods[i].triangleBudget);
      expect(drawCalls).toBeLessThanOrEqual(asset.lods[i].maxDrawCalls);
      bounds.min
        .toArray()
        .forEach((value, i) => expect(value).toBeGreaterThanOrEqual(asset.localBounds.min[i]));
      bounds.max
        .toArray()
        .forEach((value, i) => expect(value).toBeLessThanOrEqual(asset.localBounds.max[i]));
      expect(getModelMaterials(model).every((mat) => asset.materials.includes(mat.name))).toBe(
        true,
      );
    });
    expect(results[0].triangles).toBeGreaterThan(results[1].triangles);
    expect(results[1].triangles).toBeGreaterThan(results[2].triangles);
    expect(getModelMaterials(results[0].model)[0]).not.toBe(getModelMaterials(results[1].model)[0]);
    const mat = getModelMaterials(results[0].model)[0];
    let disposal = 0;
    mat.addEventListener("dispose", () => disposal++);
    results.forEach(({ model }) => disposeModel(model));
    expect(disposal).toBe(1);
  }
});
