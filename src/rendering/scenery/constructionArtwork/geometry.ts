import type { PieceId } from "../../../domain/construction";
import type { CoordinateTuple } from "../../../domain/world/types";

export interface BuildingBox {
  readonly id: string;
  readonly size: CoordinateTuple;
  readonly position: CoordinateTuple;
  readonly color: string;
}
const box = (
  id: string,
  size: CoordinateTuple,
  position: CoordinateTuple,
  color: string,
): BuildingBox => ({ id, size, position, color });
/** Original low-poly toy pieces, ground-pivot at center of unrotated footprint.
 * Full conservative occupancy is owned by construction domain, not these meshes. */
export const constructionBoxes: Readonly<Record<PieceId, readonly BuildingBox[]>> = {
  "wood-block": [
    box("board-bottom", [1, 0.32, 1], [0, 0.16, 0], "#ad713c"),
    box("board-middle", [1, 0.34, 1], [0, 0.5, 0], "#ca9454"),
    box("board-top", [1, 0.32, 1], [0, 0.84, 0], "#b87c43"),
  ],
  "stone-block": [
    box("stone", [1, 0.92, 1], [0, 0.46, 0], "#8b9694"),
    box("cap", [1, 0.08, 1], [0, 0.96, 0], "#a4b0aa"),
  ],
  shelter: [
    box("floor", [3, 0.12, 2], [0, 0.06, 0], "#b17f4b"),
    ...([-1.32, 1.32] as const).flatMap((x) =>
      [-0.82, 0.82].map((z) => box(`post-${x}-${z}`, [0.2, 1.68, 0.2], [x, 0.96, z], "#925d34")),
    ),
    box("back-board", [2.7, 0.72, 0.14], [0, 0.53, -0.83], "#a5683c"),
    box("roof-left", [1.5, 0.2, 2], [-0.75, 1.9, 0], "#c54f36"),
    box("roof-right", [1.5, 0.2, 2], [0.75, 1.9, 0], "#a94331"),
  ],
  "flower-stand": [
    box("base", [2, 0.13, 1], [0, 0.065, 0], "#986c42"),
    box("left-leg", [0.18, 0.55, 0.76], [-0.78, 0.345, 0], "#a86d40"),
    box("right-leg", [0.18, 0.55, 0.76], [0.78, 0.345, 0], "#a86d40"),
    box("trough", [2, 0.22, 1], [0, 0.74, 0], "#c58e50"),
    box("soil", [1.8, 0.08, 0.8], [0, 0.89, 0], "#735032"),
    ...([-0.65, 0, 0.65] as const).map((x, index) =>
      box(
        `flower-${index}`,
        [0.24, 0.08, 0.24],
        [x, 0.96, 0],
        ["#d85074", "#e7c743", "#b287e4"][index],
      ),
    ),
  ],
  "garden-bench": [
    ...([-0.78, 0.78] as const).flatMap((x) =>
      [-0.28, 0.28].map((z) => box(`leg-${x}-${z}`, [0.12, 0.42, 0.12], [x, 0.21, z], "#805a39")),
    ),
    box("seat", [1.86, 0.11, 0.68], [0, 0.475, 0], "#b88753"),
    ...([-0.78, 0.78] as const).map((x) =>
      box(`back-support-${x}`, [0.11, 0.5, 0.1], [x, 0.72, -0.27], "#805a39"),
    ),
    box("back-lower", [1.84, 0.16, 0.095], [0, 0.68, -0.26], "#c79764"),
    box("back-upper", [1.84, 0.15, 0.095], [0, 0.89, -0.26], "#b88753"),
  ],
  fence: [
    ...([-0.9, 0, 0.9] as const).map((x) =>
      box(`post-${x}`, [0.15, 0.97, 0.15], [x, 0.485, 0], "#9b7955"),
    ),
    box("lower-rail", [1.94, 0.16, 0.09], [0, 0.29, 0.025], "#b8956a"),
    box("upper-rail", [1.94, 0.16, 0.09], [0, 0.72, 0.025], "#b8956a"),
  ],
};
