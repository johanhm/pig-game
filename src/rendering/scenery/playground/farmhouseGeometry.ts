import { kitchenPreservingTools } from "./preservesGeometry";
import { ToyBuilder } from "./toyGeometry";
import { farmhouseObstacles } from "../../../domain/world/farmhouse";

/** A real 3D open-front miniature dwelling, built in the existing drawer pad.
 * Floor and wall envelope share exact collision dimensions. No roof over the
 * walkable floor so the ordinary camera never needs a second scene. */
export function farmhouseGeometry() {
  const b = new ToyBuilder();
  const cream = "#f4e3c9",
    red = "#a94d40",
    pine = "#bc9065",
    oak = "#765639",
    pale = "#e8d5b9",
    sage = "#799681";
  const H = Math.PI / 2;
  b.box([3, 0.055, 3], pine, [0, 0.026, 0]);
  for (let i = 0; i < 10; i++) b.box([0.012, 0.006, 2.94], oak, [-1.35 + i * 0.3, 0.057, 0]);
  farmhouseObstacles.slice(0, 5).forEach((o) => {
    b.box([o.width, o.height, o.depth], red, [o.x, o.height / 2, o.z]);
    b.box([o.width * 0.98, 0.12, o.depth + 0.025], cream, [o.x, o.height - 0.06, o.z]);
  });
  // White frame and lintel; entrance 1.27m open at floor.
  for (const x of [-0.64, 0.64]) b.box([0.095, 2.35, 0.17], cream, [x, 1.175, 1.42]);
  b.box([1.38, 0.13, 0.17], cream, [0, 2.35, 1.42]);
  b.box([0.93, 0.035, 0.28], oak, [0, 0.064, 1.36]);
  // Back wall window with divided blue panes, flower box and trim.
  b.box([0.99, 0.86, 0.06], cream, [0, 1.72, -1.34]);
  b.box([0.82, 0.69, 0.067], "#84b5c3", [0, 1.72, -1.3]);
  b.box([0.055, 0.74, 0.07], cream, [0, 1.72, -1.25]).box(
    [0.87, 0.055, 0.07],
    cream,
    [0, 1.72, -1.25],
  );
  b.box([1.07, 0.095, 0.15], oak, [0, 1.25, -1.23]);
  // Back kitchen run: green cabinets drawers, counter, sink and stove.
  b.box([2.52, 0.79, 0.52], sage, [0, 0.42, -1.05]);
  b.box([2.56, 0.09, 0.55], cream, [0, 0.86, -1.05]);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    b.box([0.54, 0.59, 0.045], x === -0.9 ? "#9dba95" : sage, [x, 0.42, -0.766]);
    b.box([0.14, 0.033, 0.052], oak, [x, 0.62, -0.733]);
  }
  b.box([0.62, 0.023, 0.34], "#a4aeb1", [0.36, 0.915, -1.04]);
  b.box([0.46, 0.014, 0.235], "#5c797d", [0.36, 0.932, -1.04]);
  b.cylinder(0.025, 0.025, 0.21, "#aebbbb", [0.36, 1.026, -1.23]);
  b.box([0.035, 0.035, 0.15], "#aebbbb", [0.36, 1.132, -1.17]);
  b.box([0.62, 0.018, 0.35], "#504744", [-0.89, 0.915, -1.04]);
  for (const x of [-1.03, -0.76]) b.ring(0.1, 0.014, "#777575", [x, 0.936, -1.04], [H, 0, 0]);
  kitchenPreservingTools(b);
  // Tiny duck from the real drawer activity.
  b.ellipsoid([0.12, 0.09, 0.14], "#e6bf4b", [1, 0.99, -0.99]);
  b.ellipsoid([0.079, 0.083, 0.08], "#e6bf4b", [1, 1.09, -0.91]);
  b.ellipsoid([0.065, 0.026, 0.057], "#d9923d", [1, 1.08, -0.83]);
  // Lounge bench, pillows, side table and a coffee mug.
  b.box([0.42, 0.39, 1.05], oak, [-1.08, 0.23, 0.47]);
  b.box([0.42, 0.12, 1.05], "#d8a47a", [-1.08, 0.48, 0.47]);
  b.box([0.12, 0.37, 1.05], pine, [-1.24, 0.59, 0.47]);
  b.box([0.26, 0.28, 0.36], cream, [-1.12, 0.67, 0.24], [0, 0, 0.2]);
  b.box([0.26, 0.28, 0.36], "#b9625b", [-1.12, 0.67, 0.72], [0, 0, -0.15]);
  b.box([0.39, 0.07, 0.47], oak, [1.08, 0.6, 0.6]);
  for (const x of [0.94, 1.22])
    for (const z of [0.43, 0.77]) b.box([0.06, 0.57, 0.06], oak, [x, 0.3, z]);
  b.cylinder(0.075, 0.06, 0.12, "#c45849", [1.08, 0.69, 0.57]);
  b.ring(0.049, 0.016, "#c45849", [1.16, 0.71, 0.57]);
  // Woven runner and stitched edge, flat enough for terrain-based walking.
  b.box([0.87, 0.016, 1.03], "#a25647", [0, 0.062, 0.61]);
  for (const z of [0.17, 0.37, 0.57, 0.77, 0.97]) b.box([0.81, 0.008, 0.024], pale, [0, 0.075, z]);
  // Timber beams and a rear roof accent, not above the player's route.
  b.box([3.05, 0.11, 0.14], oak, [0, 2.48, -1.36]);
  b.box([3.05, 0.12, 0.44], "#513c36", [0, 2.55, -1.29], [0.2, 0, 0]);
  return b.finish();
}
