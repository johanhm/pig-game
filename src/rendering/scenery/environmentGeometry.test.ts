import * as THREE from "three";
import {
  createBarnGeometry,
  createGardenHouseGeometry,
  createGroundGeometry,
  createTreeGeometry,
  createTulipBloomGeometry,
  createTulipFoliageGeometry,
} from "./environmentGeometry";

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
