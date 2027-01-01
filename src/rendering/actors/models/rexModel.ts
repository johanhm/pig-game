import * as T from "three";
import { sphere, cone, part, joint, batchModel } from "./geometry";
import { palette } from "./avatarStyle";
import { ellipticLoft, taperedCurve, fineCurve } from "./sculptGeometry";
export function rexAvatar(primary: string, secondary: string) {
  const g = new T.Group();
  g.name = "RexRig";
  const m = palette(primary, secondary, "trex");
  // Heavy hindquarters and a forward-leaning ribcage/neck rather than three spheres.
  part(
    g,
    "sculpted_rex_torso",
    ellipticLoft(
      [
        [0.8, 0.14, 0.23, -0.08],
        [0.92, 0.33, 0.46, -0.08],
        [1.12, 0.43, 0.58, -0.03],
        [1.35, 0.44, 0.67, 0],
        [1.6, 0.35, 0.51, 0.1],
        [1.8, 0.24, 0.31, 0.23],
        [1.97, 0.13, 0.17, 0.37],
      ],
      24,
    ),
    m.primary,
  );
  part(g, "curved_belly", sphere(18, 14), m.accent, [0, 1.22, 0.344], [0.31, 0.45, 0.32]);
  part(
    g,
    "neck",
    taperedCurve(
      [
        [0, 1.52, 0.25],
        [0, 1.72, 0.38],
        [0, 1.94, 0.56],
      ],
      [
        { width: 0.29, depth: 0.29 },
        { width: 0.25, depth: 0.26 },
        { width: 0.23, depth: 0.22 },
      ],
      12,
      16,
    ),
    m.primary,
  );
  for (const s of [-1, 1]) {
    const leg = joint(g, s < 0 ? "leftLeg" : "rightLeg", [s * 0.29, 0.94, -0.08]);
    part(
      leg,
      "muscular_thigh",
      ellipticLoft(
        [
          [-0.39, 0.1, 0.12, 0],
          [-0.26, 0.19, 0.23, 0.015],
          [-0.08, 0.215, 0.245, 0],
          [0.12, 0.184, 0.198, -0.02],
          [0.23, 0.055, 0.07, -0.03],
        ],
        18,
      ),
      m.primary,
    );
    part(
      leg,
      "bent_shin",
      taperedCurve(
        [
          [0, -0.28, 0.02],
          [0, -0.47, -0.02],
          [0, -0.67, 0.074],
        ],
        [
          { width: 0.122, depth: 0.14 },
          { width: 0.098, depth: 0.102 },
          { width: 0.082, depth: 0.088 },
        ],
        10,
        12,
      ),
      m.primary,
    );
    part(leg, "foot_pad", sphere(16, 12), m.primary, [0, -0.746, 0.11], [0.173, 0.12, 0.19]);
    for (const k of [-1, 0, 1]) {
      const x = k * 0.092;
      part(
        leg,
        "splayed_toe",
        taperedCurve(
          [
            [x * 0.65, -0.735, 0.17],
            [x, -0.752, 0.26],
            [x * 1.1, -0.756, 0.38],
          ],
          [
            { width: 0.061, depth: 0.052 },
            { width: 0.056, depth: 0.052 },
            { width: 0.028, depth: 0.028 },
          ],
          7,
          8,
        ),
        m.primary,
      );
      part(
        leg,
        "ivory_claw",
        taperedCurve(
          [
            [x * 1.1, -0.753, 0.356],
            [x * 1.13, -0.77, 0.417],
            [x * 1.15, -0.784, 0.438],
          ],
          [
            { width: 0.031, depth: 0.028 },
            { width: 0.02, depth: 0.02 },
            { width: 0.003, depth: 0.004 },
          ],
          6,
          8,
        ),
        m.cream,
      );
      part(
        leg,
        "toe_crease",
        fineCurve(
          [
            [x - 0.035, -0.711, 0.26],
            [x, -0.702, 0.277],
            [x + 0.035, -0.711, 0.26],
          ],
          0.005,
          5,
        ),
        m.dark,
      );
    }
    const arm = joint(g, s < 0 ? "leftArm" : "rightArm", [s * 0.35, 1.52, 0.38]);
    part(
      arm,
      "little_bent_arm",
      taperedCurve(
        [
          [0, 0.01, 0],
          [s * 0.036, -0.1, 0.035],
          [s * 0.019, -0.23, 0.126],
        ],
        [
          { width: 0.072, depth: 0.066 },
          { width: 0.065, depth: 0.06 },
          { width: 0.045, depth: 0.046 },
        ],
        9,
        9,
      ),
      m.primary,
    );
    for (const k of [-1, 1])
      part(
        arm,
        "tiny_claw",
        taperedCurve(
          [
            [k * 0.035 + s * 0.019, -0.22, 0.12],
            [k * 0.04 + s * 0.02, -0.28, 0.138],
            [k * 0.035 + s * 0.018, -0.302, 0.169],
          ],
          [
            { width: 0.023, depth: 0.023 },
            { width: 0.019, depth: 0.016 },
            { width: 0.003, depth: 0.003 },
          ],
          6,
          7,
        ),
        m.cream,
      );
  }
  const head = joint(g, "head", [0, 1.91, 0.54]);
  part(
    head,
    "theropod_skull",
    ellipticLoft(
      [
        [-0.27, 0.14, 0.15, -0.02],
        [-0.15, 0.29, 0.31, -0.02],
        [0.05, 0.37, 0.38, -0.045],
        [0.22, 0.342, 0.32, -0.02],
        [0.39, 0.315, 0.225, 0.02],
        [0.57, 0.295, 0.176, 0.045],
        [0.7, 0.2, 0.12, 0.045],
      ],
      22,
    ),
    m.primary,
    [0, 0.06, 0.02],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  for (const s of [-1, 1]) {
    part(
      head,
      "brow_ridge",
      taperedCurve(
        [
          [s * 0.18, 0.22, 0.07],
          [s * 0.29, 0.225, 0.2],
          [s * 0.294, 0.171, 0.35],
        ],
        [
          { width: 0.076, depth: 0.052 },
          { width: 0.08, depth: 0.055 },
          { width: 0.027, depth: 0.02 },
        ],
        9,
        8,
      ),
      m.primary,
    );
    part(
      head,
      "amber_eye",
      sphere(14, 10),
      m.orange,
      [s * 0.302, 0.128, 0.216],
      [0.067, 0.07, 0.042],
    );
    part(head, "eye", sphere(12, 10), m.black, [s * 0.338, 0.128, 0.236], [0.035, 0.051, 0.023]);
    part(head, "glint", sphere(8, 6), m.white, [s * 0.351, 0.148, 0.253], [0.015, 0.017, 0.007]);
    part(head, "nostril", sphere(10, 8), m.dark, [s * 0.195, 0.092, 0.607], [0.047, 0.027, 0.02]);
    part(
      head,
      "cheek_crease",
      fineCurve(
        [
          [s * 0.3, 0.024, 0.2],
          [s * 0.321, -0.028, 0.324],
          [s * 0.265, -0.061, 0.509],
        ],
        0.009,
        8,
      ),
      m.dark,
    );
  }
  // Separate jaw retains the public animation pivot; gums and rounded teeth
  // make the cartoon smile readable even when the mouth is nearly closed.
  const jaw = joint(head, "jaw", [0, -0.2, 0.16]);
  part(
    jaw,
    "lower_jaw",
    ellipticLoft(
      [
        [-0.12, 0.12, 0.07, 0.01],
        [0, 0.24, 0.09, 0.015],
        [0.17, 0.302, 0.11, 0.015],
        [0.38, 0.26, 0.092, 0.02],
        [0.56, 0.158, 0.068, 0.015],
      ],
      20,
    ),
    m.accent,
    [0, -0.05, 0],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  part(jaw, "mouth_interior", sphere(14, 10), m.dark, [0, 0.019, 0.19], [0.271, 0.026, 0.29]);
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const x = s * (0.25 - i * 0.012),
        z = 0.045 + i * 0.08;
      part(jaw, "rounded_lower_teeth", cone(0.026, 0.058), m.cream, [x, 0.04, z]);
      if (i < 4)
        part(
          head,
          "short_upper_teeth",
          cone(0.025, 0.062),
          m.cream,
          [x, -0.166, 0.16 + z],
          [1, 1, 1],
          [Math.PI, 0, 0],
        );
    }
  const tail = joint(g, "tail", [0, 1.37, -0.63]);
  part(
    tail,
    "anatomically_tapered_tail",
    taperedCurve(
      [
        [0, 0, 0],
        [0, -0.052, -0.27],
        [0.01, -0.14, -0.5],
        [0.04, -0.16, -0.74],
        [0.05, -0.13, -0.91],
      ],
      [
        { width: 0.237, depth: 0.234 },
        { width: 0.182, depth: 0.175 },
        { width: 0.116, depth: 0.108 },
        { width: 0.064, depth: 0.061 },
        { width: 0.009, depth: 0.011 },
      ],
      16,
      14,
    ),
    m.primary,
  );
  // Muted flank mottling, not spikes or borrowed game art.
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++)
      part(
        g,
        "flank_scale_mark",
        sphere(10, 8),
        m.accent,
        [s * (0.405 - i * 0.022), 1.46 - i * 0.073, -0.32 + i * 0.09],
        [0.025, 0.035, 0.065],
        [0, s * 0.14, s * 0.1],
      );
  // Rear-facing camera makes mottled dorsal scutes a useful silhouette
  // detail; they stay attached to the torso and are not extra joints.
  for (let i = 0; i < 6; i++)
    part(
      g,
      "dorsal_scale",
      sphere(10, 6),
      m.dark,
      [0, 1.32 + i * 0.088, -0.65 + i * 0.058],
      [0.09 - i * 0.004, 0.075, 0.032],
      [-0.3, 0, 0],
    );
  return batchModel(g);
}
