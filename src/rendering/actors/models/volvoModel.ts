import * as T from "three";
import {
  type Vec3,
  type ShapePoint,
  material,
  box,
  shape,
  part,
  joint,
  batchModel,
} from "./geometry";
export function createVolvoModel(bodyColor: string, trimColor: string) {
  const root = new T.Group();
  root.name = "Volvo240Rig";
  const paint = material("bodyColor", bodyColor, 0.34, 0.12),
    trim = material("trimColor", trimColor, 0.55),
    glass = material("window", "#476b7a", 0.26, 0.14),
    rubber = material("rubber", "#202324", 0.95),
    hub = material("silver", "#ababaa", 0.35, 0.67),
    cream = material("headlight", "#f3e7ae", 0.28),
    red = material("rearLight", "#9e1d24", 0.3),
    amber = material("indicator", "#ef9b36", 0.4),
    white = material("plate", "#eee9db", 0.65),
    reverse = material("reverseLight", "#f5f1df", 0.28),
    inside = material("interior", "#483d39", 0.92);
  cream.emissive.set("#f7ec8d");
  cream.emissiveIntensity = 0;
  red.emissive.set("#ff4b3b");
  red.emissiveIntensity = 0;
  reverse.emissive.set("#fff6cf");
  reverse.emissiveIntensity = 0;
  const shell = joint(root, "shell");
  glass.transparent = true;
  glass.opacity = 0.58;
  glass.depthWrite = false;
  // Broad main body, separate hood and luggage deck. Body length/width and steering pivots match live vehicle.
  part(shell, "narrow_core_body", box(2.02, 0.52, 5.04, 0.08), paint, [0, 0.64, 0]);
  const points: ShapePoint[] = [[-2.52, 0.4]];
  for (const z of [-1.68, 1.66]) {
    for (let k = 0; k <= 14; k++) {
      const a = Math.PI - (k * Math.PI) / 14;
      points.push([z + 0.43 * Math.cos(a), 0.4 + 0.4 * Math.sin(a)]);
    }
  }
  points.push([2.52, 0.4], [2.52, 0.9], [-2.52, 0.9]);
  for (const s of [-1, 1])
    part(
      shell,
      "wheel_arch_body_side",
      shape(points, 0.31, 0.035),
      paint,
      [s * 1.17, 0, 0],
      [1, 1, 1],
      [0, -Math.PI / 2, 0],
    );
  part(shell, "bonnet", box(2.68, 0.22, 1.27, 0.065), paint, [0, 0.99, 1.85]);
  part(shell, "trunk", box(2.64, 0.18, 1.06, 0.05), paint, [0, 0.94, -1.96]);
  part(shell, "cabin_floor", box(2.2, 0.1, 2.52, 0.04), inside, [0, 0.99, -0.1]);
  part(shell, "dashboard", box(2.12, 0.14, 0.31, 0.035), inside, [0, 1.14, 0.89]);
  part(shell, "rear_bench", box(2.03, 0.37, 0.3, 0.055), inside, [0, 1.18, -0.95]);
  part(shell, "rear_bench_cushion", box(2.02, 0.12, 0.54, 0.035), inside, [0, 1.0, -0.72]);
  for (const x of [-0.54, 0.54]) {
    part(shell, "front_seat", box(0.49, 0.42, 0.2, 0.04), inside, [x, 1.17, 0.03]);
    part(shell, "front_seat_cushion", box(0.49, 0.11, 0.38, 0.035), inside, [x, 1.0, 0.28]);
  }
  part(shell, "roof", box(2.29, 0.135, 2.08, 0.055), paint, [0, 1.61, -0.14]);
  // Angled glass and pillars. Unlike the old opaque cabin cube, windows expose occupants.
  const cabinW = 2.28;
  part(
    shell,
    "front_glass",
    box(cabinW, 0.57, 0.07, 0.025),
    glass,
    [0, 1.36, 0.98],
    [1, 1, 1],
    [-0.38, 0, 0],
  );
  part(
    shell,
    "rear_glass",
    box(cabinW, 0.55, 0.07, 0.025),
    glass,
    [0, 1.35, -1.265],
    [1, 1, 1],
    [0.3, 0, 0],
  );
  for (const s of [-1, 1]) {
    const x = s * 1.117;
    part(shell, "front_side_window", box(0.055, 0.48, 1.11, 0.015), glass, [x, 1.34, 0.44]);
    part(shell, "rear_side_window", box(0.055, 0.48, 1.05, 0.015), glass, [x, 1.34, -0.67]);
    for (const [z, angle] of [
      [0.98, -0.38],
      [-0.1, 0],
      [-1.265, 0.3],
    ])
      part(
        shell,
        "pillar",
        box(0.105, 0.61, 0.09, 0.015),
        paint,
        [s * 1.13, 1.334, z],
        [1, 1, 1],
        [angle, 0, 0],
      );
    part(shell, "beltline", box(0.055, 0.045, 2.4, 0.01), trim, [s * 1.19, 1.066, -0.13]);
    part(shell, "door_moulding", box(0.06, 0.095, 3.8, 0.018), trim, [s * 1.34, 0.66, -0.02]);
    for (const z of [-0.78, 0.57])
      part(shell, "door_handle", box(0.07, 0.068, 0.25, 0.018), hub, [s * 1.35, 0.91, z]);
    part(shell, "mirror_stalk", box(0.23, 0.09, 0.12, 0.02), trim, [s * 1.26, 1.3, 1.025]);
    part(shell, "mirror", box(0.19, 0.19, 0.31, 0.05), paint, [s * 1.43, 1.33, 1.02]);
  }
  for (const z of [-2.57, 2.57]) {
    part(shell, "bumper", box(2.83, 0.24, 0.17, 0.055), trim, [0, 0.43, z]);
    part(shell, "chrome_strip", box(2.63, 0.038, 0.06, 0.008), hub, [
      0,
      0.53,
      z + Math.sign(z) * 0.091,
    ]);
    part(shell, "plate", box(0.74, 0.19, 0.035, 0.01), white, [0, 0.62, z + Math.sign(z) * 0.04]);
  }
  // Iconic rectangular headlights and slatted grille.
  part(shell, "grille", box(1.33, 0.32, 0.045, 0.02), trim, [0, 0.78, 2.53]);
  for (let i = 0; i < 5; i++)
    part(shell, "grille_horizontal_slat", box(1.25, 0.019, 0.035, 0.004), hub, [
      0,
      0.67 + i * 0.045,
      2.56,
    ]);
  part(
    shell,
    "grille_diagonal",
    box(0.047, 0.44, 0.038, 0.008),
    hub,
    [0, 0.78, 2.58],
    [1, 1, 1],
    [0, 0, -0.65],
  );
  for (const s of [-1, 1]) {
    part(shell, `frontLamp_${s}`, box(0.49, 0.29, 0.07, 0.024), cream, [s * 0.96, 0.79, 2.56]);
    part(shell, "front_indicator", box(0.2, 0.25, 0.075, 0.025), amber, [s * 1.24, 0.79, 2.55]);
    part(shell, `rearLamp_${s}`, box(0.58, 0.26, 0.06, 0.024), red, [s * 0.91, 0.72, -2.55]);
    part(shell, `reverseLamp_${s}`, box(0.18, 0.1, 0.065, 0.012), reverse, [s * 0.91, 0.73, -2.59]);
    part(shell, "rear_indicator", box(0.125, 0.24, 0.065, 0.012), amber, [s * 1.18, 0.73, -2.585]);
  }
  // animated wheels retain the same pivot centers and axle axis as the runtime.
  const centers: Vec3[] = [
    [-1.18, 0.34, 1.66],
    [1.18, 0.34, 1.66],
    [-1.18, 0.34, -1.68],
    [1.18, 0.34, -1.68],
  ];
  centers.forEach((p, i) => {
    const drive = joint(shell, `wheelSteer_${i}`, p),
      spin = joint(drive, `wheelSpin_${i}`);
    const sign = Math.sign(p[0]);
    part(
      spin,
      "tire",
      new T.TorusGeometry(0.245, 0.085, 14, 32),
      rubber,
      [0, 0, 0],
      [1, 1, 1],
      [0, Math.PI / 2, 0],
    );
    part(
      spin,
      "tire_sidewall",
      new T.CylinderGeometry(0.28, 0.28, 0.32, 24),
      rubber,
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    );
    part(
      spin,
      "rim",
      new T.CylinderGeometry(0.208, 0.208, 0.345, 24),
      hub,
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    );
    part(
      spin,
      "rim_well",
      new T.CylinderGeometry(0.17, 0.17, 0.35, 24),
      trim,
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    );
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      part(
        spin,
        "rim_spoke",
        box(0.022, 0.11, 0.027, 0.008),
        hub,
        [sign * 0.181, Math.cos(a) * 0.1, Math.sin(a) * 0.1],
        [1, 1, 1],
        [a, 0, 0],
      );
    }
    part(
      spin,
      "hubcap",
      new T.CylinderGeometry(0.066, 0.066, 0.365, 16),
      hub,
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    );
  });
  return batchModel(root);
}
