// @vitest-environment node
import * as THREE from "three";
import {
  createBarnGeometry,
  createAppleTreeGeometry,
  createGardenHouseGeometry,
  createGreenhouseGeometry,
  createGroundGeometry,
  createTreeGeometry,
  createTulipBloomGeometry,
  createTulipFoliageGeometry,
} from "./environmentGeometry";

import { createFenceRunGeometry, createWelcomeSignGeometry } from "./environmentFixtures";

function triangleCount(geometry: THREE.BufferGeometry) {
  return (geometry.index?.count ?? geometry.getAttribute("position").count) / 3;
}

function verifyGeometry(geometry: THREE.BufferGeometry, maxTriangles: number) {
  expect(triangleCount(geometry)).toBeGreaterThan(0);
  expect(triangleCount(geometry)).toBeLessThanOrEqual(maxTriangles);
  const positions = geometry.getAttribute("position");
  const normals = geometry.getAttribute("normal");
  const colors = geometry.getAttribute("color");
  expect(normals.count).toBe(positions.count);
  expect(colors.count).toBe(positions.count);
  for (const attribute of [positions, normals, colors])
    expect([...attribute.array].every(Number.isFinite)).toBe(true);
  expect([...colors.array].every((v) => v >= 0 && v <= 1)).toBe(true);
  geometry.computeBoundingBox();
  if (!geometry.boundingBox) throw new Error("Expected valid bounds");
  return geometry.boundingBox;
}

