import * as T from "three";
import {
  batchModel,
  cylinder,
  joint,
  material,
  part,
  type ModelMaterial,
  type Vec3,
} from "./geometry";

const unitBox = new T.BoxGeometry(1, 1, 1);
/** Original low-poly Scottish heritage railway silhouettes; not movie assets. */
export function createSteamTrainModel(kind: "engine" | "tender" | "coach", animatedWheels = true) {
  const root = new T.Group();
  root.name =
    kind === "engine"
      ? "heritage-steam-locomotive"
      : kind === "tender"
        ? "coal-tender"
        : "maroon-heritage-carriage";
  const black = material("locomotive-black", "#20282b", 0.6, 0.2),
    dark = material("underframe", "#343b40", 0.75, 0.15),
    brass = material("brass", "#cfa65b", 0.36, 0.45),
    red = material("buffer-red", "#a83832", 0.5),
    maroon = material("coach-maroon", "#8c252c", 0.66),
    cream = material("coach-lettering", "#e3d3a9", 0.7),
    glass = material("window-blue-grey", "#73939b", 0.25, 0.12),
    coal = material("coal", "#151a1b", 0.95),
    lamp = material("lamp-warm", "#ffeda9", 0.5);
  const cube = (name: string, mat: ModelMaterial, p: Vec3, size: Vec3) =>
    part(root, name, unitBox.clone(), mat, p, size);
  const drum = (
    name: string,
    r: number,
    len: number,
    mat: ModelMaterial,
    p: Vec3,
    rot: Vec3 = [Math.PI / 2, 0, 0],
  ) => part(root, name, cylinder(r, r, len), mat, p, [1, 1, 1], rot);
  cube("underframe", dark, [0, 0.66, 0], [2.12, 0.28, 4.35]);
  cube("front-buffer-beam", red, [0, 0.66, 2.18], [2.22, 0.33, 0.16]);
  cube("rear-buffer-beam", red, [0, 0.66, -2.18], [2.22, 0.33, 0.16]);
  for (const z of [-2.32, 2.32]) {
    for (const x of [-0.86, 0.86]) drum("buffer", 0.11, 0.2, black, [x, 0.68, z]);
    cube("coupling", dark, [0, 0.58, z], [0.2, 0.17, 0.36]);
  }
  if (kind === "engine") {
    drum("boiler-barrel", 0.76, 2.72, black, [0, 1.56, 0.33]);
    drum("smokebox-door", 0.69, 0.15, dark, [0, 1.56, 1.76]);
    drum("door-brass-centre", 0.11, 0.17, brass, [0, 1.56, 1.84]);
    for (const z of [-0.65, 0.18, 0.99]) drum("boiler-band", 0.775, 0.075, brass, [0, 1.56, z]);
    part(root, "chimney", cylinder(0.19, 0.26, 0.78), black, [0, 2.58, 1.25]);
    part(root, "chimney-cap", cylinder(0.29, 0.29, 0.1), black, [0, 3.015, 1.25]);
    part(root, "steam-dome", cylinder(0.22, 0.28, 0.36), brass, [0, 2.45, 0.15]);
    cube("cab", black, [0, 1.75, -1.47], [2.16, 1.86, 1.37]);
    cube("cab-roof", dark, [0, 2.76, -1.47], [2.35, 0.19, 1.62]);
    for (const x of [-1.085, 1.085]) {
      cube("cab-window", glass, [x, 2.13, -1.47], [0.045, 0.64, 0.7]);
      cube("cab-window-trim", brass, [x, 1.73, -1.47], [0.049, 0.06, 0.82]);
      cube("running-board", dark, [x, 0.99, 0.21], [0.25, 0.12, 2.67]);
    }
    drum("front-lantern", 0.17, 0.18, lamp, [0, 2.35, 1.76]);
    cube("front-cowcatcher", dark, [0, 0.45, 2.16], [1.92, 0.15, 0.27]);
  } else if (kind === "tender") {
    cube("tender-tank", black, [0, 1.42, 0], [2.02, 1.34, 4.05]);
    cube("tender-coal", coal, [0, 2.15, 0], [1.77, 0.25, 3.69]);
    for (const x of [-1.035, 1.035]) {
      cube("tender-gold-stripe", brass, [x, 1.12, 0], [0.045, 0.07, 3.7]);
      cube("tender-maroon-panel", maroon, [x, 1.48, 0], [0.05, 0.43, 2.7]);
    }
    for (let i = 0; i < 8; i++) {
      part(
        root,
        "coal-chunk",
        cylinder(0.19, 0.36, 0.19),
        coal,
        [Math.sin(i * 2.7) * 0.63, 2.33, -1.4 + i * 0.4],
        [1, 1, 1],
        [0.4, i, 0.25],
      );
    }
  } else {
    cube("maroon-coach-body", maroon, [0, 1.58, 0], [2.15, 1.61, 4.15]);
    cube("coach-skirt", dark, [0, 0.84, 0], [2.18, 0.21, 4.2]);
    // Faceted curved roof with two eaves and broad centre.
    cube("coach-roof", dark, [0, 2.48, 0], [1.74, 0.28, 4.35]);
    for (const x of [-0.93, 0.93]) {
      const rail = cube("sloping-roof-eaves", dark, [x, 2.42, 0], [0.39, 0.19, 4.34]);
      rail.rotation.z = -Math.sign(x) * 0.32;
    }
    for (const x of [-1.085, 1.085]) {
      cube("coach-gold-waistline", brass, [x, 1.26, 0], [0.04, 0.045, 4.08]);
      cube("coach-cream-window-band", cream, [x, 1.91, 0], [0.05, 0.64, 3.94]);
      for (let i = 0; i < 5; i++) {
        const z = (i - 2) * 0.73;
        cube("coach-window", glass, [x * 1.014, 1.92, z], [0.047, 0.47, 0.54]);
        cube("window-divider", maroon, [x * 1.018, 1.92, z + 0.3], [0.05, 0.61, 0.055]);
      }
    }
    for (const z of [-2.08, 2.08]) {
      cube("vestibule-door", dark, [0, 1.58, z], [0.65, 1.46, 0.07]);
      cube("vestibule-window", glass, [0, 1.96, z * 1.01], [0.44, 0.45, 0.06]);
    }
  }
  const zs = kind === "engine" ? [-1.42, -0.36, 0.7, 1.62] : [-1.35, 1.35];
  for (const x of [-0.87, 0.87])
    for (let i = 0; i < zs.length; i++) {
      const radius = kind === "engine" && i < 3 ? 0.51 : 0.39;
      const wheel = animatedWheels ? joint(root, `wheel-spin-${x}-${i}`, [x, radius, zs[i]]) : root;
      const wheelPoint = (offset: number): Vec3 =>
        animatedWheels ? [offset, 0, 0] : [x + offset, radius, zs[i]];
      const rotation: Vec3 = [0, 0, Math.PI / 2];
      part(
        wheel,
        "steel-tyre",
        cylinder(radius, radius, 0.24),
        dark,
        wheelPoint(0),
        [1, 1, 1],
        rotation,
      );
      part(
        wheel,
        "red-wheel",
        cylinder(radius * 0.75, radius * 0.75, 0.045),
        red,
        wheelPoint(Math.sign(x) * 0.13),
        [1, 1, 1],
        rotation,
      );
      part(
        wheel,
        "axle-hub",
        cylinder(0.09, 0.09, 0.08),
        brass,
        wheelPoint(Math.sign(x) * 0.16),
        [1, 1, 1],
        rotation,
      );
    }
  if (kind === "engine")
    for (const x of [-1.03, 1.03]) cube("coupling-rod", brass, [x, 0.54, -0.34], [0.1, 0.09, 2.12]);
  // One model per body, material-batched to bound actual draw calls.
  return batchModel(root);
}
