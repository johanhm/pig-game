import * as T from "three";
import { sphere, part, joint, curve, cylinder, type Vec3 } from "./geometry";
import { palette, type AvatarStyle, type AvatarPalette } from "./avatarStyle";
import { ellipticLoft, taperedCurve, fineCurve } from "./sculptGeometry";
import { humanFace } from "./humanFace";
import { humanWardrobe } from "./humanWardrobe";
import { batchModel } from "./geometry";

function boot(leg: T.Group, m: AvatarPalette) {
  // A shaped heel, ankle shaft, rounded toe and layered tread replace block feet.
  part(
    leg,
    "boot_shaft",
    ellipticLoft(
      [
        [-0.885, 0.122, 0.136, 0.045],
        [-0.79, 0.126, 0.133, 0.035],
        [-0.68, 0.117, 0.127, 0.005],
        [-0.61, 0.12, 0.128, 0],
      ],
      16,
    ),
    m.sole,
  );
  part(leg, "contoured_toe", sphere(18, 10), m.sole, [0, -0.855, 0.128], [0.137, 0.113, 0.215]);
  part(
    leg,
    "welt_sole",
    ellipticLoft(
      [
        [-0.991, 0.142, 0.222, 0.103],
        [-0.953, 0.148, 0.23, 0.103],
        [-0.925, 0.143, 0.225, 0.103],
      ],
      18,
    ),
    m.dark,
  );
  part(
    leg,
    "boot_top_band",
    new T.TorusGeometry(0.117, 0.012, 6, 16),
    m.dark,
    [0, -0.611, 0],
    [1, 1.04, 1],
    [Math.PI / 2, 0, 0],
  );
  part(
    leg,
    "heel_seam",
    curve(
      [
        [-0.1, -0.83, -0.06],
        [0, -0.88, -0.096],
        [0.1, -0.83, -0.06],
      ],
      0.008,
      8,
    ),
    m.dark,
  );
  for (let k = 0; k < 3; k++) {
    const y = -0.77 + k * 0.057,
      z = 0.136 - k * 0.008;
    for (const s of [-1, 1])
      part(
        leg,
        "boot_lace",
        fineCurve(
          [
            [s * 0.071, y, z],
            [0, y + 0.021, z + 0.017],
            [-s * 0.066, y + 0.034, z - 0.007],
          ],
          0.008,
          4,
        ),
        m.dark,
      );
  }
}
function hand(arm: T.Group, m: AvatarPalette, s: number) {
  part(
    arm,
    "palm",
    ellipticLoft(
      [
        [-0.74, 0.043, 0.039, 0.016],
        [-0.69, 0.084, 0.057, 0.015],
        [-0.61, 0.087, 0.063, 0.008],
        [-0.55, 0.062, 0.052, 0.006],
      ],
      14,
    ),
    m.skin,
    [s * 0.059, 0, 0],
  );
  for (let i = 0; i < 4; i++) {
    const x = s * 0.059 + (i - 1.5) * 0.043,
      y = -0.71 - Math.sin(i * 0.8) * 0.015;
    part(
      arm,
      "relaxed_finger",
      taperedCurve(
        [
          [x, y, 0.019],
          [x, y - 0.045, 0.029],
          [x + s * 0.006, y - 0.084, 0.05],
        ],
        [
          { width: 0.026, depth: 0.022 },
          { width: 0.024, depth: 0.023 },
          { width: 0.013, depth: 0.012 },
        ],
        5,
        6,
      ),
      m.skin,
    );
  }
  const thumbX = -s * 0.004;
  const points: Vec3[] = [
    [thumbX, -0.617, 0.037],
    [thumbX - s * 0.033, -0.655, 0.065],
    [thumbX - s * 0.017, -0.696, 0.084],
  ];
  part(
    arm,
    "opposed_thumb",
    taperedCurve(
      points,
      [
        { width: 0.039, depth: 0.03 },
        { width: 0.031, depth: 0.025 },
        { width: 0.019, depth: 0.016 },
      ],
      7,
      8,
    ),
    m.skin,
  );
}
export function humanAvatar(primary: string, secondary: string, style: AvatarStyle = {}) {
  const root = new T.Group();
  root.name = "AvatarRig";
  const m = palette(primary, secondary, "human", style);
  for (const s of [-1, 1]) {
    const leg = joint(root, s < 0 ? "leftLeg" : "rightLeg", [s * 0.172, 1.0, 0]);
    part(
      leg,
      "shaped_trouser_leg",
      ellipticLoft(
        [
          [-0.69, 0.108, 0.12, 0],
          [-0.57, 0.105, 0.112, 0],
          [-0.41, 0.12, 0.125, 0.01],
          [-0.28, 0.125, 0.135, 0],
          [-0.13, 0.14, 0.145, -0.005],
          [0.065, 0.145, 0.143, -0.005],
        ],
        16,
      ),
      m.dark,
    );
    // Cloth fold relief and visible side seam on tailored trousers.
    part(
      leg,
      "trouser_side_seam",
      curve(
        [
          [s * 0.118, -0.58, 0.015],
          [s * 0.127, -0.35, 0.025],
          [s * 0.145, -0.09, 0.006],
        ],
        0.008,
        10,
      ),
      m.sole,
    );
    part(
      leg,
      "knee_fold",
      curve(
        [
          [-0.075, -0.37, 0.102],
          [0, -0.39, 0.127],
          [0.075, -0.36, 0.096],
        ],
        0.009,
        8,
      ),
      m.sole,
    );
    boot(leg, m);
  }
  humanWardrobe(root, m, style);
  for (const s of [-1, 1]) {
    const arm = joint(root, s < 0 ? "leftArm" : "rightArm", [s * 0.42, 1.82, 0]);
    part(
      arm,
      "tailored_sleeve",
      ellipticLoft(
        [
          [-0.55, 0.092, 0.093, 0.003],
          [-0.46, 0.105, 0.104, 0],
          [-0.33, 0.115, 0.113, 0],
          [-0.17, 0.129, 0.125, 0],
          [-0.045, 0.145, 0.134, 0],
          [0.065, 0.115, 0.105, 0],
          [0.13, 0.045, 0.045, 0],
        ],
        16,
      ),
      m.primary,
      [s * 0.025, 0, 0],
      [1, 1, 1],
      [0, 0, s * 0.08],
    );
    part(
      arm,
      "buttoned_cuff",
      ellipticLoft(
        [
          [-0.58, 0.096, 0.095, 0.006],
          [-0.53, 0.104, 0.104, 0.007],
        ],
        14,
      ),
      m.accent,
      [s * 0.052, 0, 0],
    );
    part(
      arm,
      "sleeve_fold",
      curve(
        [
          [s * 0.044 - 0.065, -0.29, 0.081],
          [s * 0.045, -0.31, 0.113],
          [s * 0.052 + 0.065, -0.28, 0.08],
        ],
        0.007,
        8,
      ),
      m.accent,
    );
    hand(arm, m, s);
  }
  part(root, "neck", cylinder(0.102, 0.12, 0.23), m.skin, [0, 2.165, 0]);
  const head = joint(root, "head", [0, 2.54, 0.02]);
  humanFace(head, m, style);
  root.scale.x = style.width ?? 1;
  return batchModel(root);
}