describe("original environment geometry", () => {
  it.each(["spruce", "birch"] as const)("keeps %s in the old tree height and footprint", (kind) => {
    for (const seed of [-35, 0, 4, 125]) {
      const model = createTreeGeometry(kind, seed);
      const bounds = verifyGeometry(model, 800);
      expect(bounds.min.y).toBeCloseTo(0, 4);
      expect(bounds.max.y).toBeLessThan(3.55);
      expect(
        Math.max(Math.abs(bounds.min.x), bounds.max.x, Math.abs(bounds.min.z), bounds.max.z),
      ).toBeLessThan(1.18);
      model.dispose();
    }
  });

  it("retains recognizable red orchard fruit and stable envelopes while reducing real triangles across three tiers", () => {
    for (const seed of [-35, 0, 4, 125]) {
      const limits = { high: 1800, medium: 700, low: 350 } as const;
      const counts: number[] = [];
      const boxes: THREE.Box3[] = [];
      for (const lod of ["high", "medium", "low"] as const) {
        const model = createAppleTreeGeometry(lod, seed);
        const bounds = verifyGeometry(model, limits[lod]);
        expect(bounds.min.y).toBeCloseTo(0, 4);
        expect(bounds.max.y).toBeGreaterThan(2.7);
        expect(bounds.max.y).toBeLessThan(3.05);
        expect(
          Math.max(Math.abs(bounds.min.x), bounds.max.x, Math.abs(bounds.min.z), bounds.max.z),
        ).toBeLessThan(1.19);
        const colors = model.getAttribute("color");
        expect(
          Array.from({ length: colors.count }, (_, i) => i).some(
            (i) =>
              colors.getX(i) > 0.3 &&
              colors.getX(i) > colors.getY(i) * 2 &&
              colors.getX(i) > colors.getZ(i) * 2,
          ),
        ).toBe(true);
        counts.push(triangleCount(model));
        boxes.push(bounds.clone());
        model.dispose();
      }
      expect(counts[0]).toBeGreaterThan(counts[1]);
      expect(counts[1]).toBeGreaterThan(counts[2]);
      for (const box of boxes.slice(1)) {
        expect(
          box.getCenter(new THREE.Vector3()).distanceTo(boxes[0].getCenter(new THREE.Vector3())),
        ).toBeLessThan(0.18);
        expect(
          box.getSize(new THREE.Vector3()).distanceTo(boxes[0].getSize(new THREE.Vector3())),
        ).toBeLessThan(0.42);
      }
    }
  });

  it("uses deterministic apple geometry for the same orchard seed", () => {
    const a = createAppleTreeGeometry("high", 3);
    const b = createAppleTreeGeometry("high", 3);
    const c = createAppleTreeGeometry("high", 4);
    expect(a.getAttribute("position").array).toEqual(b.getAttribute("position").array);
    expect(a.getAttribute("position").array).not.toEqual(c.getAttribute("position").array);
    a.dispose();
    b.dispose();
    c.dispose();
  });

  it("keeps barn footprint, ridge and door axis, and garden house silhouette", () => {
    const barn = createBarnGeometry("#ab5f41", "#6d3d30");
    const bbox = verifyGeometry(barn, 1300);
    expect(bbox.min.y).toBeCloseTo(0, 4);
    expect(bbox.max.y).toBeLessThan(3.4);
    expect(bbox.max.x).toBeLessThan(1.65);
    expect(bbox.max.z).toBeLessThan(1.3);
    barn.dispose();
    const lodge = createGardenHouseGeometry();
    const box = verifyGeometry(lodge, 2600);
    expect(box.min.x).toBeCloseTo(-3.8);
    expect(box.max.x).toBeCloseTo(3.8);
    expect(box.max.z).toBeLessThan(2.7);
    expect(box.max.y).toBeLessThan(4.05);
    lodge.dispose();
  });

  it("keeps the orchard greenhouse entrance genuinely open in all three LODs", () => {
    const counts: number[] = [];
    for (const lod of ["high", "medium", "low"] as const) {
      const model = createGreenhouseGeometry(lod);
      const bounds = verifyGeometry(model.frame, 950)
        .clone()
        .union(verifyGeometry(model.glass, 120));
      expect(bounds.min.y).toBeCloseTo(0, 4);
      expect(bounds.max.y).toBeGreaterThan(2.85);
      expect(bounds.max.y).toBeLessThan(2.95);
      expect(bounds.min.x).toBeGreaterThan(-2.16);
      expect(bounds.max.x).toBeLessThan(2.16);
      expect(bounds.min.z).toBeGreaterThan(-1.66);
      expect(bounds.max.z).toBeLessThan(1.66);
      // Direct mesh ray oracle independent of collision metadata. At door height
      // the centered entrance must remain passable through the front face.
      const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      const meshes = [new THREE.Mesh(model.frame, material), new THREE.Mesh(model.glass, material)];
      for (const mesh of meshes) mesh.updateMatrixWorld(true);
      for (const x of [-0.34, 0, 0.34]) {
        const ray = new THREE.Raycaster(
          new THREE.Vector3(x, 1, 3),
          new THREE.Vector3(0, 0, -1),
          0,
          3,
        );
        expect(ray.intersectObjects(meshes, false)).toEqual([]);
      }
      const glazedPane = new THREE.Raycaster(
        new THREE.Vector3(1.2, 1.3, 3),
        new THREE.Vector3(0, 0, -1),
        0,
        3,
      );
      expect(glazedPane.intersectObject(meshes[1], false).length).toBeGreaterThan(0);
      counts.push(triangleCount(model.frame) + triangleCount(model.glass));
      model.frame.dispose();
      model.glass.dispose();
      material.dispose();
    }
    expect(counts[0]).toBeGreaterThan(counts[1]);
    expect(counts[1]).toBeGreaterThan(counts[2]);
  });

  it("produces a detailed but bounded tulip model with two material batches", () => {
    const bloom = createTulipBloomGeometry();
    const leaves = createTulipFoliageGeometry();
    const bounds = verifyGeometry(bloom, 600);
    const leafBounds = verifyGeometry(leaves, 200);
    expect(bounds.max.y).toBeLessThan(1);
    expect(leafBounds.min.y).toBeCloseTo(0, 4);
    expect(triangleCount(bloom) + triangleCount(leaves)).toBeLessThan(800);
    bloom.dispose();
    leaves.dispose();
  });

  it("has exact edge color parity between adjacent terrain tiles", () => {
    const left = createGroundGeometry(42, 42, 0, 0, "#83b565");
    const right = createGroundGeometry(42, 42, 42, 0, "#83b565");
    verifyGeometry(left, 900);
    verifyGeometry(right, 900);
    const edge = (g: THREE.BufferGeometry, x: number) => {
      const p = g.getAttribute("position");
      const c = g.getAttribute("color");
      return Array.from({ length: p.count }, (_, i) => i)
        .filter((i) => p.getX(i) === x)
        .map((i) => [p.getY(i), c.getX(i), c.getY(i), c.getZ(i)]);
    };
    expect(edge(left, 21)).toHaveLength(22);
    expect(edge(left, 21)).toEqual(edge(right, -21));
    left.dispose();
    right.dispose();
  });
});

