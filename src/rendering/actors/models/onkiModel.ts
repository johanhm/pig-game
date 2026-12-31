import * as T from "three";
import {
  type Vec3,
  material,
  sphere,
  box,
  capsule,
  shape,
  part,
  joint,
  curve,
  batchModel,
} from "./geometry";
export function createOnkiModel() {
  const root = new T.Group();
  root.name = "OnkiRig";
  const skin = material("skin", "#e4a7ac");
  const accent = material("accent", "#f5c9cb");
  const hoof = material("hoof", "#8a6556");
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
    idx: number[] = [];
  const longitudinal = 36,
    ring = 32;
  for (let i = 0; i <= longitudinal; i++) {
    const u = bodyCurve.getPoint(i / longitudinal);
    for (let j = 0; j < ring; j++) {
      const a = (j / ring) * Math.PI * 2;
      pos.push(u.x, Math.cos(a) * Math.max(0.0001, u.y), Math.sin(a) * Math.max(0.0001, u.z));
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
  geo.setIndex(idx);
  geo.computeVertexNormals();
  part(body, "smooth_body", geo, skin);
  const head = joint(root, "head", [0.86, 1.05, 0.02]);
  part(head, "head_shape", sphere(), skin, [0, 0, 0], [0.44, 0.38, 0.38]);
  part(head, "cheeks", sphere(), skin, [0.18, -0.07, 0], [0.31, 0.27, 0.34]);
  part(head, "muzzle", sphere(), accent, [0.405, -0.075, 0], [0.22, 0.19, 0.24]);
  part(head, "snout_pad", sphere(), accent, [0.525, -0.06, 0], [0.11, 0.16, 0.205]);
  for (const z of [-0.092, 0.092])
    part(head, "nostril", sphere(12, 10), detail, [0.613, -0.055, z], [0.032, 0.05, 0.04]);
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
  part(tail, "curled_tail", curve(tailPts, 0.033, 32), skin);
  const legs: Vec3[] = [
    [-0.46, 0.39, -0.35],
    [-0.46, 0.39, 0.35],
    [0.48, 0.39, -0.35],
    [0.48, 0.39, 0.35],
  ];
  legs.forEach((p, i) => {
    const leg = joint(root, `leg_${i}`, p);
    part(leg, "leg_skin", capsule(0.13, 0.25), skin, [0, -0.04, 0]);
    part(leg, "cloven_hoof", box(0.22, 0.15, 0.23, 0.04), hoof, [0.026, -0.26, 0]);
    part(leg, "hoof_cleft", box(0.013, 0.085, 0.013, 0.003), detail, [0.138, -0.27, 0]);
  });
  return batchModel(root);
}
