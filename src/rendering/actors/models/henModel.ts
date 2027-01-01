import * as T from "three";
import { sphere, part, joint, batchModel, type ModelMaterial, type Vec3 } from "./geometry";
import { palette } from "./avatarStyle";
import { ellipticLoft, taperedCurve, fineCurve } from "./sculptGeometry";

function feather(parent: T.Group, name: string, mat: ModelMaterial, points: Vec3[], width: number) {
  part(
    parent,
    name,
    taperedCurve(
      points,
      [
        { width: width * 0.46, depth: width * 0.25 },
        { width, depth: width * 0.36 },
        { width: width * 0.06, depth: width * 0.07 },
      ],
      7,
      7,
    ),
    mat,
  );
}
export function henAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "HenRig";
  // This sculpt's anatomy is authored facing +X. World actors face +Z;
  // rotate the rigid rig rather than changing the animation joint axes.
  g.rotation.y = -Math.PI / 2;
  const m = palette(primary, secondary, "hen");
  // Egg-shaped but coherent bird anatomy: tapered rump, fuller breast and neck.
  part(
    g,
    "feathered_body",
    ellipticLoft(
      [
        [-0.65, 0.08, 0.08, 0],
        [-0.5, 0.3, 0.34, 0],
        [-0.29, 0.43, 0.45, 0],
        [0.02, 0.48, 0.48, 0],
        [0.3, 0.43, 0.39, 0],
        [0.45, 0.31, 0.29, 0],
        [0.58, 0.08, 0.08, 0],
      ],
      24,
    ),
    m.accent,
    [0, 1.0, 0],
    [1, 1, 1],
    [0, 0, -Math.PI / 2],
  );
  part(g, "breast", sphere(18, 14), m.cream, [0.32, 0.99, 0], [0.33, 0.36, 0.33]);
  part(
    g,
    "neck",
    taperedCurve(
      [
        [0.2, 1.17, 0],
        [0.36, 1.29, 0],
        [0.48, 1.44, 0.02],
      ],
      [
        { width: 0.23, depth: 0.24 },
        { width: 0.22, depth: 0.24 },
        { width: 0.19, depth: 0.19 },
      ],
      10,
      14,
    ),
    m.accent,
  );
  for (const s of [-1, 1]) {
    const wing = joint(g, s < 0 ? "leftArm" : "rightArm", [0.04, 1.02, s * 0.35]);
    part(
      wing,
      "wing_root",
      sphere(16, 12),
      m.cream,
      [-0.1, 0.02, s * 0.066],
      [0.33, 0.22, 0.11],
      [0, 0, 0.24],
    );
    // Layer primary and covert feathers instead of four blunt capsules.
    for (let i = 0; i < 6; i++) {
      const y = 0.1 - i * 0.056;
      feather(
        wing,
        "layered_primary_feather",
        i % 2 ? m.accent : m.cream,
        [
          [0.06, y, s * 0.08],
          [-0.15, y - 0.07, s * 0.137],
          [-0.4 + i * 0.022, y - 0.09, s * 0.105],
        ],
        0.066,
      );
    }
    for (let i = 0; i < 5; i++)
      feather(
        wing,
        "wing_covert",
        m.accent,
        [
          [0.16, 0.11 - i * 0.058, s * 0.07],
          [-0.03, 0.095 - i * 0.054, s * 0.135],
          [-0.24, 0.015 - i * 0.054, s * 0.139],
        ],
        0.059,
      );
    const leg = joint(g, s < 0 ? "leftLeg" : "rightLeg", [s * 0.14, 0.53, s * 0.14]);
    part(
      leg,
      "scaled_shank",
      ellipticLoft(
        [
          [-0.44, 0.044, 0.05, 0],
          [-0.37, 0.047, 0.05, 0],
          [-0.17, 0.039, 0.043, 0],
          [-0.01, 0.058, 0.053, 0],
        ],
        12,
      ),
      m.orange,
    );
    for (let i = 0; i < 4; i++)
      part(
        leg,
        "shank_scute",
        new T.TorusGeometry(0.045, 0.005, 5, 12),
        m.primary,
        [0, -0.14 - i * 0.066, 0],
        [1, 1, 1],
        [Math.PI / 2, 0, 0],
      );
    for (const k of [-1, 0, 1]) {
      part(
        leg,
        "tapered_toe",
        taperedCurve(
          [
            [0, -0.45, k * 0.025],
            [0.09, -0.477, k * 0.055],
            [0.16, -0.477, k * 0.082],
          ],
          [
            { width: 0.029, depth: 0.025 },
            { width: 0.023, depth: 0.022 },
            { width: 0.009, depth: 0.009 },
          ],
          6,
          6,
        ),
        m.orange,
      );
      part(
        leg,
        "toe_claw",
        taperedCurve(
          [
            [0.14, -0.477, k * 0.078],
            [0.18, -0.478, k * 0.098],
          ],
          [
            { width: 0.015, depth: 0.015 },
            { width: 0.002, depth: 0.003 },
          ],
          4,
          6,
        ),
        m.cream,
      );
    }
  }
  const head = joint(g, "head", [0.48, 1.34, 0.025]);
  part(
    head,
    "head",
    ellipticLoft(
      [
        [-0.28, 0.07, 0.07, 0],
        [-0.2, 0.18, 0.18, 0],
        [-0.07, 0.27, 0.249, 0],
        [0.1, 0.27, 0.25, 0],
        [0.23, 0.2, 0.18, 0],
        [0.3, 0.04, 0.05, 0],
      ],
      20,
    ),
    m.accent,
  );
  part(
    head,
    "upper_beak",
    taperedCurve(
      [
        [0.19, -0.015, 0],
        [0.31, -0.028, 0],
        [0.45, -0.065, 0],
      ],
      [
        { width: 0.1, depth: 0.11 },
        { width: 0.071, depth: 0.075 },
        { width: 0.005, depth: 0.006 },
      ],
      8,
      10,
    ),
    m.orange,
  );
  part(
    head,
    "lower_beak",
    taperedCurve(
      [
        [0.2, -0.085, 0],
        [0.3, -0.101, 0],
        [0.43, -0.074, 0],
      ],
      [
        { width: 0.07, depth: 0.07 },
        { width: 0.049, depth: 0.051 },
        { width: 0.004, depth: 0.005 },
      ],
      7,
      10,
    ),
    m.primary,
  );
  for (const s of [-1, 1]) {
    part(
      head,
      "alert_iris",
      sphere(14, 10),
      m.primary,
      [0.105, 0.075, s * 0.229],
      [0.063, 0.068, 0.025],
    );
    part(head, "eye", sphere(12, 10), m.black, [0.117, 0.076, s * 0.25], [0.047, 0.057, 0.024]);
    part(head, "catchlight", sphere(8, 6), m.white, [0.128, 0.09, s * 0.27], [0.014, 0.016, 0.009]);
    part(head, "nostril", sphere(8, 6), m.dark, [0.3, -0.003, s * 0.057], [0.018, 0.009, 0.009]);
    part(
      head,
      "beak_seam",
      fineCurve(
        [
          [0.205, -0.07, s * 0.064],
          [0.31, -0.078, s * 0.045],
          [0.439, -0.071, s * 0.008],
        ],
        0.006,
        6,
      ),
      m.dark,
    );
    part(
      head,
      "wattle",
      taperedCurve(
        [
          [0.17, -0.155, s * 0.042],
          [0.19, -0.245, s * 0.047],
          [0.13, -0.3, s * 0.034],
        ],
        [
          { width: 0.031, depth: 0.02 },
          { width: 0.047, depth: 0.027 },
          { width: 0.008, depth: 0.009 },
        ],
        7,
        8,
      ),
      m.red,
    );
  }
  for (let i = 0; i < 4; i++) {
    const x = -0.15 + i * 0.092;
    part(
      head,
      "sculpted_comb",
      taperedCurve(
        [
          [x, 0.207, 0],
          [x - 0.025, 0.297 + 0.075 * Math.sin(i * 0.9), 0],
          [x - 0.052, 0.324 + 0.045 * Math.sin(i * 0.9), 0],
        ],
        [
          { width: 0.06, depth: 0.036 },
          { width: 0.056, depth: 0.035 },
          { width: 0.008, depth: 0.01 },
        ],
        7,
        8,
      ),
      m.red,
    );
  }
  // Contrasting hackle feathers visually bridge breast and neck.
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 3; i++)
      feather(
        g,
        "neck_hackle",
        i % 2 ? m.accent : m.cream,
        [
          [0.35 + i * 0.04, 1.38 + i * 0.035, sign * 0.18],
          [0.23 + i * 0.04, 1.25, sign * 0.236],
          [0.15 + i * 0.04, 1.14, sign * 0.27],
        ],
        0.048,
      );
  }
  const tail = joint(g, "tail", [-0.48, 1.2, 0]);
  for (let i = 0; i < 7; i++) {
    const spread = (i - 3) * 0.06;
    feather(
      tail,
      "fanned_tail_feather",
      i % 2 ? m.cream : m.accent,
      [
        [-0.03, 0.01, spread * 0.6],
        [-0.19, 0.18, spread],
        [-0.35, 0.35 - Math.abs(i - 3) * 0.028, spread * 1.22],
      ],
      0.085,
    );
  }
  return batchModel(g);
}
