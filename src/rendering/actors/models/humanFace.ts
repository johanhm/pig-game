import * as T from "three";
import { type AvatarPalette, type AvatarStyle, type HatStyle } from "./avatarStyle";
import { material, sphere, part, curve, type Vec3 } from "./geometry";
import { ellipticLoft, taperedCurve, type EllipticRing } from "./sculptGeometry";
import { surfaceMaterial } from "./characterSurface";
import { cozyExplorerFace } from "./cozyExplorerFace";

function faceProfile(style: AvatarStyle): EllipticRing[] {
  const jaw =
    style.face === "square"
      ? 1.12
      : style.face === "round"
        ? 1.08
        : style.face === "long"
          ? 0.88
          : style.face === "weathered"
            ? 0.98
            : 0.95;
  const cheek = style.face === "round" ? 1.03 : style.face === "long" ? 0.91 : 1;
  return [
    [-0.338, 0.035, 0.045, 0.02],
    [-0.31, 0.13 * jaw, 0.13, 0.025],
    [-0.255, 0.218 * jaw, 0.19, 0.024],
    [-0.17, 0.277 * jaw, 0.24, 0.018],
    [-0.08, 0.315 * cheek, 0.271, 0.006],
    [0.03, 0.326 * cheek, 0.279, -0.003],
    [0.125, 0.311 * cheek, 0.274, -0.018],
    [0.22, 0.276, 0.249, -0.025],
    [0.3, 0.19, 0.19, -0.035],
    [0.345, 0.035, 0.04, -0.03],
  ];
}
function irisGeometry(): T.BufferGeometry {
  const g = new T.RingGeometry(0.012, 0.036, 30, 1);
  const pos = g.getAttribute("position"),
    colors: number[] = [];
  const rainbow = ["#e85885", "#f29a45", "#f5d86b", "#7bcf8d", "#55b6da", "#8c78db"].map(
    (hex) => new T.Color(hex),
  );
  for (let i = 0; i < pos.count; i++) {
    const a =
        (((Math.atan2(pos.getY(i), pos.getX(i)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) *
        rainbow.length,
      k = Math.floor(a),
      t = a - k;
    const c = rainbow[k].clone().lerp(rainbow[(k + 1) % rainbow.length], t);
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return g;
}
function facialFeatures(head: T.Group, m: AvatarPalette, style: AvatarStyle) {
  part(head, "sculpted_face", ellipticLoft(faceProfile(style), 24), m.skin);
  const age = style.face === "weathered",
    round = style.face === "round";
  const rainbowMat = style.rainbow
    ? new T.MeshStandardMaterial({
        name: "rainbow-iris",
        vertexColors: true,
        color: "#ffffff",
        roughness: 0.43,
      })
    : undefined;
  // Cheekbones, bridge, tip and nostrils are a continuous sculpt, not a dot nose.
  const noseWidth = style.face === "square" ? 0.064 : round ? 0.061 : 0.049;
  part(
    head,
    "sculpted_nose",
    ellipticLoft(
      [
        [-0.072, noseWidth * 0.65, 0.026, 0.29],
        [-0.037, noseWidth, 0.056, 0.303],
        [0.004, noseWidth * 0.92, 0.062, 0.293],
        [0.059, noseWidth * 0.57, 0.035, 0.271],
        [0.113, 0.016, 0.018, 0.256],
      ],
      14,
    ),
    m.skin,
  );
  for (const s of [-1, 1]) {
    part(
      head,
      "nostril",
      sphere(10, 6),
      m.dark,
      [s * noseWidth * 0.52, -0.049, 0.336],
      [0.018, 0.01, 0.009],
    );
    const ear = part(
      head,
      "ear",
      sphere(14, 10),
      m.skin,
      [s * 0.304, -0.018, 0.01],
      [0.069, 0.093, 0.055],
      [0, s * 0.14, s * -0.12],
    );
    ear.rotation.z = s * -0.12;
    part(head, "concha", sphere(12, 8), m.blush, [s * 0.321, -0.012, 0.051], [0.038, 0.057, 0.014]);
    part(
      head,
      "ear_helix",
      curve(
        [
          [s * 0.315, 0.054, 0.049],
          [s * 0.346, 0.034, 0.057],
          [s * 0.344, -0.025, 0.064],
          [s * 0.319, -0.065, 0.048],
        ],
        0.01,
        8,
      ),
      m.skin,
    );
    const ex = s * 0.112,
      ey = style.face === "long" ? 0.068 : 0.06,
      ez = 0.258;
    part(
      head,
      "eye_white",
      sphere(16, 12),
      m.white,
      [ex, ey, ez],
      [0.063, style.face === "long" ? 0.047 : 0.055, 0.035],
    );
    if (rainbowMat) {
      part(head, "rainbow_iris", irisGeometry(), rainbowMat, [ex, ey, ez + 0.035]);
    } else
      part(
        head,
        "colored_iris",
        sphere(12, 8),
        m.iris,
        [ex, ey, ez + 0.027],
        [0.038, 0.038, 0.019],
      );
    part(head, "pupil", sphere(12, 8), m.black, [ex, ey, ez + 0.044], [0.021, 0.025, 0.013]);
    part(
      head,
      "catchlight",
      sphere(8, 6),
      m.white,
      [ex - 0.01, ey + 0.016, ez + 0.056],
      [0.012, 0.013, 0.007],
    );
    // Sculpted upper eyelid and tapered brow give the faces actual expression.
    part(
      head,
      "upper_lid",
      curve(
        [
          [ex - 0.064, ey + 0.008, ez + 0.021],
          [ex - 0.035, ey + 0.039, ez + 0.036],
          [ex + 0.01, ey + 0.047, ez + 0.036],
          [ex + 0.061, ey + 0.008, ez + 0.018],
        ],
        0.012,
        8,
      ),
      m.skin,
    );
    part(
      head,
      "lower_lid",
      curve(
        [
          [ex - 0.057, ey - 0.006, ez + 0.018],
          [ex, ey - 0.038, ez + 0.038],
          [ex + 0.057, ey - 0.006, ez + 0.018],
        ],
        0.008,
        6,
      ),
      m.blush,
    );
    part(
      head,
      "eyebrow",
      taperedCurve(
        [
          [ex - 0.071, ey + 0.083, ez + 0.008],
          [ex - 0.028, ey + 0.1 + (age ? 0.005 : 0), ez + 0.005],
          [ex + 0.028, ey + 0.092, ez + 0.002],
          [ex + 0.069, ey + 0.072, ez - 0.004],
        ],
        [
          { width: 0.006, depth: 0.006 },
          { width: 0.022, depth: 0.012 },
          { width: 0.017, depth: 0.009 },
          { width: 0.005, depth: 0.004 },
        ],
        8,
        6,
      ),
      m.hair,
    );
    // Soft cheek shape and subtle laugh crease (older characters only).
    part(
      head,
      "cheek_tint",
      sphere(12, 8),
      m.blush,
      [s * 0.197, -0.074, 0.224],
      [0.062, 0.029, 0.012],
    );
    if (age) {
      part(
        head,
        "smile_line",
        curve(
          [
            [s * 0.063, -0.075, 0.302],
            [s * 0.107, -0.11, 0.276],
            [s * 0.128, -0.15, 0.249],
          ],
          0.0048,
          6,
        ),
        m.blush,
      );
      part(
        head,
        "eye_crease",
        curve(
          [
            [s * 0.161, 0.036, 0.254],
            [s * 0.182, 0.018, 0.245],
            [s * 0.194, 0.004, 0.227],
          ],
          0.0045,
          6,
        ),
        m.blush,
      );
    }
  }
  const mouth = style.face === "long" ? 0.087 : style.face === "round" ? 0.113 : 0.1;
  part(head, "lower_lip", sphere(12, 8), m.blush, [0, -0.153, 0.268], [mouth * 0.72, 0.024, 0.021]);
  part(
    head,
    "smile",
    curve(
      [
        [-mouth, -0.127, 0.245],
        [-mouth * 0.45, -0.151, 0.281],
        [mouth * 0.45, -0.151, 0.281],
        [mouth, -0.127, 0.245],
      ],
      0.0095,
      12,
    ),
    m.dark,
  );
  if (style.moustache)
    for (const s of [-1, 1]) {
      part(
        head,
        "curled_moustache",
        taperedCurve(
          [
            [s * 0.01, -0.083, 0.326],
            [s * 0.047, -0.09, 0.317],
            [s * 0.082, -0.113, 0.293],
            [s * 0.117, -0.098, 0.275],
          ],
          [
            { width: 0.013, depth: 0.009 },
            { width: 0.031, depth: 0.017 },
            { width: 0.025, depth: 0.013 },
            { width: 0.004, depth: 0.004 },
          ],
          8,
          6,
        ),
        m.hair,
      );
    }
  if (style.star) {
    const star = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5,
        r = i % 2 ? 0.027 : 0.067;
      if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.closePath();
    part(
      head,
      "forehead_star",
      new T.ExtrudeGeometry(star, {
        depth: 0.014,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 1,
      }),
      m.metal,
      [0, 0.211, 0.267],
    );
  }
}
function sculptedHair(head: T.Group, m: AvatarPalette, style: AvatarStyle) {
  if (style.hair === "long" || style.hair === "swept") {
    const long = style.hair === "long";
    part(head, "hair_cap", sphere(20, 14), m.hair, [0, 0.115, -0.09], [0.344, 0.3, 0.275]);
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = s * (0.17 + i * 0.055),
          tail = long ? -0.63 + i * 0.075 : -0.43 + i * 0.065;
        const p: Vec3[] = [
          [x * 0.65, 0.23, -0.07],
          [x, 0.035, -0.115 + i * 0.035],
          [x * 1.03, -0.25, -0.11 + i * 0.045],
          [x * (0.85 + i * 0.045), tail, -0.015 + i * 0.055],
        ];
        part(
          head,
          "sculpted_hair_lock",
          taperedCurve(
            p,
            [
              { width: 0.064, depth: 0.056 },
              { width: 0.1, depth: 0.075 },
              { width: 0.078, depth: 0.06 },
              { width: 0.008, depth: 0.013 },
            ],
            11,
            8,
          ),
          m.hair,
        );
      }
    for (let i = 0; i < 4; i++) {
      const s = style.hair === "swept" ? -1 : 1,
        x = -0.22 + i * 0.12;
      const endX = x + s * 0.13;
      part(
        head,
        "swept_fringe",
        taperedCurve(
          [
            [x * 0.45, 0.314, -0.025],
            [x, 0.295, 0.154],
            [endX, 0.24, 0.246],
            [endX + s * 0.04, style.star ? 0.19 : 0.14, 0.238],
          ],
          [
            { width: 0.046, depth: 0.04 },
            { width: 0.075, depth: 0.048 },
            { width: 0.06, depth: 0.038 },
            { width: 0.005, depth: 0.008 },
          ],
          8,
          6,
        ),
        m.hair,
      );
    }
  } else {
    // Visible hair and sideburns under caps: different hair colors distinguish
    // characters even from the side/back without another animation rig.
    const underHat = !!style.hat && style.hat !== "none";
    part(
      head,
      "hair_crown",
      sphere(18, 12),
      m.hair,
      [0, underHat ? 0.105 : 0.151, -0.078],
      [0.316, underHat ? 0.176 : 0.237, 0.27],
    );
    for (const s of [-1, 1])
      part(
        head,
        "sideburn",
        taperedCurve(
          [
            [s * 0.284, 0.105, -0.077],
            [s * 0.3, 0.024, -0.062],
            [s * 0.29, -0.075, 0.005],
          ],
          [
            { width: 0.057, depth: 0.028 },
            { width: 0.043, depth: 0.027 },
            { width: 0.008, depth: 0.009 },
          ],
          6,
          6,
        ),
        m.hair,
      );
  }
}
function cap(head: T.Group, m: AvatarPalette, type: HatStyle, style: AvatarStyle) {
  if (type === "none") return;
  const crown = style.hatColor
    ? surfaceMaterial("hatColor", style.hatColor, type === "pom" ? "knit" : "canvas", 0.9, 0.016)
    : type === "pom"
      ? m.accent
      : m.dark;
  if (type === "hood") {
    part(
      head,
      "hood_shell",
      ellipticLoft(
        [
          [-0.24, 0.19, 0.14, -0.12],
          [-0.12, 0.34, 0.25, -0.12],
          [0.08, 0.38, 0.32, -0.09],
          [0.26, 0.34, 0.31, -0.06],
          [0.35, 0.22, 0.22, -0.06],
          [0.41, 0.03, 0.05, -0.06],
        ],
        22,
      ),
      m.accent,
    );
    // The front remains open: the elliptical cloth rim is in front of the
    // shell and behind the face, with a folded seam down the back.
    const points: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      points.push([Math.cos(a) * 0.32, 0.014 + Math.sin(a) * 0.362, 0.226]);
    }
    part(head, "hood_rolled_edge", curve(points, 0.029, 24), m.accent);
    part(
      head,
      "hood_seam",
      curve(
        [
          [0, -0.13, -0.34],
          [0, 0.06, -0.405],
          [0, 0.26, -0.32],
          [0, 0.36, -0.17],
        ],
        0.012,
        12,
      ),
      m.cream,
    );
    return;
  }
  if (type === "pom") {
    part(
      head,
      "knit_crown",
      ellipticLoft(
        [
          [0.15, 0.32, 0.303, -0.01],
          [0.24, 0.355, 0.32, -0.015],
          [0.34, 0.274, 0.25, -0.02],
          [0.411, 0.08, 0.08, -0.02],
        ],
        20,
      ),
      crown,
    );
    part(
      head,
      "knit_rolled_band",
      new T.TorusGeometry(0.322, 0.036, 8, 24),
      crown,
      [0, 0.171, -0.005],
      [1, 0.93, 1],
      [Math.PI / 2, 0, 0],
    );
    part(head, "pom", sphere(14, 10), m.dark, [0, 0.449, -0.021], [0.075, 0.066, 0.075]);
    return;
  }
  if (type === "beret") {
    part(
      head,
      "beret_crown",
      ellipticLoft(
        [
          [0.15, 0.28, 0.27, -0.015],
          [0.205, 0.38, 0.33, -0.02],
          [0.275, 0.39, 0.33, -0.035],
          [0.33, 0.24, 0.23, -0.06],
          [0.35, 0.04, 0.05, -0.06],
        ],
        24,
      ),
      crown,
      [0, 0, 0],
      [1, 1, 1],
      [0, 0, -0.1],
    );
    part(
      head,
      "beret_band",
      new T.TorusGeometry(0.307, 0.025, 8, 24),
      crown,
      [0, 0.173, -0.012],
      [1, 0.93, 1],
      [Math.PI / 2, 0, 0],
    );
    part(
      head,
      "beret_pin",
      sphere(12, 8),
      style.pinColor ? material("pin", style.pinColor) : m.metal,
      [0.211, 0.246, 0.275],
      [0.037, 0.039, 0.018],
    );
    return;
  }
  part(
    head,
    "tailored_flat_cap",
    ellipticLoft(
      [
        [0.151, 0.29, 0.26, -0.024],
        [0.2, 0.365, 0.317, -0.035],
        [0.273, 0.34, 0.29, -0.06],
        [0.32, 0.19, 0.17, -0.05],
        [0.333, 0.03, 0.035, -0.045],
      ],
      22,
    ),
    crown,
  );
  part(
    head,
    "cap_band",
    new T.TorusGeometry(0.311, 0.023, 8, 24),
    m.accent,
    [0, 0.17, -0.015],
    [1, 0.93, 1],
    [Math.PI / 2, 0, 0],
  );
  part(
    head,
    "curved_brim",
    sphere(18, 8),
    crown,
    [0, 0.148, 0.248],
    [0.268, 0.038, 0.177],
    [0.03, 0, 0],
  );
  part(
    head,
    "crown_panels",
    curve(
      [
        [-0.28, 0.219, -0.03],
        [-0.16, 0.286, -0.015],
        [0, 0.322, -0.036],
        [0.16, 0.286, -0.015],
        [0.28, 0.219, -0.03],
      ],
      0.008,
      12,
    ),
    m.accent,
  );
}
/** A fitted six-panel baseball cap with a genuinely projecting, curved bill.
 * The dome follows the skull while the bill is a separate thin curved solid. */
function workBaseballCap(head: T.Group) {
  const canvas = surfaceMaterial("workCapCanvas", "#ffffff", "canvas", 0.91, 0.009);
  canvas.vertexColors = true;
  const visor = surfaceMaterial("workCapVisor", "#ffffff", "canvas", 0.91, 0.007);
  visor.vertexColors = true;
  // Retain distinct physical cloth colors in two batched draw calls.
  const tint = (geometry: T.BufferGeometry, color: string) => {
    const rgb = new T.Color(color),
      values: number[] = [];
    for (let i = 0; i < geometry.getAttribute("position").count; i++)
      values.push(rgb.r, rgb.g, rgb.b);
    geometry.setAttribute("color", new T.Float32BufferAttribute(values, 3));
    return geometry;
  };
  function crownPoint(a: number, t: number, lift = 0): Vec3 {
    const p = (t * Math.PI) / 2,
      radial = Math.sin(p),
      front = Math.max(0, Math.sin(a));
    const base = 0.105 + 0.016 * front;
    return [
      Math.cos(a) * (0.323 + lift) * radial,
      base + (0.407 + lift - base) * Math.cos(p),
      -0.027 + Math.sin(a) * (0.291 + lift) * radial,
    ];
  }
  const cols = 24,
    rows = 8,
    positions: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      positions.push(...crownPoint((i / cols) * Math.PI * 2, j / rows));
      uv.push(i / cols, j / rows);
      if (j > 0 && i > 0) {
        const d = j * (cols + 1) + i,
          c = d - 1,
          b = d - cols - 1,
          a = b - 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  const dome = new T.BufferGeometry();
  dome.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  dome.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  dome.setIndex(indices);
  dome.computeVertexNormals();
  part(head, "work_cap_crown", tint(dome, "#405c68"), canvas);
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3 + Math.PI / 6;
    const points = Array.from({ length: 6 }, (_, i) => crownPoint(a, 0.12 + i * 0.176, 0.003));
    part(
      head,
      "work_cap_panel_seam",
      tint(
        taperedCurve(
          points,
          points.map(() => ({ width: 0.003, depth: 0.002 })),
          6,
          4,
        ),
        "#526c76",
      ),
      canvas,
    );
  }
  // The actual bill is over 0.30m forward of the fitted crown. Its curved
  // leading edge and lowered sides are visible in a three-quarter view.
  const across = 14,
    along = 4;
  function billPoint(u: number, v: number, bottom: boolean): Vec3 {
    const x = u * (0.255 + 0.006 * v);
    const z =
      (1 - v) * (0.202 + 0.076 * (1 - u * u)) +
      v * (0.3 + 0.32 * Math.sqrt(Math.max(0, 1 - u * u)));
    const y = 0.149 - 0.018 * v - 0.035 * u * u - (bottom ? 0.014 : 0);
    return [x, y, z];
  }
  for (const bottom of [false, true]) {
    const p: number[] = [],
      tex: number[] = [],
      idx: number[] = [];
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        p.push(...billPoint((i / across) * 2 - 1, j / along, bottom));
        tex.push(i / across, j / along);
        if (j > 0 && i > 0) {
          const d = j * (across + 1) + i,
            c = d - 1,
            b = d - across - 1,
            a = b - 1;
          if (bottom) idx.push(a, b, c, b, d, c);
          else idx.push(a, c, b, b, c, d);
        }
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(tex, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    part(
      head,
      bottom ? "work_cap_bill_underside" : "work_cap_bill_top",
      tint(g, bottom ? "#253a43" : "#344e59"),
      visor,
    );
  }
  // Close the visible side edge between top and underside so the bill is a
  // solid stitched visor rather than two floating surfaces.
  for (const sign of [-1, 1]) {
    const p: number[] = [],
      tex: number[] = [],
      idx: number[] = [];
    for (let i = 0; i <= along; i++) {
      for (const bottom of [false, true]) {
        p.push(...billPoint(sign, i / along, bottom));
        tex.push(i / along, bottom ? 1 : 0);
      }
      if (i > 0) {
        const k = i * 2;
        if (sign === 1) idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
        else idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(tex, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    part(head, "work_cap_bill_side", tint(g, "#253a43"), visor);
  }
  const rimPoints = Array.from({ length: 15 }, (_, i) => billPoint(i / 7 - 1, 1, false));
  part(
    head,
    "work_cap_bill_edge",
    tint(
      taperedCurve(
        rimPoints,
        rimPoints.map(() => ({ width: 0.006, depth: 0.005 })),
        14,
        4,
      ),
      "#253a43",
    ),
    visor,
  );
  part(
    head,
    "work_cap_top_button",
    tint(sphere(8, 4).clone(), "#405c68"),
    canvas,
    [0, 0.411, -0.027],
    [0.021, 0.012, 0.021],
  );
}
export function humanFace(head: T.Group, m: AvatarPalette, style: AvatarStyle) {
  if (style.lively) {
    cozyExplorerFace(head, m, style);
    if (style.workCap && (style.outfit ?? "work") === "work") workBaseballCap(head);
    return;
  }
  sculptedHair(head, m, style);
  facialFeatures(head, m, style);
  cap(head, m, style.hat ?? "none", style);
}