describe("sculpted environment fixtures", () => {
  it.each(["spruce", "birch"] as const)("keeps %s deterministic and seed-specific", (kind) => {
    const a = createTreeGeometry(kind, 4),
      b = createTreeGeometry(kind, 4),
      c = createTreeGeometry(kind, 125);
    expect(a.getAttribute("position").array).toEqual(b.getAttribute("position").array);
    expect(a.getAttribute("color").array).toEqual(b.getAttribute("color").array);
    expect(a.getAttribute("position").array).not.toEqual(c.getAttribute("position").array);
    [a, b, c].forEach((g) => g.dispose());
  });
  it("keeps fence runs bounded with a genuinely open original gate span", () => {
    const length = 6.5;
    const a = createFenceRunGeometry(length, "#e5d5ba", "#9a7655"),
      b = createFenceRunGeometry(length, "#e5d5ba", "#9a7655");
    const bounds = verifyGeometry(a, 700);
    expect(bounds.min.x).toBeGreaterThan(-length / 2 - 0.09);
    expect(bounds.max.x).toBeLessThan(length / 2 + 0.09);
    expect(bounds.min.y).toBeGreaterThanOrEqual(0);
    expect(bounds.max.y).toBeLessThan(1.09);
    a.translate(-1.9 - length / 2, 0, 0);
    b.translate(1.9 + length / 2, 0, 0);
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      meshes = [new THREE.Mesh(a, material), new THREE.Mesh(b, material)];
    for (const x of [-1.6, 0, 1.6])
      expect(
        new THREE.Raycaster(
          new THREE.Vector3(x, 0.46, 2),
          new THREE.Vector3(0, 0, -1),
          0,
          4,
        ).intersectObjects(meshes),
      ).toEqual([]);
    expect(
      new THREE.Raycaster(
        new THREE.Vector3(3.5, 0.46, 2),
        new THREE.Vector3(0, 0, -1),
        0,
        4,
      ).intersectObjects(meshes).length,
    ).toBeGreaterThan(0);
    a.dispose();
    b.dispose();
    material.dispose();
  });
  it("retains the welcome sign's label plane and bounded static body", () => {
    const sign = createWelcomeSignGeometry("#e5d1af", "#8a6240", "#ba6b4d");
    const bounds = verifyGeometry(sign, 400);
    expect(bounds.max.x).toBeCloseTo(1.92, 2);
    expect(bounds.min.y).toBeGreaterThanOrEqual(0);
    expect(bounds.max.y).toBeLessThan(2.54);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(sign, mat);
    const intersects = new THREE.Raycaster(
      new THREE.Vector3(0, 1.62, 2),
      new THREE.Vector3(0, 0, -1),
    ).intersectObject(mesh);
    expect(intersects[0]?.point.z).toBeGreaterThan(0.13);
    expect(intersects[0]?.point.z).toBeLessThanOrEqual(0.16);
    sign.dispose();
    mat.dispose();
  });
});
