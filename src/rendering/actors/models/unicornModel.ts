import * as T from "three";
import { type Vec3, sphere, box, capsule, cone, part, joint, curve, batchModel } from "./geometry";
import { palette } from "./avatarStyle";
export function unicornAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "UnicornRig";
  const m = palette(primary, secondary);
  part(g, "body", sphere(20, 16), m.primary, [0, 1.09, 0], [0.34, 0.43, 0.8]);
  part(g, "neck", capsule(0.2, 0.39), m.primary, [0, 1.48, 0.46], [1, 1, 1], [0.22, 0, 0]);
  for (const [i, p] of [
    [0, [-0.25, 0.82, 0.39]],
    [1, [0.25, 0.82, 0.39]],
    [2, [-0.25, 0.82, -0.37]],
    [3, [0.25, 0.82, -0.37]],
  ] satisfies [number, Vec3][]) {
    const leg = joint(g, ["leftArm", "rightArm", "leftLeg", "rightLeg"][i], p);
    part(leg, "leg", capsule(0.095, 0.59), m.primary, [0, -0.32, 0]);
    part(leg, "hoof", box(0.2, 0.2, 0.24, 0.035), m.accent, [0, -0.7, 0.052]);
  }
  const head = joint(g, "head", [0, 1.74, 0.65]);
  part(head, "head", sphere(20, 16), m.primary, [0, 0, 0.015], [0.255, 0.32, 0.26]);
  part(head, "muzzle", sphere(), m.cream, [0, -0.13, 0.207], [0.235, 0.19, 0.25]);
  for (const s of [-1, 1]) {
    part(head, "nostril", sphere(10, 8), m.dark, [s * 0.08, -0.08, 0.406], [0.026, 0.03, 0.016]);
    part(head, "eye", sphere(), m.black, [s * 0.18, 0.05, 0.15], [0.043, 0.056, 0.031]);
    part(head, "glint", sphere(8, 6), m.white, [s * 0.165, 0.07, 0.174], [0.013, 0.018, 0.009]);
    part(
      head,
      "ear",
      capsule(0.065, 0.19),
      m.primary,
      [s * 0.19, 0.22, 0.025],
      [1, 1, 0.75],
      [0, 0, s * -0.34],
    );
    part(
      head,
      "inner_ear",
      capsule(0.037, 0.13),
      m.pink,
      [s * 0.19, 0.24, 0.074],
      [1, 1, 0.5],
      [0, 0, s * -0.34],
    );
  }
  part(head, "horn", cone(0.09, 0.55), m.metal, [0, 0.51, 0.1], [1, 1, 1], [0.1, 0, 0]);
  const swirl: Vec3[] = [];
  for (let i = 0; i < 24; i++) {
    const t = i / 23,
      a = t * Math.PI * 5.2,
      r = 0.083 * (1 - t);
    swirl.push([Math.cos(a) * r, 0.25 + 0.5 * t, 0.1 + Math.sin(a) * r]);
  }
  part(head, "gold_horn_ribbon", curve(swirl, 0.013), m.cream);
  const hair = [m.pink, m.orange, m.lightblue, m.green, m.purple];
  for (let i = 0; i < 5; i++)
    part(
      head,
      "rainbow_mane",
      capsule(0.09, 0.42),
      hair[i],
      [-0.14 + i * 0.07, 0.048, -0.19],
      [1, 1, 0.75],
      [0.4, 0, 0.3 - i * 0.13],
    );
  const tail = joint(g, "tail", [0, 1.24, -0.78]);
  for (let i = 0; i < 5; i++)
    part(
      tail,
      "tail_hair",
      capsule(0.055, 0.54),
      hair[i],
      [-0.1 + i * 0.05, -0.21, -0.19],
      [1, 1, 0.75],
      [-0.62, 0, 0.18 - i * 0.09],
    );
  return batchModel(g);
}
