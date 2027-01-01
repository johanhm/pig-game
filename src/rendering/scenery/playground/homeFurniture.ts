import { ToyBuilder } from "./toyGeometry";
import { farmhouseBed } from "../../../domain/world/farmhouse";

/** Homely furniture along the widened farmhouse walls, away from the
 * established entrance, kitchen access and spa lounge bench. */
export function homeFurniture(b: ToyBuilder) {
  const oak = "#936944",
    pine = "#c39768",
    cream = "#f5e5ce",
    sage = "#93b099",
    dark = "#69503b";
  const { x, z, width, depth } = farmhouseBed;
  // A double bed with two fluffy pillows, curved wooden headboard and quilt.
  for (const s of [-1, 1])
    for (const sz of [-1, 1])
      b.box([0.075, 0.27, 0.075], dark, [x + s * 0.36, 0.16, z + sz * 0.61]);
  b.box([width, 0.2, depth], oak, [x, 0.32, z]);
  b.box([width - 0.03, 0.15, depth - 0.045], cream, [x, 0.49, z]);
  b.box([width, 0.53, 0.08], pine, [x, 0.42, z - depth / 2 + 0.04]);
  b.box([width + 0.02, 0.08, 0.095], oak, [x, 0.7, z - depth / 2 + 0.04]);
  b.box([width, 0.23, 0.065], pine, [x, 0.38, z + depth / 2 - 0.03]);
  for (const s of [-1, 1])
    b.ellipsoid([0.18, 0.068, 0.16], cream, [x + s * 0.19, 0.6, z - 0.45], [0, 0, s * 0.03]);
  b.box([width - 0.003, 0.08, 0.88], sage, [x, 0.6, z + 0.22]);
  b.box([width, 0.14, 0.05], sage, [x, 0.53, z + 0.66]);
  // One cheerful quilt pattern, flush stitched squares on the bed surface.
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 4; col++) {
      const c = (row + col) % 3 === 0 ? "#d5a39a" : (row + col) % 3 === 1 ? "#c5d0ae" : "#749c83";
      b.box([0.18, 0.008, 0.18], c, [x + (col - 1.5) * 0.2, 0.644, z - 0.075 + row * 0.2]);
    }
  b.box([0.78, 0.022, 0.075], cream, [x, 0.652, z - 0.18]);
  // Tiny nightstand at the bed head's side, wholly within rear wall clearance.
  b.box([0.16, 0.44, 0.25], oak, [2.32, 0.22, -1.12]);
  b.cylinder(0.035, 0.06, 0.11, "#d1a063", [2.32, 0.5, -1.12]);
  b.cylinder(0.055, 0.1, 0.1, cream, [2.32, 0.61, -1.12]);

  // Dining nook, compact rustic farmhouse table with bench seating for two.
  b.box([0.64, 0.075, 0.59], pine, [1.72, 0.66, 0.85]);
  for (const tx of [1.5, 1.94])
    for (const tz of [0.64, 1.06]) b.box([0.065, 0.59, 0.065], oak, [tx, 0.31, tz]);
  b.box([0.22, 0.3, 0.68], oak, [2.19, 0.15, 0.85]);
  b.box([0.22, 0.08, 0.68], "#cba6a1", [2.19, 0.34, 0.85]);
  b.box([0.06, 0.35, 0.68], pine, [2.29, 0.48, 0.85]);
  b.box([0.43, 0.012, 0.45], "#e6dfc7", [1.71, 0.706, 0.85]);
  for (const tz of [0.7, 1.0]) {
    b.cylinder(0.089, 0.075, 0.018, "#f0e2d4", [1.67, 0.726, tz]);
    b.cylinder(0.04, 0.034, 0.095, "#b7625a", [1.82, 0.761, tz]);
    b.ring(0.027, 0.008, "#b7625a", [1.865, 0.77, tz], [0, Math.PI / 2, 0]);
  }
  b.cylinder(0.053, 0.042, 0.11, "#9cb9ae", [1.95, 0.767, 0.85]);
  b.cylinder(0.006, 0.006, 0.1, "#6e995c", [1.95, 0.86, 0.85]);
  b.ellipsoid([0.042, 0.028, 0.042], "#e3bf74", [1.95, 0.92, 0.85]);

  // Stone fireplace along left side, facing the lounge: no open floor item
  // beyond its bounded hearth. Warm embers are painted stylized geometry.
  const fz = -0.6,
    fx = -1.6;
  const stone = "#b3a28c",
    inner = "#3c3431",
    mantle = "#ad8053";
  b.box([0.45, 0.12, 0.7], stone, [fx, 0.06, fz]);
  b.box([0.14, 0.81, 0.66], stone, [fx - 0.145, 0.48, fz]);
  b.box([0.4, 0.52, 0.1], stone, [fx, 0.34, fz - 0.28]);
  b.box([0.4, 0.52, 0.1], stone, [fx, 0.34, fz + 0.28]);
  b.box([0.39, 0.15, 0.54], stone, [fx, 0.67, fz]);
  b.box([0.05, 0.4, 0.42], inner, [fx - 0.065, 0.32, fz]);
  b.box([0.49, 0.07, 0.7], mantle, [fx, 0.78, fz]);
  b.box([0.24, 0.47, 0.4], stone, [fx - 0.1, 1.035, fz]);
  b.box([0.27, 0.05, 0.44], "#91806c", [fx - 0.1, 1.29, fz]);
  for (const dz of [-0.12, 0.12])
    b.cylinder(0.045, 0.045, 0.24, dark, [fx + 0.11, 0.16, fz + dz], [Math.PI / 2, 0, Math.PI / 6]);
  b.ellipsoid([0.12, 0.042, 0.19], "#bd5e39", [fx + 0.07, 0.17, fz]);
  b.ellipsoid([0.078, 0.16, 0.07], "#df8a3d", [fx + 0.08, 0.3, fz - 0.075], [0, 0, 0.18]);
  b.ellipsoid([0.055, 0.19, 0.063], "#f5c057", [fx + 0.1, 0.35, fz + 0.02], [0, 0, -0.16]);
  b.ellipsoid([0.045, 0.09, 0.05], "#f7db83", [fx + 0.12, 0.29, fz + 0.075]);
  b.cylinder(0.032, 0.038, 0.11, cream, [fx, 0.87, fz - 0.2]);
  b.ellipsoid([0.015, 0.035, 0.015], "#e8be64", [fx, 0.944, fz - 0.2]);
}
