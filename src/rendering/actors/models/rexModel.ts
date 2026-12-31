import * as T from "three";
import { type Vec3, sphere, capsule, cone, part, joint, curve, batchModel } from "./geometry";
import { palette } from "./avatarStyle";
export function rexAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "RexRig";
  const m = palette(primary, secondary);
  part(g, "body", sphere(20, 16), m.primary, [0, 1.35, 0], [0.44, 0.58, 0.68]);
  part(g, "belly", sphere(), m.accent, [0, 1.28, 0.3], [0.33, 0.46, 0.34]);
  for (const s of [-1, 1]) {
    const leg = joint(g, s < 0 ? "leftLeg" : "rightLeg", [s * 0.29, 0.94, -0.08]);
    part(leg, "thigh", sphere(), m.primary, [0, -0.18, 0.02], [0.2, 0.29, 0.24]);
    part(leg, "shin", capsule(0.115, 0.29), m.primary, [0, -0.48, 0.012]);
    part(leg, "foot", sphere(), m.primary, [0, -0.75, 0.12], [0.19, 0.13, 0.3]);
    for (let k = -1; k <= 1; k++)
      part(
        leg,
        "claw",
        cone(0.043, 0.14),
        m.cream,
        [k * 0.095, -0.76, 0.36],
        [1, 1, 1],
        [-Math.PI / 2, 0, 0],
      );
    const arm = joint(g, s < 0 ? "leftArm" : "rightArm", [s * 0.35, 1.52, 0.38]);
    part(
      arm,
      "short_arm",
      capsule(0.07, 0.22),
      m.primary,
      [0, -0.11, 0.05],
      [1, 1, 1],
      [0.2, 0, s * -0.3],
    );
    for (const k of [-1, 1])
      part(
        arm,
        "claw",
        cone(0.028, 0.09),
        m.cream,
        [k * 0.033, -0.24, 0.1],
        [1, 1, 1],
        [Math.PI, 0, 0],
      );
  }
  const head = joint(g, "head", [0, 1.91, 0.54]);
  part(head, "cranium", sphere(20, 16), m.primary, [0, 0.08, 0.07], [0.37, 0.39, 0.37]);
  part(head, "muzzle", sphere(20, 14), m.primary, [0, -0.025, 0.36], [0.36, 0.25, 0.36]);
  for (const s of [-1, 1]) {
    part(head, "eye", sphere(), m.black, [s * 0.29, 0.13, 0.19], [0.068, 0.075, 0.05]);
    part(head, "glint", sphere(8, 6), m.white, [s * 0.28, 0.154, 0.222], [0.018, 0.018, 0.012]);
    part(head, "nostril", sphere(10, 8), m.dark, [s * 0.17, 0.01, 0.625], [0.045, 0.033, 0.019]);
  }
  const jaw = joint(head, "jaw", [0, -0.2, 0.16]);
  part(jaw, "lower_jaw", sphere(16, 12), m.accent, [0, -0.05, 0.17], [0.31, 0.1, 0.34]);
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      part(jaw, "little_teeth", cone(0.028, 0.085), m.cream, [
        s * (0.25 - i * 0.012),
        0.015,
        0.065 + i * 0.08,
      ]);
  const tail = joint(g, "tail", [0, 1.37, -0.63]);
  const pts: Vec3[] = [
    [0, 0, 0],
    [0, -0.08, -0.28],
    [0, -0.15, -0.57],
    [0, -0.18, -0.82],
  ];
  part(tail, "tail", curve(pts, 0.127), m.primary);
  part(tail, "tail_tip", sphere(), m.primary, [0, -0.19, -0.82], [0.1, 0.1, 0.15]);
  return batchModel(g);
}
