import * as T from "three";
import { surfaceMaterial } from "./characterSurface";
import { ellipticLoft, taperedCurve, fineCurve } from "./sculptGeometry";
import { type Vec3, material, sphere, shape, part, joint, batchModel } from "./geometry";
export function createOnkiModel() {
  const root = new T.Group();
  root.name = "OnkiRig";
  const skin = surfaceMaterial("skin", "#e4a7ac", "skin", 0.73, 0.004);
  const accent = surfaceMaterial("accent", "#f5c9cb", "skin", 0.72, 0.003);
  const hoof = surfaceMaterial("hoof", "#8a6556", "leather", 0.74, 0.013);
  const detail = material("detail", "#3e2b22");
  const ivory = material("eyeHighlight", "#fff4de");
  const blush = material("skinBlush", "#cc8b96");
  const body = joint(root, "body", [0, 0.95, 0]);
  // Single coherent pear-shaped body: cross-sections along X with smoothly interpolated radii.
  const profile = [
    [-0.88, 0, 0],
    [-0.81, 0.26, 0.3],
    [-0.63, 0.43, 0.49],
    [-0.38, 0.54, 0.6],
    [-0.05, 0.57, 0.64],
    [0.28, 0.53, 0.58],
    [0.54, 0.42, 0.45],
    [0.72, 0.24, 0.29],
    [0.79, 0, 0],
  ];
  const bodyCurve = new T.CatmullRomCurve3(profile.map((p) => new T.Vector3(...p)));
  const pos: number[] = [],
    idx: number[] = [],
    uv: number[] = [];
  const longitudinal = 36,
    ring = 32;
  for (let i = 0; i <= longitudinal; i++) {
    const u = bodyCurve.getPoint(i / longitudinal);
    for (let j = 0; j < ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      pos.push(u.x, Math.cos(a) * Math.max(0.0001, u.y), Math.sin(a) * Math.max(0.0001, u.z));
      uv.push(i / longitudinal, j / ring);
    }
  }
  for (let i = 0; i < longitudinal; i++)
    for (let j = 0; j < ring; j++) {
      const a = i * ring + j,
        b = i * ring + ((j + 1) % ring),
        c = (i + 1) * ring + j,
        d = (i + 1) * ring + ((j + 1) % ring);
      idx.push(a, b, c, b, d, c);
    }
  const a = pos.length / 3;
  pos.push(-0.88, 0, 0, 0.79, 0, 0);
  uv.push(0, 0.5, 1, 0.5);
  for (let j = 0; j < ring; j++) {
    idx.push(
      a,
      (j + 1) % ring,
      j,
      a + 1,
      longitudinal * ring + j,
      longitudinal * ring + ((j + 1) % ring),
    );
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  part(body, "smooth_body", geo, skin);
  part(body, "soft_belly", sphere(18, 12), accent, [-0.04, -0.32, 0], [0.61, 0.268, 0.39]);
  const head = joint(root, "head", [0.86, 1.05, 0.02]);
  part(
    head,
    "sculpted_pig_head",
    ellipticLoft(
      [
        [-0.39, 0.12, 0.15, 0],
        [-0.23, 0.31, 0.34, 0],
        [-0.02, 0.377, 0.377, 0],
        [0.18, 0.323, 0.34, 0],
        [0.33, 0.229, 0.277, 0],
        [0.45, 0.173, 0.221, 0],
      ],
      24,
    ),
    skin,
    [0, 0, 0],
    [1, 1, 1],
    [0, 0, -Math.PI / 2],
  );
  part(head, "rounded_muzzle", sphere(20, 14), accent, [0.405, -0.075, 0], [0.22, 0.19, 0.24]);
  part(
    head,
    "snout_pad",
    ellipticLoft(
      [
        [0.46, 0.133, 0.175, 0],
        [0.53, 0.168, 0.204, 0],
        [0.603, 0.15, 0.198, 0],
        [0.645, 0.086, 0.165, 0],
      ],
      20,
    ),
    accent,
    [0, -0.06, 0],
    [1, 1, 1],
    [0, 0, -Math.PI / 2],
  );
  for (const z of [-0.092, 0.092]) {
    part(head, "nostril_rim", sphere(12, 8), blush, [0.611, -0.055, z], [0.021, 0.06, 0.047]);
    part(head, "nostril", sphere(12, 8), detail, [0.627, -0.055, z], [0.019, 0.043, 0.031]);
  }
  for (const side of [-1, 1]) {
    const z = side * 0.325;
    part(head, "eye", sphere(16, 12), detail, [0.16, 0.11, z], [0.065, 0.077, 0.038]);
    part(
      head,
      "eye_glint",
      sphere(10, 8),
      ivory,
      [0.18, 0.136, z + side * 0.032],
      [0.019, 0.02, 0.012],
    );
    part(
      head,
      "cheek_blush",
      sphere(16, 12),
      blush,
      [0.27, -0.075, z + side * 0.004],
      [0.09, 0.065, 0.016],
    );
    part(
      head,
      "upper_eyelid",
      fineCurve(
        [
          [0.104, 0.137, z + side * 0.019],
          [0.167, 0.178, z + side * 0.02],
          [0.218, 0.133, z + side * 0.016],
        ],
        0.012,
        8,
      ),
      skin,
    );
    part(
      head,
      "smiling_cheek_line",
      fineCurve(
        [
          [0.355, -0.162, side * 0.213],
          [0.434, -0.183, side * 0.188],
          [0.51, -0.153, side * 0.161],
        ],
        0.008,
        8,
      ),
      detail,
    );
    const ear = joint(head, `ear_${side}`, [0.005, 0.24, side * 0.24]);
    ear.rotation.x = side * 0.42;
    ear.rotation.z = -0.42;
    part(
      ear,
      "outer_ear",
      shape(
        [
          [-0.125, -0.04],
          [0.15, -0.02],
          [0.13, 0.14],
          [0.015, 0.37],
          [-0.085, 0.25],
        ],
        0.075,
        0.028,
      ),
      skin,
    );
    part(
      ear,
      "inner_ear",
      shape(
        [
          [-0.065, 0.035],
          [0.085, 0.035],
          [0.04, 0.23],
          [-0.038, 0.16],
        ],
        0.018,
        0.008,
      ),
      accent,
      [0, 0, side * 0.045],
    );
  }
  const tail = joint(root, "tail", [-0.78, 1.17, 0]);
  const tailPts: Vec3[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30,
      a = t * Math.PI * 2.35;
    const radius = 0.15 * (1 - 0.45 * t);
    tailPts.push([-0.04 - 0.16 * t, 0.025 + Math.sin(a) * radius, Math.cos(a) * radius - 0.15]);
  }
  part(
    tail,
    "curled_tail",
    taperedCurve(
      tailPts,
      tailPts.map((_, i) => ({
        width: 0.034 - (0.012 * i) / (tailPts.length - 1),
        depth: 0.034 - (0.012 * i) / (tailPts.length - 1),
      })),
      32,
      8,
    ),
    skin,
  );
  const legs: Vec3[] = [
    [-0.46, 0.39, -0.35],
    [-0.46, 0.39, 0.35],
    [0.48, 0.39, -0.35],
    [0.48, 0.39, 0.35],
  ];
  legs.forEach((p, i) => {
    const leg = joint(root, `leg_${i}`, p);
    part(
      leg,
      "tapered_leg",
      ellipticLoft(
        [
          [-0.235, 0.093, 0.092, 0],
          [-0.13, 0.115, 0.111, 0],
          [0.02, 0.139, 0.133, 0],
          [0.19, 0.137, 0.129, 0],
        ],
        16,
      ),
      skin,
    );
    for (const side of [-1, 1])
      part(
        leg,
        "rounded_cloven_toe",
        ellipticLoft(
          [
            [-0.335, 0.106, 0.052, 0],
            [-0.295, 0.111, 0.054, 0],
            [-0.205, 0.091, 0.052, 0],
          ],
          14,
        ),
        hoof,
        [0.026, 0, side * 0.06],
      );
    part(
      leg,
      "hoof_cleft",
      fineCurve(
        [
          [0.105, -0.317, 0],
          [0.128, -0.287, 0],
          [0.119, -0.237, 0],
        ],
        0.008,
        5,
      ),
      detail,
    );
  });
  return batchModel(root);
}
