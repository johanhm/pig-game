import { describe, expect, it } from "vitest";
import { constructionPieces, pieceDefinitions } from "../../../domain/construction";
import { constructionBoxes } from "./geometry";

describe("construction artwork", () => {
  it("all original pieces fit their canonical conservative footprints and have small bounded draw counts", () => {
    for (const piece of constructionPieces) {
      const [x, y, z] = pieceDefinitions[piece].size;
      const boxes = constructionBoxes[piece];
      expect(boxes.length).toBeGreaterThan(0);
      expect(boxes.length).toBeLessThanOrEqual(10);
      expect(new Set(boxes.map((box) => box.id)).size).toBe(boxes.length);
      for (const box of boxes) {
        expect(box.size.every((v) => Number.isFinite(v) && v > 0)).toBe(true);
        expect(box.position[0] - box.size[0] / 2).toBeGreaterThanOrEqual(-x / 2 - 1e-8);
        expect(box.position[0] + box.size[0] / 2).toBeLessThanOrEqual(x / 2 + 1e-8);
        expect(box.position[1] - box.size[1] / 2).toBeGreaterThanOrEqual(-1e-8);
        expect(box.position[1] + box.size[1] / 2).toBeLessThanOrEqual(y + 1e-8);
        expect(box.position[2] - box.size[2] / 2).toBeGreaterThanOrEqual(-z / 2 - 1e-8);
        expect(box.position[2] + box.size[2] / 2).toBeLessThanOrEqual(z / 2 + 1e-8);
      }
    }
  });
});
