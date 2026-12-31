import * as T from "three";
import { type AvatarPalette, type AvatarStyle } from "./avatarStyle";
import {
  part,
  sphere,
  box,
  curve,
  cylinder,
  type ShapePoint,
  type Vec3,
  type ModelMaterial,
} from "./geometry";
import { ellipticLoft, fineCurve } from "./sculptGeometry";

function panel(
  root: T.Group,
  name: string,
  outline: ShapePoint[],
  mat: ModelMaterial,
  z: number,
  depth = 0.038,
) {
  const path = new T.Shape();
  outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  const geometry = new T.ExtrudeGeometry(path, {
    depth: depth - 0.012,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    steps: 1,
    curveSegments: 2,
  });
  geometry.translate(0, 0, -depth / 2 + 0.006);
  return part(root, name, geometry, mat, [0, 0, z]);
}
function seam(root: T.Group, name: string, pts: Vec3[], mat: ModelMaterial, r = 0.009) {
  return part(root, name, fineCurve(pts, r, 6), mat);
}
function button(root: T.Group, m: AvatarPalette, x: number, y: number, z: number) {
  part(root, "brass_button", sphere(10, 6), m.metal, [x, y, z], [0.026, 0.028, 0.012]);
}
function pocket(root: T.Group, m: AvatarPalette, x: number, y: number, z: number, wide = 0.16) {
  const s = wide / 2;
  panel(
    root,
    "pocket_bag",
    [
      [x - s, y + 0.08],
      [x + s, y + 0.08],
      [x + s * 0.93, y - 0.055],
      [x, y - 0.095],
      [x - s * 0.93, y - 0.055],
    ],
    m.primary,
    z,
    0.034,
  );
  panel(
    root,
    "pocket_flap",
    [
      [x - s - 0.015, y + 0.09],
      [x + s + 0.015, y + 0.09],
      [x + s, y + 0.026],
      [x, y + 0.003],
      [x - s, y + 0.026],
    ],
    m.accent,
    z + 0.012,
    0.033,
  );
  seam(
    root,
    "pocket_stitch",
    [
      [x - s + 0.015, y - 0.025, z + 0.028],
      [x - s + 0.022, y - 0.05, z + 0.028],
      [x, y - 0.08, z + 0.028],
      [x + s - 0.022, y - 0.05, z + 0.028],
    ],
    m.dark,
    0.0055,
  );
}
function belt(root: T.Group, m: AvatarPalette) {
  part(
    root,
    "waist_belt",
    ellipticLoft(
      [
        [1.11, 0.293, 0.224, 0],
        [1.18, 0.295, 0.226, 0],
      ],
      20,
    ),
    m.sole,
  );
  panel(
    root,
    "belt_buckle",
    [
      [-0.065, 1.1],
      [0.065, 1.1],
      [0.065, 1.187],
      [-0.065, 1.187],
    ],
    m.metal,
    0.234,
    0.026,
  );
  panel(
    root,
    "buckle_inner",
    [
      [-0.035, 1.12],
      [0.037, 1.12],
      [0.037, 1.166],
      [-0.035, 1.166],
    ],
    m.sole,
    0.25,
    0.016,
  );
}
function jacketLapel(root: T.Group, m: AvatarPalette) {
  for (const s of [-1, 1]) {
    panel(
      root,
      "folded_lapel",
      [
        [s * 0.09, 2.035],
        [s * 0.264, 1.965],
        [s * 0.188, 1.82],
        [s * 0.228, 1.786],
        [s * 0.068, 1.55],
      ],
      m.accent,
      0.276,
      0.05,
    );
    seam(
      root,
      "lapel_piping",
      [
        [s * 0.09, 2.03, 0.298],
        [s * 0.252, 1.956, 0.296],
        [s * 0.186, 1.82, 0.294],
        [s * 0.068, 1.55, 0.29],
      ],
      m.cream,
      0.006,
    );
  }
  panel(
    root,
    "shirt_placket",
    [
      [-0.055, 1.58],
      [0.055, 1.58],
      [0.067, 2.045],
      [-0.067, 2.045],
    ],
    m.cream,
    0.285,
    0.028,
  );
  for (const y of [1.32, 1.53, 1.74]) button(root, m, 0, y, 0.315);
}
function apron(root: T.Group, m: AvatarPalette) {
  panel(
    root,
    "tailored_apron",
    [
      [-0.208, 1.87],
      [0.208, 1.87],
      [0.225, 1.5],
      [0.29, 1.06],
      [0.2, 1.018],
      [-0.2, 1.018],
      [-0.29, 1.06],
      [-0.225, 1.5],
    ],
    m.accent,
    0.245,
    0.052,
  );
  for (const s of [-1, 1]) {
    seam(
      root,
      "apron_piping",
      [
        [s * 0.193, 1.84, 0.273],
        [s * 0.21, 1.48, 0.275],
        [s * 0.263, 1.075, 0.273],
      ],
      m.cream,
      0.009,
    );
    panel(
      root,
      "apron_strap",
      [
        [s * 0.13, 1.84],
        [s * 0.19, 1.84],
        [s * 0.23, 2.02],
        [s * 0.167, 2.02],
      ],
      m.accent,
      0.212,
      0.038,
    );
    seam(
      root,
      "apron_fold",
      [
        [s * 0.07, 1.53, 0.276],
        [s * 0.09, 1.28, 0.281],
        [s * 0.13, 1.07, 0.277],
      ],
      m.cream,
      0.0055,
    );
  }
  panel(
    root,
    "apron_double_pocket",
    [
      [-0.17, 1.42],
      [0.17, 1.42],
      [0.163, 1.23],
      [-0.163, 1.23],
    ],
    m.cream,
    0.276,
    0.038,
  );
  seam(
    root,
    "apron_pocket_divider",
    [
      [0, 1.425, 0.3],
      [0, 1.245, 0.3],
    ],
    m.accent,
    0.007,
  );
  part(root, "apron_back_tie", sphere(12, 8), m.accent, [0, 1.36, -0.246], [0.086, 0.041, 0.028]);
  for (const s of [-1, 1])
    part(
      root,
      "apron_tie_loop",
      curve(
        [
          [0, 1.36, -0.25],
          [s * 0.12, 1.395, -0.29],
          [s * 0.135, 1.325, -0.255],
          [0, 1.36, -0.25],
        ],
        0.017,
        10,
      ),
      m.accent,
    );
}
function bib(root: T.Group, m: AvatarPalette) {
  panel(
    root,
    "bib_overalls",
    [
      [-0.215, 1.09],
      [0.215, 1.09],
      [0.21, 1.68],
      [0.14, 1.82],
      [-0.14, 1.82],
      [-0.21, 1.68],
    ],
    m.dark,
    0.242,
    0.043,
  );
  panel(
    root,
    "bib_tool_pocket",
    [
      [-0.12, 1.56],
      [0.12, 1.56],
      [0.11, 1.38],
      [0, 1.34],
      [-0.11, 1.38],
    ],
    m.primary,
    0.273,
    0.033,
  );
  for (const s of [-1, 1]) {
    seam(
      root,
      "suspender_strap",
      [
        [s * 0.16, 1.41, 0.275],
        [s * 0.18, 1.76, 0.268],
        [s * 0.2, 1.99, 0.217],
        [s * 0.19, 1.94, -0.13],
        [s * 0.15, 1.64, -0.22],
      ],
      m.accent,
      0.035,
    );
    panel(
      root,
      "suspender_buckle",
      [
        [s * 0.18 - 0.043, 1.65],
        [s * 0.18 + 0.043, 1.65],
        [s * 0.18 + 0.043, 1.73],
        [s * 0.18 - 0.043, 1.73],
      ],
      m.metal,
      0.305,
      0.028,
    );
  }
}
function scarf(root: T.Group, m: AvatarPalette) {
  part(
    root,
    "folded_scarf",
    ellipticLoft(
      [
        [2.05, 0.2, 0.16, 0],
        [2.12, 0.22, 0.186, 0.011],
        [2.19, 0.176, 0.163, 0],
      ],
      20,
    ),
    m.accent,
  );
  part(root, "scarf_knot", sphere(12, 8), m.accent, [0.09, 2.067, 0.181], [0.083, 0.062, 0.06]);
  panel(
    root,
    "scarf_drape",
    [
      [0.055, 2.059],
      [0.16, 2.035],
      [0.15, 1.69],
      [0.034, 1.72],
    ],
    m.accent,
    0.285,
    0.062,
  );
  seam(
    root,
    "scarf_end_seam",
    [
      [0.04, 1.738, 0.322],
      [0.096, 1.716, 0.325],
      [0.149, 1.701, 0.321],
    ],
    m.cream,
    0.008,
  );
  for (let i = 0; i < 5; i++)
    seam(
      root,
      "scarf_fringe",
      [
        [0.043 + i * 0.026, 1.72 - i * 0.006, 0.309],
        [0.039 + i * 0.028, 1.668 - i * 0.006, 0.309],
      ],
      m.accent,
      0.008,
    );
}
function strap(root: T.Group, m: AvatarPalette) {
  seam(
    root,
    "canvas_shoulder_strap",
    [
      [-0.23, 1.995, 0.205],
      [-0.13, 1.76, 0.257],
      [0.06, 1.49, 0.258],
      [0.27, 1.22, 0.19],
    ],
    m.sole,
    0.035,
  );
  panel(
    root,
    "strap_buckle",
    [
      [-0.11, 1.67],
      [-0.035, 1.62],
      [-0.075, 1.56],
      [-0.15, 1.61],
    ],
    m.metal,
    0.278,
    0.023,
  );
  part(root, "canvas_satchel", box(0.22, 0.25, 0.2, 0.038), m.sole, [0.29, 1.18, 0.04]);
  panel(
    root,
    "satchel_flap",
    [
      [0.19, 1.28],
      [0.39, 1.28],
      [0.37, 1.2],
      [0.29, 1.17],
      [0.21, 1.2],
    ],
    m.accent,
    0.15,
    0.035,
  );
}
export function humanWardrobe(root: T.Group, m: AvatarPalette, style: AvatarStyle) {
  const fitted = style.wardrobe === "tailored" || style.wardrobe === "adventure",
    full = style.wardrobe === "dairy" || style.wardrobe === "kiosk" || style.wardrobe === "baker",
    broad = style.face === "square" || style.wardrobe === "dairy" || style.wardrobe === "baker";
  part(
    root,
    "tailored_torso",
    ellipticLoft(
      [
        [0.99, 0.247, 0.184, 0],
        [1.08, 0.292, 0.205, 0],
        [1.21, 0.285, 0.21, 0],
        [1.43, fitted ? 0.237 : full ? 0.306 : 0.275, full ? 0.248 : 0.227, 0],
        [1.68, 0.301, 0.24, 0.006],
        [1.86, broad ? 0.373 : 0.349, 0.221, 0],
        [1.96, 0.331, 0.197, 0],
        [2.051, 0.2, 0.158, 0],
        [2.1, 0.13, 0.115, 0],
      ],
      24,
    ),
    m.primary,
  );
  part(
    root,
    "hip_trousers",
    ellipticLoft(
      [
        [0.96, 0.277, 0.189, 0],
        [1.06, 0.299, 0.202, 0],
        [1.17, 0.251, 0.186, 0],
      ],
      20,
    ),
    m.dark,
  );
  // Tailored back yoke/seams remain visible from a third-person camera.
  for (const s of [-1, 1]) {
    seam(
      root,
      "back_yoke",
      [
        [0, 1.91, -0.205],
        [s * 0.17, 1.84, -0.215],
        [s * 0.321, 1.78, -0.133],
      ],
      m.accent,
      0.009,
    );
    seam(
      root,
      "back_side_seam",
      [
        [s * 0.18, 1.81, -0.185],
        [s * 0.226, 1.47, -0.145],
        [s * 0.205, 1.14, -0.143],
      ],
      m.dark,
      0.0055,
    );
  }
  if (style.apron) apron(root, m);
  else if (style.suspenders) bib(root, m);
  else if (style.wardrobe === "sailor") {
    panel(
      root,
      "naval_collar",
      [
        [-0.3, 1.99],
        [0.3, 1.99],
        [0.13, 1.77],
        [0, 1.68],
        [-0.13, 1.77],
      ],
      m.cream,
      0.219,
      0.045,
    );
    for (const s of [-1, 1]) {
      seam(
        root,
        "naval_stripe",
        [
          [s * 0.27, 1.973, 0.246],
          [s * 0.12, 1.79, 0.245],
          [s * 0.035, 1.72, 0.25],
        ],
        m.accent,
        0.011,
      );
      for (const y of [1.39, 1.58, 1.77]) button(root, m, s * 0.09, y, 0.262);
    }
  } else if (style.bowtie) {
    panel(
      root,
      "waistcoat",
      [
        [-0.19, 1.99],
        [0.19, 1.99],
        [0.19, 1.25],
        [0.1, 1.195],
        [0, 1.25],
        [-0.1, 1.195],
        [-0.19, 1.25],
      ],
      m.accent,
      0.235,
      0.048,
    );
    for (const s of [-1, 1])
      panel(
        root,
        "bowtie",
        [
          [0, 1.99],
          [s * 0.18, 2.065],
          [s * 0.16, 1.942],
          [0, 1.983],
        ],
        m.cream,
        0.277,
        0.036,
      );
    part(root, "bowtie_knot", sphere(12, 8), m.metal, [0, 1.992, 0.303], [0.045, 0.039, 0.023]);
    for (const y of [1.37, 1.58, 1.77]) button(root, m, 0, y, 0.28);
  } else if (style.wardrobe === "lantern" || style.wardrobe === "signal") {
    panel(
      root,
      "raincoat_zip",
      [
        [-0.032, 1.13],
        [0.032, 1.13],
        [0.032, 2.03],
        [-0.032, 2.03],
      ],
      m.dark,
      0.245,
      0.029,
    );
    seam(
      root,
      "zip_teeth",
      [
        [0, 1.15, 0.298],
        [0, 1.97, 0.298],
      ],
      m.metal,
      0.008,
    );
    pocket(root, m, -0.17, 1.45, 0.19, 0.15);
    pocket(root, m, 0.17, 1.45, 0.19, 0.15);
  } else {
    jacketLapel(root, m);
    pocket(root, m, -0.19, 1.4, 0.222);
    pocket(root, m, 0.19, 1.4, 0.222);
    if (style.wardrobe === "work" || style.wardrobe === "rake")
      pocket(root, m, 0.18, 1.78, 0.218, 0.13);
  }
  if (
    style.wardrobe === "work" ||
    style.wardrobe === "rake" ||
    style.wardrobe === "tailored" ||
    style.wardrobe === "overalls"
  )
    belt(root, m);
  if (style.wardrobe === "work") {
    part(root, "thermos", cylinder(0.064, 0.061, 0.23), m.sole, [-0.29, 1.24, 0.12]);
    part(root, "thermos_cap", cylinder(0.071, 0.064, 0.043), m.metal, [-0.29, 1.373, 0.12]);
  }
  if (style.wardrobe === "tailored") {
    part(
      root,
      "field_notebook",
      box(0.14, 0.2, 0.038, 0.012),
      m.cream,
      [-0.22, 1.59, 0.204],
      [1, 1, 1],
      [0, 0, -0.12],
    );
    seam(
      root,
      "notebook_band",
      [
        [-0.284, 1.59, 0.23],
        [-0.15, 1.57, 0.23],
      ],
      m.dark,
      0.01,
    );
  }
  if (style.wardrobe === "adventure" || style.wardrobe === "signal") strap(root, m);
  if (style.wardrobe === "dairy" || style.wardrobe === "kiosk" || style.wardrobe === "baker") {
    panel(
      root,
      "name_badge",
      [
        [-0.2, 1.84],
        [-0.09, 1.84],
        [-0.09, 1.78],
        [-0.2, 1.78],
      ],
      m.metal,
      0.293,
      0.022,
    );
    seam(
      root,
      "badge_rule",
      [
        [-0.178, 1.81, 0.306],
        [-0.111, 1.81, 0.306],
      ],
      m.sole,
      0.005,
    );
  }
  if (style.scarf) scarf(root, m);
}
