// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as T from "three";
import { createFootbathCompanion, showFootbathCompanion } from "./footbathCompanion";
import { disposeModel, requireJoint } from "./geometry";

describe("Johan's farmhouse footbath", () => {
  it("only appears when Jennie chooses her spa outfit", () => {
    expect(showFootbathCompanion("jennie", "spa")).toBe(true);
    for (const outfit of ["indoor", "work", "kitchen", "pajamas", undefined] as const)
      expect(showFootbathCompanion("jennie", outfit)).toBe(false);
    expect(showFootbathCompanion("johan", "spa")).toBe(false);
  });
  it("is seated in the left lounge with bare feet sitting below water and no pointer interception", () => {
    const scene = createFootbathCompanion();
    const johan = scene.getObjectByName("Johan") as T.Group;
    const bath = scene.getObjectByName("hollow_footbath");
    const water = scene.getObjectByName("water_surface");
    expect(johan).toBeTruthy();
    expect(bath).toBeTruthy();
    expect(water).toBeTruthy();
    scene.updateMatrixWorld(true);
    const waterLevel = water!.getWorldPosition(new T.Vector3()).y;
    const bounds = new T.Box3().setFromObject(scene);
    expect(bounds.min.y).toBeGreaterThan(0.03);
    expect(bounds.max.x).toBeLessThan(-0.45);
    expect(bounds.max.z).toBeLessThan(1.05);
    for (const side of ["leftLeg", "rightLeg"]) {
      const leg = requireJoint(johan, side);
      const bare = leg.children.find((m) => m.name === "skin_batch");
      expect(bare).toBeTruthy();
      const feet = new T.Box3().setFromObject(bare!);
      expect(feet.min.y).toBeLessThan(waterLevel);
      expect(feet.max.y).toBeGreaterThan(waterLevel);
    }
    let meshes = 0,
      triangles = 0;
    scene.traverse((object) => {
      if (object instanceof T.Mesh) {
        meshes++;
        triangles +=
          (object.geometry.index?.count ?? object.geometry.getAttribute("position").count) / 3;
        expect(object.geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
        const hits: T.Intersection[] = [];
        object.raycast(new T.Raycaster(new T.Vector3(0, 5, 0), new T.Vector3(0, -1, 0)), hits);
        expect(hits).toHaveLength(0);
      }
    });
    expect(meshes).toBeLessThanOrEqual(36);
    expect(triangles).toBeLessThanOrEqual(14_000);
    disposeModel(scene);
  });
});
