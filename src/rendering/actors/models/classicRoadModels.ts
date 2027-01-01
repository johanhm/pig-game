import * as T from "three";
import { batchModel, box, cylinder, joint, material, part, shape, type Vec3 } from "./geometry";

type RoadModel = "volvo-amazon" | "cadillac-eldorado" | "scania-v8";
/** Compact game-scale interpretations: common steering and suspension envelope,
 * distinctive silhouettes/details and a taller truck headroom check. */
export function createClassicRoadModel(id: RoadModel, bodyColor: string, trimColor: string) {
  const root = new T.Group();
  root.name = id + "Rig";
  const shell = joint(root, "shell");
  const paint = material("bodyColor", bodyColor, 0.37, 0.17);
  const chrome = material("trimColor", trimColor, 0.32, 0.65);
  const glass = material("window", "#7093a3", 0.28, 0.23);
  const grille = material("grille", "#353c40", 0.68);
  const rubber = material("rubber", "#282a2c", 0.94);
  const wall = material("whitewall", "#ebe0c6", 0.7);
  const cream = material("headlight", "#f7e9bd", 0.28);
  const red = material("rearLight", "#a41d2d", 0.3);
  const reverse = material("reverseLight", "#f5f1df", 0.28);
  cream.emissive.set("#f7ec8d");
  red.emissive.set("#ff4b3b");
  reverse.emissive.set("#fff6cf");
  for (const light of [cream, red, reverse]) light.emissiveIntensity = 0;
  glass.transparent = true;
  glass.opacity = 0.8;
  glass.depthWrite = false;
  const truck = id === "scania-v8",
    cadillac = id === "cadillac-eldorado";
  function roundLamp(name: string, radius: number, x: number, y: number, z: number, light = cream) {
    part(
      shell,
      name,
      cylinder(radius, radius, 0.1),
      light,
      [x, y, z],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
  }
  if (truck) {
    part(shell, "chassis", box(1.82, 0.38, 4.87, 0.06), grille, [0, 0.58, 0]);
    part(shell, "cab", box(2.46, 1.56, 2.18, 0.12), paint, [0, 1.88, 1.16]);
    part(shell, "bumper", box(2.6, 0.24, 0.22, 0.07), chrome, [0, 0.7, 2.44]);
    part(shell, "windshield", box(2.16, 0.62, 0.055, 0.04), glass, [0, 2.15, 2.265]);
    part(shell, "grille", box(1.94, 0.76, 0.065, 0.04), grille, [0, 1.44, 2.28]);
    for (let i = 0; i < 5; i++)
      part(shell, "grille_bar", box(1.92, 0.055, 0.055, 0.01), chrome, [0, 1.16 + i * 0.13, 2.325]);
    for (const x of [-1, 1]) {
      part(shell, "side_window", box(0.055, 0.65, 1.35, 0.04), glass, [x * 1.235, 2.17, 1.18]);
      part(shell, "step", box(0.32, 0.16, 0.68, 0.03), chrome, [x * 1.16, 0.9, 1.18]);
      part(shell, "mirror_stalk", box(0.28, 0.06, 0.07, 0.01), grille, [x * 1.34, 2.15, 2.02]);
      part(shell, "mirror", box(0.15, 0.32, 0.2, 0.04), grille, [x * 1.48, 2.15, 2.02]);
      part(shell, "headlight", box(0.42, 0.24, 0.055, 0.02), cream, [x * 0.98, 0.95, 2.31]);
      part(shell, "rearLight", box(0.48, 0.16, 0.06, 0.02), red, [x * 0.88, 0.68, -2.46]);
      part(shell, "reverseLight", box(0.16, 0.1, 0.07, 0.02), reverse, [x * 0.65, 0.68, -2.49]);
      part(shell, "fuel_tank", box(0.44, 0.55, 0.95, 0.1), chrome, [x * 0.8, 0.72, -0.3]);
      part(shell, "rear_mudguard", box(0.45, 0.16, 1.12, 0.05), grille, [x * 1.15, 0.88, -1.7]);
    }
    part(shell, "fifth_wheel", cylinder(0.6, 0.64, 0.13), grille, [0, 0.84, -1.41]);
    part(shell, "roof_sunvisor", box(2.36, 0.16, 0.4, 0.05), chrome, [0, 2.54, 2.14]);
  } else {
    part(shell, "lower_body", box(2.6, 0.43, 4.93, 0.11), paint, [0, 0.69, 0]);
    part(shell, "bonnet", box(2.57, 0.32, cadillac ? 1.54 : 1.41, 0.15), paint, [0, 0.96, 1.71]);
    part(shell, "trunk", box(2.57, 0.24, cadillac ? 1.64 : 1.23, 0.1), paint, [0, 0.91, -1.7]);
    const roofHeight = cadillac ? 1.54 : 1.68;
    part(shell, "roof", box(2.19, 0.25, 1.77, 0.12), cadillac ? chrome : paint, [
      0,
      roofHeight,
      -0.17,
    ]);
    part(shell, "cabin_floor", box(2.18, 0.12, 2.27, 0.04), grille, [0, 1, -0.12]);
    part(
      shell,
      "windscreen",
      box(2.15, 0.55, 0.065, 0.03),
      glass,
      [0, roofHeight - 0.32, 0.91],
      [1, 1, 1],
      [-0.47, 0, 0],
    );
    part(
      shell,
      "rear_window",
      box(2.15, 0.5, 0.065, 0.03),
      glass,
      [0, roofHeight - 0.31, -1.1],
      [1, 1, 1],
      [0.47, 0, 0],
    );
    for (const s of [-1, 1]) {
      const x = s * 1.08;
      part(shell, "side_window", box(0.045, 0.47, 1.55, 0.03), glass, [
        x,
        roofHeight - 0.29,
        -0.13,
      ]);
      for (const z of [-0.88, -0.12, 0.67])
        part(shell, "pillar", box(0.06, 0.53, 0.065, 0.01), paint, [x, roofHeight - 0.27, z]);
      part(shell, "chrome_beltline", box(0.045, 0.06, 4.77, 0.01), chrome, [s * 1.285, 0.95, 0]);
      part(shell, "door_handle", box(0.06, 0.06, 0.26, 0.01), chrome, [s * 1.3, 1.05, -0.2]);
      part(shell, "mirror_stalk", box(0.37, 0.055, 0.065, 0.01), chrome, [s * 1.25, 1.24, 0.94]);
      part(shell, "mirror", box(0.16, 0.17, 0.22, 0.05), chrome, [s * 1.43, 1.24, 0.94]);
      if (cadillac) {
        const fin = shape(
          [
            [-2.45, 0.87],
            [-2.45, 1.56],
            [-0.93, 0.93],
          ],
          0.16,
          0.015,
        );
        part(shell, "tailfin", fin, paint, [s * 1.22, 0, -0.05], [1, 1, 1], [0, -Math.PI / 2, 0]);
        roundLamp("bullet_tail_light", 0.096, s * 1.12, 1.17, -2.47, red);
        roundLamp("bullet_tail_light", 0.096, s * 1.12, 1.38, -2.47, red);
        roundLamp("dual_headlight", 0.132, s * 0.99, 0.88, 2.47);
        roundLamp("dual_headlight", 0.132, s * 0.69, 0.88, 2.47);
      } else {
        const brow = material("headlight_trim_" + s, "#d1d0c5", 0.32, 0.65);
        roundLamp("headlight_surround", 0.218, s * 1.005, 0.96, 2.455, brow);
        roundLamp("headlight", 0.174, s * 1.005, 0.96, 2.51);
        part(shell, "tail_lamp", box(0.16, 0.29, 0.085, 0.025), red, [s * 1.15, 0.92, -2.44]);
      }
      roundLamp("reverse_light", 0.065, s * 0.83, 0.69, -2.49, reverse);
    }
    if (cadillac) {
      part(shell, "wide_grille", box(2.28, 0.25, 0.07, 0.03), chrome, [0, 0.78, 2.46]);
      for (let i = 0; i < 13; i++)
        part(shell, "grille_dark_tooth", box(0.04, 0.18, 0.04, 0.008), grille, [
          -1.02 + i * 0.17,
          0.78,
          2.51,
        ]);
    } else {
      for (const s of [-1, 1]) {
        part(shell, "split_grille", box(0.72, 0.35, 0.08, 0.08), chrome, [s * 0.44, 0.9, 2.46]);
        part(shell, "split_grille_inset", box(0.6, 0.25, 0.09, 0.04), grille, [
          s * 0.44,
          0.9,
          2.48,
        ]);
        for (let i = 0; i < 4; i++)
          part(shell, "grille_slat", box(0.55, 0.018, 0.02, 0.004), chrome, [
            s * 0.44,
            0.8 + i * 0.06,
            2.535,
          ]);
      }
    }
    for (const z of [-2.51, 2.51])
      part(shell, "chrome_bumper", box(2.72, 0.21, 0.18, 0.065), chrome, [0, 0.51, z]);
  }
  const wheels: Vec3[] = [
    [-1.18, 0.34, 1.66],
    [1.18, 0.34, 1.66],
    [-1.18, 0.34, -1.68],
    [1.18, 0.34, -1.68],
  ];
  wheels.forEach((p, i) => {
    const steer = joint(shell, `wheelSteer_${i}`, p),
      spin = joint(steer, `wheelSpin_${i}`);
    const rotate: Vec3 = [0, 0, Math.PI / 2];
    part(spin, "tyre", cylinder(0.33, 0.33, 0.32), rubber, [0, 0, 0], [1, 1, 1], rotate);
    const x = Math.sign(p[0]) * 0.167;
    if (!truck)
      part(spin, "whitewall", cylinder(0.27, 0.27, 0.028), wall, [x, 0, 0], [1, 1, 1], rotate);
    part(spin, "rim", cylinder(0.17, 0.17, 0.06), chrome, [x, 0, 0], [1, 1, 1], rotate);
    part(spin, "hub", cylinder(0.072, 0.072, 0.1), grille, [x, 0, 0], [1, 1, 1], rotate);
  });
  return batchModel(root);
}
