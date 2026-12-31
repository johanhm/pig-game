import * as T from "three";
import { sphere, capsule, cone, cylinder, part, joint, batchModel } from "./geometry";
import { palette } from "./avatarStyle";
export function henAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "HenRig";
  const m = palette(primary, secondary);
  part(g, "body", sphere(20, 16), m.accent, [0, 1, 0], [0.62, 0.5, 0.5]);
  part(g, "breast", sphere(), m.cream, [0.34, 0.98, 0], [0.34, 0.36, 0.33]);
  const head = joint(g, "head", [0.48, 1.34, 0.025]);
  part(head, "head", sphere(20, 14), m.accent, [0, 0, 0], [0.28, 0.3, 0.26]);
  part(
    head,
    "beak",
    cone(0.14, 0.28),
    m.orange,
    [0.33, -0.055, 0],
    [0.85, 1, 0.7],
    [0, 0, -Math.PI / 2],
  );
  for (const s of [-1, 1]) {
    part(head, "eye", sphere(), m.black, [0.11, 0.064, s * 0.227], [0.047, 0.057, 0.024]);
    part(head, "glint", sphere(8, 6), m.white, [0.125, 0.079, s * 0.246], [0.014, 0.014, 0.009]);
  }
  for (const x of [-0.11, 0, 0.11])
    part(
      head,
      "comb",
      sphere(12, 10),
      m.red,
      [x, 0.285, 0.015],
      [0.078, 0.12 - Math.abs(x) * 0.24, 0.058],
    );
  part(head, "wattle", sphere(), m.red, [0.18, -0.226, 0], [0.06, 0.105, 0.07]);
  for (const s of [-1, 1]) {
    const wing = joint(g, s < 0 ? "leftArm" : "rightArm", [0.04, 1.02, s * 0.35]);
    part(
      wing,
      "wing",
      sphere(16, 12),
      m.cream,
      [-0.12, 0, s * 0.085],
      [0.35, 0.235, 0.12],
      [0, 0, 0.32],
    );
    for (let k = 0; k < 4; k++)
      part(
        wing,
        "feather",
        capsule(0.075, 0.2),
        m.accent,
        [-0.14 - k * 0.065, -0.055 + k * 0.068, s * 0.13],
        [1, 1, 0.65],
        [0, 0, 0.9 + k * 0.18],
      );
    const leg = joint(g, s < 0 ? "leftLeg" : "rightLeg", [s * 0.14, 0.53, s * 0.14]);
    part(leg, "shank", cylinder(0.043, 0.047, 0.42), m.orange, [0, -0.22, 0]);
    for (const k of [-1, 0, 1])
      part(
        leg,
        "toe",
        capsule(0.027, 0.11),
        m.orange,
        [0.06, -0.47, k * 0.047],
        [1, 1, 1],
        [0, k * 0.3, -Math.PI / 2],
      );
  }
  const tail = joint(g, "tail", [-0.48, 1.2, 0]);
  for (let k = 0; k < 5; k++)
    part(
      tail,
      "tail_feather",
      capsule(0.1, 0.3),
      k % 2 ? m.cream : m.accent,
      [-0.12, 0.1, (k - 2) * 0.07],
      [1, 1, 0.62],
      [0.15 * (k - 2), 0, 0.45],
    );
  return batchModel(g);
}
