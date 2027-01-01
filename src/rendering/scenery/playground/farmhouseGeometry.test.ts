import { expect, test } from "vitest";
import { farmhouseEnvelope } from "../../../domain/world/farmhouse";
import { farmhouseGeometry } from "./farmhouseGeometry";
test("the furnished cutaway room is bounded by the existing grade pad", () => {
  const geometry = farmhouseGeometry();
  try {
    expect(geometry.attributes.position.count).toBeGreaterThan(1000);
    expect([...geometry.attributes.position.array].every(Number.isFinite)).toBe(true);
    const b = geometry.boundingBox!;
    expect(b.min.x).toBeGreaterThanOrEqual(farmhouseEnvelope.minX - 0.01);
    expect(b.max.x).toBeLessThanOrEqual(farmhouseEnvelope.maxX + 0.01);
    expect(b.min.z).toBeGreaterThanOrEqual(-1.6);
    expect(b.max.z).toBeLessThanOrEqual(1.6);
    expect(b.max.y).toBeLessThan(3);
  } finally {
    geometry.dispose();
  }
});

test("the rotary telephone fits above the kitchen counter, within the house wall and clear of the window", async () => {
  const { homePhone } = await import("./homePhoneGeometry");
  const { ToyBuilder } = await import("./toyGeometry");
  const toy = new ToyBuilder();
  homePhone(toy);
  const g = toy.finish();
  try {
    expect(g.getAttribute("position").count).toBeGreaterThan(500);
    expect(g.boundingBox!.min.y).toBeGreaterThan(1.2);
    expect(g.boundingBox!.min.x).toBeGreaterThan(0.55);
    expect(g.boundingBox!.max.x).toBeLessThan(1.3);
    expect(g.boundingBox!.min.z).toBeGreaterThan(-1.4);
    expect(g.boundingBox!.max.z).toBeLessThan(-1.0);
  } finally {
    g.dispose();
  }
});
