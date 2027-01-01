import * as T from "three";
import { type Vec3, sphere, cone, part, joint, curve, batchModel } from "./geometry";
import { palette } from "./avatarStyle";
import { ellipticLoft, taperedCurve, fineCurve } from "./sculptGeometry";
export function unicornAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "UnicornRig";
  const m = palette(primary, secondary, "unicorn");
  const torso = part(
    g,
    "sculpted_pony_body",
    ellipticLoft(
      [
        [-0.79, 0.07, 0.12, 0],
        [-0.65, 0.28, 0.35, -0.015],
        [-0.42, 0.335, 0.415, 0],
        [-0.1, 0.3, 0.37, 0.025],
        [0.23, 0.312, 0.4, 0],
        [0.49, 0.332, 0.425, 0],
        [0.69, 0.2, 0.26, 0],
        [0.8, 0.05, 0.06, 0],
      ],
      24,
    ),
    m.primary,
    [0, 1.1, 0],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  part(
    g,
    "curved_neck",
    taperedCurve(
      [
        [0, 1.23, 0.34],
        [0, 1.49, 0.47],
        [0, 1.72, 0.64],
      ],
      [
        { width: 0.245, depth: 0.27 },
        { width: 0.205, depth: 0.22 },
        { width: 0.17, depth: 0.17 },
      ],
      12,
      16,
    ),
    m.primary,
  );
  for (const [i, p] of [
    [0, [-0.25, 0.82, 0.39]],
    [1, [0.25, 0.82, 0.39]],
    [2, [-0.25, 0.82, -0.37]],
    [3, [0.25, 0.82, -0.37]],
  ] satisfies [number, Vec3][]) {
    const leg = joint(g, ["leftArm", "rightArm", "leftLeg", "rightLeg"][i], p);
    part(
      leg,
      "anatomical_lower_leg",
      ellipticLoft(
        [
          [-0.73, 0.074, 0.084, 0.032],
          [-0.61, 0.083, 0.086, 0.013],
          [-0.46, 0.071, 0.074, 0],
          [-0.29, 0.1, 0.103, 0.015],
          [-0.13, 0.124, 0.128, 0],
          [0.07, 0.13, 0.12, 0],
        ],
        16,
      ),
      m.primary,
    );
    part(
      leg,
      "shaped_hoof",
      ellipticLoft(
        [
          [-0.8, 0.106, 0.12, 0.05],
          [-0.766, 0.109, 0.123, 0.052],
          [-0.61, 0.084, 0.087, 0.025],
        ],
        16,
      ),
      m.accent,
    );
    part(
      leg,
      "hoof_rim",
      new T.TorusGeometry(0.089, 0.008, 6, 16),
      m.accent,
      [0, -0.62, 0.026],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
  }
  // Stella's constellation-shaped coat details read from either side,
  // using tiny original low-poly shapes, no extra materials or rig joints.
  torso.updateMatrixWorld(true);
  const ray = new T.Raycaster();
  for (const sign of [-1, 1]) {
    for (const [y, z, size] of [
      [1.14, -0.18, 0.08],
      [1.24, -0.32, 0.045],
      [1.05, -0.36, 0.038],
    ]) {
      const spark = new T.Shape();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 ? size * 0.24 : size;
        if (i) spark.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else spark.moveTo(r, 0);
      }
      spark.closePath();
      const geometry = new T.ShapeGeometry(spark);
      const vertices = geometry.getAttribute("position");
      // Project each vertex onto the real sculpt, so the marks follow its
      // curved surface instead of floating above or clipping into the flank.
      for (let i = 0; i < vertices.count; i++) {
        ray.set(
          new T.Vector3(sign, y + vertices.getY(i), z - sign * vertices.getX(i)),
          new T.Vector3(-sign, 0, 0),
        );
        const hit = ray.intersectObject(torso, false)[0];
        vertices.setZ(i, hit ? Math.abs(hit.point.x) + 0.009 : 0.31);
      }
      vertices.needsUpdate = true;
      geometry.computeVertexNormals();
      part(
        g,
        "stella_constellation",
        geometry,
        m.purple,
        [0, y, z],
        [1, 1, 1],
        [0, (sign * Math.PI) / 2, 0],
      );
    }
  }
  const head = joint(g, "head", [0, 1.74, 0.65]);
  part(
    head,
    "horse_head",
    ellipticLoft(
      [
        [-0.23, 0.1, 0.12, -0.02],
        [-0.13, 0.23, 0.27, -0.015],
        [0.04, 0.255, 0.305, 0.005],
        [0.19, 0.201, 0.246, 0.05],
        [0.34, 0.169, 0.175, 0.1],
        [0.45, 0.148, 0.118, 0.123],
      ],
      22,
    ),
    m.primary,
    [0, 0, 0.015],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  part(head, "soft_muzzle", sphere(18, 12), m.cream, [0, -0.13, 0.3], [0.207, 0.162, 0.209]);
  for (const s of [-1, 1]) {
    part(head, "nostril", sphere(10, 8), m.dark, [s * 0.088, -0.076, 0.465], [0.031, 0.024, 0.016]);
    part(
      head,
      "nose_highlight",
      sphere(10, 6),
      m.pink,
      [s * 0.105, -0.095, 0.461],
      [0.02, 0.012, 0.007],
    );
    part(head, "eye_white", sphere(14, 10), m.white, [s * 0.2, 0.04, 0.132], [0.048, 0.06, 0.038]);
    part(
      head,
      "blue_iris",
      sphere(12, 10),
      m.lightblue,
      [s * 0.226, 0.048, 0.155],
      [0.031, 0.044, 0.026],
    );
    part(head, "eye", sphere(10, 8), m.black, [s * 0.236, 0.05, 0.165], [0.022, 0.032, 0.019]);
    part(head, "glint", sphere(8, 6), m.white, [s * 0.248, 0.065, 0.185], [0.011, 0.013, 0.008]);
    part(
      head,
      "upper_lid",
      fineCurve(
        [
          [s * 0.182, 0.073, 0.118],
          [s * 0.227, 0.101, 0.153],
          [s * 0.246, 0.048, 0.169],
        ],
        0.009,
        7,
      ),
      m.dark,
    );
    part(
      head,
      "pointed_ear",
      taperedCurve(
        [
          [s * 0.16, 0.18, 0.015],
          [s * 0.215, 0.29, 0.02],
          [s * 0.249, 0.425, 0.025],
        ],
        [
          { width: 0.071, depth: 0.053 },
          { width: 0.058, depth: 0.042 },
          { width: 0.005, depth: 0.009 },
        ],
        8,
        9,
      ),
      m.primary,
    );
    part(
      head,
      "ear_inner",
      taperedCurve(
        [
          [s * 0.173, 0.22, 0.056],
          [s * 0.214, 0.3, 0.063],
          [s * 0.245, 0.39, 0.04],
        ],
        [
          { width: 0.032, depth: 0.015 },
          { width: 0.028, depth: 0.016 },
          { width: 0.004, depth: 0.004 },
        ],
        7,
        7,
      ),
      m.pink,
    );
    part(
      head,
      "smile_line",
      fineCurve(
        [
          [s * 0.18, -0.157, 0.396],
          [s * 0.14, -0.192, 0.458],
          [s * 0.07, -0.2, 0.482],
        ],
        0.007,
        8,
      ),
      m.dark,
    );
  }
  part(head, "gold_horn", cone(0.086, 0.55), m.metal, [0, 0.51, 0.1], [1, 1, 1], [0.1, 0, 0]);
  const swirl: Vec3[] = [];
  for (let i = 0; i <= 30; i++) {
    const t = i / 30,
      a = t * Math.PI * 7,
      r = 0.077 * (1 - t);
    swirl.push([Math.cos(a) * r, 0.252 + 0.5 * t, 0.1 + Math.sin(a) * r]);
  }
  part(head, "horn_spiral", curve(swirl, 0.012, 26), m.cream);
  const hair = [m.pink, m.orange, m.lightblue, m.green, m.purple];
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.07;
    part(
      head,
      "flowing_mane",
      taperedCurve(
        [
          [x * 0.75, 0.25, -0.08],
          [x, 0.15, -0.22],
          [x * 1.42, -0.08, -0.24],
          [x * 1.35, -0.36, -0.22 - i * 0.02],
        ],
        [
          { width: 0.056, depth: 0.054 },
          { width: 0.086, depth: 0.062 },
          { width: 0.077, depth: 0.055 },
          { width: 0.008, depth: 0.008 },
        ],
        12,
        9,
      ),
      hair[i],
    );
    part(
      head,
      "forelock",
      taperedCurve(
        [
          [x * 0.47, 0.25, 0.02],
          [x * 0.75, 0.23, 0.08],
          [x * 1.25, 0.155, 0.14],
        ],
        [
          { width: 0.048, depth: 0.046 },
          { width: 0.054, depth: 0.034 },
          { width: 0.006, depth: 0.008 },
        ],
        7,
        7,
      ),
      hair[i],
    );
  }
  const tail = joint(g, "tail", [0, 1.24, -0.78]);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.045;
    part(
      tail,
      "flowing_tail_lock",
      taperedCurve(
        [
          [x * 0.3, 0, 0],
          [x, 0.01, -0.16],
          [x * 1.5, -0.21, -0.29],
          [x * 1.7, -0.43 - i * 0.025, -0.37],
          [x * 1.8, -0.52 - i * 0.02, -0.4],
        ],
        [
          { width: 0.055, depth: 0.048 },
          { width: 0.068, depth: 0.057 },
          { width: 0.067, depth: 0.048 },
          { width: 0.046, depth: 0.034 },
          { width: 0.005, depth: 0.008 },
        ],
        14,
        8,
      ),
      hair[i],
    );
  }
  return batchModel(g);
}
