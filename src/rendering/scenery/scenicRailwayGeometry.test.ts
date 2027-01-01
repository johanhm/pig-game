import { describe, expect, it } from "vitest";
import * as T from "three";
import { createSteamTrainModel } from "../actors/models/steamTrainModel";
import { disposeModel } from "../actors/models/geometry";
import { createViaductModel } from "./scenicRailwayGeometry";
import { scenicRailway, railwayTouchesEditedColumns } from "../../domain/world/scenicRailway";
import { createNewComposedTerrain } from "../../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { CHUNK_SIZE } from "../../domain/terrain";

function metrics(group: T.Group) {
  let triangles = 0,
    draws = 0;
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      draws++;
      triangles += (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3;
    }
  });
  return { draws, triangles };
}
describe("actual railway model budgets", () => {
  it("uses a batched arch bridge and compact train consist with bounded draw calls", () => {
    const world = createNewComposedTerrain(20894, mountainStarterSiteTemplates);
    const plan = scenicRailway(world.plan!, world.authority.surfaceHeight)!;
    const bridge = createViaductModel(plan);
    const cars = [
      createSteamTrainModel("engine"),
      createSteamTrainModel("tender"),
      createSteamTrainModel("coach"),
      createSteamTrainModel("coach"),
    ];
    const farEngine = createSteamTrainModel("engine", false);
    expect(metrics(farEngine).draws).toBeLessThan(metrics(cars[0]).draws / 2);
    disposeModel(farEngine);
    const total = [bridge, ...cars]
      .map(metrics)
      .reduce((a, b) => ({ draws: a.draws + b.draws, triangles: a.triangles + b.triangles }), {
        draws: 0,
        triangles: 0,
      });
    expect(metrics(bridge).draws).toBeLessThanOrEqual(17);
    // The entire oval, lake, trees and two stations share at most 18 static draws.
    expect(total.draws).toBeLessThan(104);
    expect(total.triangles).toBeLessThan(18000);
    for (const car of cars) {
      const size = new T.Box3().setFromObject(car).getSize(new T.Vector3());
      expect(size.x).toBeLessThan(3.0);
      expect(size.z).toBeLessThan(5.1);
      expect(new T.Box3().setFromObject(car).min.y).toBeGreaterThan(-0.02);
      disposeModel(car);
    }
    const p = plan.points[0],
      k = `${Math.floor(p.x / CHUNK_SIZE)},${Math.floor(p.z / CHUNK_SIZE)}`;
    expect(railwayTouchesEditedColumns(plan, new Set([k]))).toBe(true);
    expect(railwayTouchesEditedColumns(plan, new Set(["100000,100000"]))).toBe(false);
    disposeModel(bridge);
  });
});
