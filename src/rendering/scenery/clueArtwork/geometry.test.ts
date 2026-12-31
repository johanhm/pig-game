import { describe, expect, it } from "vitest";
import { createClueArtworkGeometry, hasLiteralClueArtwork, literalClueArtwork } from "./geometry";
import { Box3 } from "three";

// The finalized authored world placement commit binds these 27 inspection-marker targets.
const targets = [
  "gra-feed",
  "pig-open-gate",
  "gold-photo",
  "gold-base",
  "gold-cart-trace",
  "gold-no-force",
  "gold-kim-sale",
  "gold-kim-label",
  "gold-repair-order",
  "gold-cloth",
  "gold-repair-book",
  "gold-berta-log",
  "gold-signe-keys",
  "gold-volunteer-roster",
  "gold-inventory",
  "tulp-route",
  "tulp-schedule",
  "tulp-order",
  "tulp-menu",
  "tulp-receipts",
  "tulp-signal-log",
  "tulp-invite-draft",
  "tulp-stage-list",
  "tulp-hooves",
  "tulp-glimpse",
  "tulp-delivery",
  "tulp-gate-latch",
];

describe("literal clue art", () => {
  it("covers every neutral marker and avoids duplicate models for five existing object bindings", () => {
    expect(Object.keys(literalClueArtwork).sort()).toEqual([...targets].sort());
    for (const id of [
      "gold-rune-cart",
      "gold-crate",
      "gold-berta-polish",
      "tulp-lantern-case",
      "tulp-gate-sign",
      "unknown",
      "__proto__",
      "constructor",
    ]) {
      expect(hasLiteralClueArtwork(id)).toBe(false);
      expect(createClueArtworkGeometry(id)).toEqual([]);
    }
  });
  it("creates bounded local geometry with few material batches and finite vertices", () => {
    for (const id of targets) {
      const batches = createClueArtworkGeometry(id);
      expect(batches.length, id).toBeGreaterThan(0);
      expect(batches.length, id).toBeLessThanOrEqual(10);
      let triangles = 0;
      const bounding = new Box3();
      try {
        for (const { geometry } of batches) {
          const vertices = geometry.getAttribute("position");
          expect(vertices.count, id).toBeGreaterThan(0);
          expect(Array.from(vertices.array).every(Number.isFinite), id).toBe(true);
          triangles += vertices.count / 3;
          expect(geometry.boundingBox, id).not.toBeNull();
          if (geometry.boundingBox) bounding.union(geometry.boundingBox);
        }
        expect(triangles, id).toBeLessThan(1600);
        expect(bounding.min.y, id).toBeGreaterThan(-0.25);
        expect(bounding.max.y, id).toBeLessThan(0.65);
        expect(bounding.min.x, id).toBeGreaterThan(-0.7);
        expect(bounding.max.x, id).toBeLessThan(0.7);
        expect(bounding.min.z, id).toBeGreaterThan(-0.7);
        expect(bounding.max.z, id).toBeLessThan(0.7);
      } finally {
        for (const { geometry } of batches) geometry.dispose();
      }
    }
  });
  it("distinguishes physical clues and paper illustrations instead of repeating a generic marker", () => {
    expect(literalClueArtwork["gold-photo"]).not.toEqual(literalClueArtwork["gold-base"]);
    expect(literalClueArtwork["gold-cart-trace"]).not.toEqual(literalClueArtwork["tulp-hooves"]);
    expect(literalClueArtwork["gold-kim-label"]).not.toEqual(literalClueArtwork["gold-cloth"]);
    expect(literalClueArtwork["tulp-route"]).not.toEqual(literalClueArtwork["tulp-menu"]);
    expect(literalClueArtwork["tulp-route"]).not.toEqual(literalClueArtwork["tulp-schedule"]);
  });
  it("has separate geometry ownership for each mount", () => {
    const first = createClueArtworkGeometry("gold-photo"),
      second = createClueArtworkGeometry("gold-photo");
    expect(first.map((entry) => entry.color)).toEqual(second.map((entry) => entry.color));
    first.forEach((batch, index) => {
      expect(batch.geometry).not.toBe(second[index].geometry);
      batch.geometry.dispose();
      second[index].geometry.dispose();
    });
  });
});
