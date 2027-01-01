import { expect, test } from "vitest";
import { farmhouseGeometry } from "./farmhouseGeometry";
test("the furnished cutaway room is bounded by the existing grade pad", () => {
  const geometry = farmhouseGeometry();
  try {
    expect(geometry.attributes.position.count).toBeGreaterThan(1000);
    expect([...geometry.attributes.position.array].every(Number.isFinite)).toBe(true);
    const b = geometry.boundingBox!;
    expect(b.min.x).toBeGreaterThanOrEqual(-1.6);
    expect(b.max.x).toBeLessThanOrEqual(1.6);
    expect(b.min.z).toBeGreaterThanOrEqual(-1.6);
    expect(b.max.z).toBeLessThanOrEqual(1.6);
    expect(b.max.y).toBeLessThan(3);
  } finally {
    geometry.dispose();
  }
});
