import * as T from "three";
import { batchModel, box, joint, material, part, sphere } from "../models/geometry";
import { TRACTOR_HITCH, TRAILER_HITCH } from "../../../domain/farmActivity/tow";
export type FarmVehicleLod = "high" | "medium" | "low";
export const TRACTOR_STEER_JOINTS = ["front-left", "front-right"] as const;
export const TRACTOR_WHEEL_JOINTS = [
  "front-left-spin",
  "front-right-spin",
  "rear-left-spin",
  "rear-right-spin",
] as const;
export const TRAILER_WHEEL_JOINTS = ["trailer-left-spin", "trailer-right-spin"] as const;
const ball = (lod: FarmVehicleLod) =>
  sphere(lod === "high" ? 24 : lod === "medium" ? 16 : 12, lod === "high" ? 14 : 8);
function wheel(
  parent: T.Group,
  name: string,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  front: boolean,
  lod: FarmVehicleLod,
  side: number,
) {
  const steer = joint(parent, name, [x, lod === "low" ? radius : Math.max(y, radius + 0.056), z]),
    spin = joint(steer, `${name}-spin`);
  const tread = material(`${name}.tire`, "#292d30", 0.93),
    rim = material(`${name}.rim`, "#f0dfb8", 0.62, 0.12),
    hub = material(`${name}.hub`, "#333f46", 0.66, 0.08);
  const detail = lod === "high" ? 28 : lod === "medium" ? 18 : 12;
  part(
    spin,
    "tire",
    new T.CylinderGeometry(radius, radius, width, detail),
    tread,
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, Math.PI / 2],
  );
  part(
    spin,
    "rim",
    new T.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.035, detail),
    rim,
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, Math.PI / 2],
  );
  part(
    spin,
    "hub",
    ball(lod),
    hub,
    [side * (width / 2 + 0.03), 0, 0],
    [0.12, radius * 0.26, radius * 0.26],
  );
  if (lod !== "low") {
    const n = lod === "high" ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      part(
        spin,
        "rounded tread mark",
        box(width * 0.84, 0.11, front ? 0.12 : 0.17, 0.022),
        tread,
        [0, Math.cos(a) * radius, Math.sin(a) * radius],
        [1, 1, 1],
        [a, 0, 0],
      );
    }
  }
  return spin;
}
/** Swedish storybook-style original tractor, ground center and forward +Z. */
export function createFarmTractorModel(lod: FarmVehicleLod = "high", color = "#b94835") {
  const root = new T.Group();
  root.name = "SunfieldTractor";
  const body = joint(root, "tractor-body");
  const red = material("tractor-paint", color, 0.46, 0.14),
    ivory = material("cream", "#e8d8ae", 0.5),
    gray = material("graphite", "#34494c", 0.66, 0.12),
    blue = material("blue-glass", "#7cb6c1", 0.28, 0.13),
    silver = material("silver", "#b5bdba", 0.45, 0.2),
    seat = material("seat", "#6f5542", 0.94),
    light = material("light", "#fff2bb", 0.3),
    amber = material("amber", "#eb9e35", 0.3);
  light.emissive.set("#ffe7a0");
  light.emissiveIntensity = 0.24;
  amber.emissive.set("#ffd175");
  amber.emissiveIntensity = 0.2;
  const rounded = lod === "low" ? 0.034 : 0.085,
    b = (x: number, y: number, z: number) => box(x, y, z, rounded);
  part(body, "chassis", b(1.42, 0.39, 3.55), gray, [0, 0.77, 0.03]);
  part(body, "rounded red bonnet", b(1.42, 0.87, 1.77), red, [0, 1.22, 1.03]);
  part(body, "bonnet top", b(1.32, 0.19, 1.76), red, [0, 1.73, 1.04]);
  part(body, "front cream grille", b(1.17, 0.77, 0.16), ivory, [0, 1.23, 1.97]);
  part(body, "grille dark inset", b(0.89, 0.52, 0.09), gray, [0, 1.23, 2.07]);
  if (lod !== "low")
    for (let i = 0; i < 5; i++)
      part(body, "grille stripe", b(0.8, 0.035, 0.075), silver, [0, 1.02 + i * 0.1, 2.13]);
  for (const side of [-1, 1]) {
    part(body, "round headlight", ball(lod), light, [side * 0.64, 1.42, 2.07], [0.23, 0.23, 0.13]);
    part(body, "side step", b(0.42, 0.14, 0.53), silver, [side * 0.85, 0.81, -0.32]);
    part(body, "mudguard", b(0.72, 0.19, 1.45), red, [side * 0.98, 1.72, -1.05]);
    part(body, "cabin floor edge", b(0.13, 0.21, 1.3), gray, [side * 0.75, 1.08, -0.78]);
    part(body, "rear pillar", b(0.09, 1.31, 0.1), ivory, [side * 0.68, 2.12, -1.57]);
    part(body, "front pillar", b(0.09, 1.31, 0.1), ivory, [side * 0.68, 2.12, -0.06]);
    part(body, "side rail", b(0.07, 0.11, 1.51), ivory, [side * 0.72, 2.72, -0.82]);
    part(body, "rear lamp", ball(lod), amber, [side * 0.93, 1.52, -1.75], [0.14, 0.14, 0.065]);
  }
  part(body, "cream roof", b(1.58, 0.18, 1.78), ivory, [0, 2.92, -0.82]);
  part(body, "windscreen", b(1.24, 0.8, 0.075), blue, [0, 2.18, -0.045]);
  part(body, "seat cushion", b(0.64, 0.16, 0.56), seat, [0, 1.29, -0.99]);
  part(body, "seat back", b(0.62, 0.54, 0.12), seat, [0, 1.55, -1.25]);
  part(body, "steering column", b(0.13, 0.4, 0.13), gray, [0, 1.6, -0.21], [1, 1, 1], [0.31, 0, 0]);
  part(
    body,
    "steering wheel",
    new T.TorusGeometry(0.24, 0.045, 8, 18),
    gray,
    [0, 1.87, -0.24],
    [1, 1, 1],
    [Math.PI / 2 + 0.32, 0, 0],
  );
  part(body, "character badge", ball(lod), red, [0, 1.72, 2.08], [0.14, 0.12, 0.028]);
  part(body, "rear axle", b(2.16, 0.22, 0.21), gray, [0, 0.79, -1.15]);
  part(body, "front axle", b(1.72, 0.19, 0.2), gray, [0, 0.49, 1.27]);
  part(body, "hitch bar", b(0.42, 0.16, 0.45), silver, [0, 0.58, -1.87]);
  joint(body, "tractor-hitch", [TRACTOR_HITCH.x, TRACTOR_HITCH.y, TRACTOR_HITCH.z]);
  joint(body, "driver-seat", [0, 1.42, -0.98]);
  for (const [side, s] of [
    ["left", -1],
    ["right", 1],
  ] as const) {
    wheel(root, `front-${side}`, s * 0.92, 0.48, 1.28, 0.46, 0.3, true, lod, s);
    wheel(root, `rear-${side}`, s * 1.04, 0.8, -1.12, 0.78, 0.42, false, lod, s);
  }
  return batchModel(root);
}
/** One reusable golden round hay roll. Nominal ground pivot, no physical agriculture model. */
export function createHayBaleModel(lod: FarmVehicleLod = "high") {
  const root = new T.Group();
  root.name = "GoldenHayRoll";
  const hay = material("hay", "#d5a74f", 0.98),
    grain = material("hay-thread", "#af8039", 0.96),
    rope = material("hay-binding", "#685b3a", 0.95);
  const segments = lod === "high" ? 28 : lod === "medium" ? 18 : 12;
  part(
    root,
    "round hay roll",
    new T.CylinderGeometry(0.59, 0.59, 0.9, segments),
    hay,
    [0, 0.622, 0],
    [1, 1, 1],
    [0, 0, Math.PI / 2],
  );
  for (const x of [-0.24, 0.24])
    part(
      root,
      "binding",
      new T.TorusGeometry(0.6, 0.022, 6, segments),
      rope,
      [x, 0.622, 0],
      [1, 1, 1],
      [0, Math.PI / 2, 0],
    );
  if (lod !== "low")
    for (const side of [-1, 1])
      for (const r of [0.22, 0.39, 0.52])
        part(
          root,
          "hay coil",
          new T.TorusGeometry(r, 0.018, 6, segments),
          grain,
          [side * 0.456, 0.622, 0],
          [1, 1, 1],
          [0, Math.PI / 2, 0],
        );
  return batchModel(root);
}
/** The reusable simple wooden farm trailer; its cargo is owned separately by activity state. */
export function createFarmTrailerModel(lod: FarmVehicleLod = "high") {
  const root = new T.Group();
  root.name = "RedFarmTrailer";
  const bed = joint(root, "trailer-bed");
  const red = material("trailer-red", "#9c513d", 0.62, 0.12),
    wood = material("wood", "#b88f5c", 0.91),
    dark = material("trailer-frame", "#39484a", 0.66, 0.12),
    metal = material("trailer-hardware", "#b6b9ab", 0.55, 0.18),
    lamp = material("trailer-lamp", "#d77b4a", 0.5);
  const b = (x: number, y: number, z: number) => box(x, y, z, lod === "low" ? 0.035 : 0.065);
  part(bed, "frame", b(1.92, 0.22, 2.76), dark, [0, 0.73, -0.17]);
  part(bed, "wood floor", b(2.0, 0.13, 2.8), wood, [0, 0.9, -0.17]);
  for (const side of [-1, 1]) {
    part(bed, "wood sideboards", b(0.16, 0.6, 2.86), wood, [side * 1.02, 1.26, -0.17]);
    part(bed, "red side top", b(0.19, 0.11, 2.89), red, [side * 1.02, 1.57, -0.17]);
    for (const z of [-1.4, -0.17, 1.05])
      part(bed, "red supports", b(0.18, 0.67, 0.15), red, [side * 1.12, 1.28, z]);
    if (lod !== "low")
      part(bed, "side plank line", b(0.05, 0.025, 2.75), dark, [side * 1.11, 1.23, -0.17]);
    part(bed, "fender", b(0.49, 0.15, 0.97), red, [side * 1.2, 1.04, -0.35]);
    part(bed, "rear lamp", ball(lod), lamp, [side * 0.82, 1.06, -1.66], [0.12, 0.12, 0.065]);
  }
  for (const z of [-1.62, 1.27]) {
    part(bed, "end fence", b(2.06, 0.55, 0.13), wood, [0, 1.27, z]);
    part(bed, "end red rail", b(2.08, 0.12, 0.14), red, [0, 1.55, z]);
  }
  part(bed, "trailer tongue", b(0.3, 0.14, 1.29), dark, [0, 0.58, 1.83]);
  part(bed, "coupling", b(0.42, 0.15, 0.2), metal, [0, 0.58, 2.43]);
  joint(bed, "trailer-hitch", [TRAILER_HITCH.x, TRAILER_HITCH.y, TRAILER_HITCH.z]);
  joint(bed, "cargo-A", [0, 0.965, -0.77]);
  joint(bed, "cargo-B", [0, 0.965, 0.48]);
  for (const [side, s] of [
    ["left", -1],
    ["right", 1],
  ] as const)
    wheel(root, `trailer-${side}`, s * 1.18, 0.48, -0.35, 0.46, 0.29, true, lod, s);
  return batchModel(root);
}
