import { describe, expect, it } from "vitest";
import { Box3, Vector3 } from "three";
import { animalAssets } from "../../../content/world/animalAssets";
import { validateAssets } from "../../../domain/world/assets";
import { animalIds, createAnimalGeometry } from "./animalGeometry";
describe("original animal library", () => {
  it("catalog contains exactly the actual species and valid metadata", () => {
    expect(validateAssets(animalAssets.entries)).toEqual([]);
    expect(animalAssets.entries.map((a) => a.assetId)).toEqual(
      animalIds.map((id) => `actor.${id}`),
    );
  });
  for (const id of animalIds)
    it(`${id} has three real bounded rig tiers`, () => {
      const asset = animalAssets.entries.find((a) => a.assetId === `actor.${id}`)!;
      const declared = new Box3(
        new Vector3(...asset.localBounds.min),
        new Vector3(...asset.localBounds.max),
      );
      let last = Infinity;
      let names: string[] = [];
      for (const lod of ["high", "medium", "low"] as const) {
        const rig = createAnimalGeometry(id, lod);
        const bounds = new Box3();
        let triangles = 0;
        for (const node of rig) {
          const box = node.geometry.boundingBox!.clone().translate(new Vector3(...node.pivot));
          bounds.union(box);
          const count = node.geometry.getAttribute("position").count;
          triangles += count / 3;
          expect(node.geometry.getAttribute("color").count).toBe(count);
          expect([...node.geometry.getAttribute("position").array].every(Number.isFinite)).toBe(
            true,
          );
          node.geometry.dispose();
        }
        expect(triangles).toBeLessThan(last);
        last = triangles;
        expect(bounds.min.y).toBeCloseTo(0, 4);
        expect(bounds.max.y).toBeGreaterThan(0.1);
        if (names.length) expect(rig.map((node) => node.name)).toEqual(names);
        names = rig.map((node) => node.name);
        expect(new Set(names).size).toBe(names.length);
        const tier = asset.lods.find((l) => l.level === lod)!;
        expect(triangles).toBe(tier.triangleBudget);
        expect(rig.length).toBe(tier.maxDrawCalls);
        expect(declared.containsBox(bounds)).toBe(true);
        expect(names).toEqual(asset.rig!.nodes);
      }
    });
});

it("keeps the original hen's articulated pecking head inside the declared envelope", () => {
  const descriptor = animalAssets.entries.find((asset) => asset.assetId === "actor.hen")!;
  const bounds = new Box3(
    new Vector3(...descriptor.localBounds.min),
    new Vector3(...descriptor.localBounds.max),
  );
  for (const tier of ["high", "medium", "low"] as const) {
    const rig = createAnimalGeometry("hen", tier);
    const head = rig.find((node) => node.name === "head")!;
    const vertices = head.geometry.getAttribute("position");
    for (const angle of [-0.09, 0, 0.5, 1.05]) {
      for (let index = 0; index < vertices.count; index++) {
        const point = new Vector3()
          .fromBufferAttribute(vertices, index)
          .applyAxisAngle(new Vector3(1, 0, 0), angle)
          .add(new Vector3(...head.pivot));
        expect(bounds.containsPoint(point)).toBe(true);
      }
    }
    rig.forEach((node) => node.geometry.dispose());
  }
});
