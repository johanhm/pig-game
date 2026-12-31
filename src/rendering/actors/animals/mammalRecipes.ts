import { ellipsoid, taper, type AnimalParts, type AnimalLod, type Vec } from "./animalPrimitives";
export type MammalId =
  | "cow"
  | "horse"
  | "sheep"
  | "goat"
  | "dog"
  | "cat"
  | "hare"
  | "deer"
  | "fox"
  | "moose"
  | "squirrel"
  | "wild-boar";
type Profile = {
  body: Vec;
  y: number;
  head: Vec;
  snout: Vec;
  leg: number;
  foot: number;
  neck: number;
  ears: number;
  tail: number;
  color: string;
  accent: string;
  feet: string;
  muzzle: string;
};
// Radii and standing dimensions in nominal metres, +Z is forward.
const profiles: Record<MammalId, Profile> = {
  cow: {
    body: [0.42, 0.49, 0.92],
    y: 1.04,
    head: [0.27, 0.31, 0.32],
    snout: [0.25, 0.17, 0.19],
    leg: 0.63,
    foot: 0.11,
    neck: 0.23,
    ears: 0.17,
    tail: 0.77,
    color: "#e8e4d7",
    accent: "#463c36",
    feet: "#342e2b",
    muzzle: "#c6928b",
  },
  horse: {
    body: [0.34, 0.43, 0.84],
    y: 1.18,
    head: [0.18, 0.26, 0.34],
    snout: [0.14, 0.16, 0.2],
    leg: 0.84,
    foot: 0.085,
    neck: 0.18,
    ears: 0.2,
    tail: 0.87,
    color: "#a56b44",
    accent: "#523a2f",
    feet: "#302b26",
    muzzle: "#725043",
  },
  sheep: {
    body: [0.31, 0.33, 0.5],
    y: 0.64,
    head: [0.13, 0.19, 0.19],
    snout: [0.115, 0.11, 0.14],
    leg: 0.34,
    foot: 0.065,
    neck: 0.11,
    ears: 0.11,
    tail: 0.15,
    color: "#ece5cf",
    accent: "#dfd5ba",
    feet: "#544a41",
    muzzle: "#80766a",
  },
  goat: {
    body: [0.22, 0.29, 0.47],
    y: 0.63,
    head: [0.12, 0.17, 0.18],
    snout: [0.11, 0.095, 0.12],
    leg: 0.39,
    foot: 0.055,
    neck: 0.11,
    ears: 0.14,
    tail: 0.22,
    color: "#afaa98",
    accent: "#635747",
    feet: "#403a33",
    muzzle: "#827465",
  },
  dog: {
    body: [0.19, 0.25, 0.44],
    y: 0.45,
    head: [0.16, 0.19, 0.19],
    snout: [0.105, 0.1, 0.18],
    leg: 0.27,
    foot: 0.07,
    neck: 0.13,
    ears: 0.14,
    tail: 0.38,
    color: "#bc8251",
    accent: "#e8d8ba",
    feet: "#8a573c",
    muzzle: "#76503d",
  },
  cat: {
    body: [0.115, 0.135, 0.29],
    y: 0.28,
    head: [0.125, 0.13, 0.14],
    snout: [0.075, 0.055, 0.07],
    leg: 0.16,
    foot: 0.042,
    neck: 0.09,
    ears: 0.115,
    tail: 0.38,
    color: "#858f91",
    accent: "#d6d8d1",
    feet: "#d6d8d1",
    muzzle: "#b7b2a5",
  },
  hare: {
    body: [0.135, 0.19, 0.28],
    y: 0.24,
    head: [0.105, 0.12, 0.12],
    snout: [0.075, 0.055, 0.07],
    leg: 0.12,
    foot: 0.04,
    neck: 0.075,
    ears: 0.22,
    tail: 0.075,
    color: "#927358",
    accent: "#dbcaab",
    feet: "#745a46",
    muzzle: "#c7ab8e",
  },
  deer: {
    body: [0.23, 0.33, 0.57],
    y: 0.84,
    head: [0.12, 0.17, 0.23],
    snout: [0.09, 0.095, 0.15],
    leg: 0.59,
    foot: 0.045,
    neck: 0.105,
    ears: 0.15,
    tail: 0.12,
    color: "#ae7754",
    accent: "#e6c399",
    feet: "#5d4739",
    muzzle: "#866653",
  },
  fox: {
    body: [0.15, 0.2, 0.43],
    y: 0.4,
    head: [0.135, 0.14, 0.18],
    snout: [0.075, 0.068, 0.19],
    leg: 0.24,
    foot: 0.046,
    neck: 0.1,
    ears: 0.14,
    tail: 0.49,
    color: "#c56d35",
    accent: "#f4dfba",
    feet: "#4e3932",
    muzzle: "#e5bd91",
  },
  moose: {
    body: [0.43, 0.57, 0.97],
    y: 1.48,
    head: [0.24, 0.34, 0.39],
    snout: [0.225, 0.21, 0.35],
    leg: 1.0,
    foot: 0.11,
    neck: 0.24,
    ears: 0.21,
    tail: 0.17,
    color: "#6f5542",
    accent: "#563f32",
    feet: "#3d332b",
    muzzle: "#4d3d34",
  },
  squirrel: {
    body: [0.095, 0.135, 0.19],
    y: 0.17,
    head: [0.075, 0.09, 0.095],
    snout: [0.047, 0.04, 0.055],
    leg: 0.08,
    foot: 0.032,
    neck: 0.06,
    ears: 0.075,
    tail: 0.32,
    color: "#bd6f40",
    accent: "#edc49a",
    feet: "#9d5736",
    muzzle: "#d7ad87",
  },
  "wild-boar": {
    body: [0.28, 0.35, 0.6],
    y: 0.62,
    head: [0.19, 0.23, 0.29],
    snout: [0.12, 0.11, 0.26],
    leg: 0.3,
    foot: 0.065,
    neck: 0.16,
    ears: 0.14,
    tail: 0.18,
    color: "#5b5146",
    accent: "#3d3935",
    feet: "#3e3832",
    muzzle: "#897365",
  },
};
export function mammal(lod: AnimalLod, id: MammalId): AnimalParts {
  const p = profiles[id],
    [w, h, l] = p.body;
  const hy = p.y + h * 0.48 + (id === "horse" || id === "moose" ? h * 0.75 : 0);
  const hz = l * 0.82;
  const body = [
    ellipsoid(lod, [0, p.y, 0], p.body, p.color),
    ellipsoid(lod, [0, p.y + h * 0.15, l * 0.52], [w * 0.83, h * 0.84, l * 0.43], p.color),
    taper(lod, [0, p.y, l * 0.56], [0, hy, hz], p.neck * 1.35, p.neck, p.color),
    ellipsoid(lod, [0, hy, hz], p.head, p.color),
    ellipsoid(lod, [0, hy - p.head[1] * 0.32, hz + p.head[2] * 0.74], p.snout, p.muzzle),
  ];
  for (const s of [-1, 1]) {
    const eye: Vec = [s * p.head[0] * 0.78, hy + p.head[1] * 0.24, hz + p.head[2] * 0.43];
    body.push(
      ellipsoid(lod, eye, [p.head[0] * 0.135, p.head[0] * 0.135, p.head[0] * 0.135], "#241f1b"),
    );
    const ear: Vec = [s * p.head[0] * 0.82, hy + p.head[1] * 0.78, hz - p.head[2] * 0.16],
      tip: Vec = [s * (p.head[0] * 0.82 + p.ears * 0.45), ear[1] + p.ears, hz - p.head[2] * 0.12];
    if (id === "cow" || id === "sheep" || id === "goat" || id === "deer") {
      tip[0] += s * p.ears * 0.65;
      tip[1] -= p.ears * 0.8;
    }
    if (id === "dog") {
      tip[1] -= p.ears * 1.65;
      tip[0] += s * p.ears * 0.35;
    }
    body.push(
      taper(lod, ear, tip, p.ears * 0.39, id === "dog" ? p.ears * 0.22 : p.ears * 0.035, p.color),
    );
    body.push(
      ellipsoid(
        lod,
        [
          s * p.snout[0] * 0.54,
          hy - p.head[1] * 0.32 + p.snout[1] * 0.18,
          hz + p.head[2] * 0.74 + p.snout[2] * 0.86,
        ],
        [p.snout[0] * 0.13, p.snout[1] * 0.16, p.snout[2] * 0.08],
        "#40312e",
      ),
    );
  }
  if (id === "cow" || id === "goat" || id === "deer" || id === "moose")
    for (const s of [-1, 1]) {
      const a: Vec = [s * p.head[0] * 0.65, hy + p.head[1] * 0.85, hz - p.head[2] * 0.15],
        b: Vec = [s * (p.head[0] + p.ears * 0.55), a[1] + p.ears * 0.8, a[2] - 0.04],
        c: Vec = [s * (p.head[0] + p.ears * 1.4), b[1] + p.ears * 0.85, b[2]];
      body.push(
        taper(lod, a, b, p.ears * 0.27, p.ears * 0.17, "#d7bd93"),
        taper(lod, b, c, p.ears * 0.17, 0.01, "#d7bd93"),
      );
      if (id === "deer" || id === "moose") {
        body.push(
          taper(
            lod,
            b,
            [b[0] + s * p.ears * 0.18, b[1] + p.ears * 1.5, b[2] + p.ears * 0.6],
            p.ears * 0.14,
            0.009,
            "#d7bd93",
          ),
        );
        if (id === "moose") {
          body.push(ellipsoid(lod, [c[0] + s * 0.11, c[1], c[2]], [0.24, 0.2, 0.075], "#c5a57e"));
          for (let tine = 0; tine < 3; tine++) {
            const tx = c[0] + s * (0.02 + tine * 0.095);
            body.push(
              taper(
                lod,
                [tx, c[1] + 0.09, c[2]],
                [tx + s * 0.06, c[1] + 0.24 + tine * 0.03, c[2] - 0.03],
                0.035,
                0.006,
                "#c5a57e",
              ),
            );
          }
        }
      }
    }
  if (id === "cow") {
    for (const s of [-1, 1])
      for (let i = 0; i < 3; i++)
        body.push(
          ellipsoid(
            lod,
            [s * w * 0.84, p.y + (i % 2 ? 0.13 : -0.09), -0.45 + i * 0.4],
            [w * 0.22, h * 0.43, l * 0.18],
            p.accent,
          ),
        );
    body.push(ellipsoid(lod, [0, p.y - h * 0.89, -l * 0.5], [0.19, 0.13, 0.25], "#c7928b"));
  }
  if (id === "sheep")
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399963;
      body.push(
        ellipsoid(
          lod,
          [Math.cos(a) * w * 0.78, p.y + Math.sin(a) * h * 0.72, ((i % 3) - 1) * l * 0.52],
          [w * 0.48, h * 0.45, l * 0.38],
          p.accent,
        ),
      );
    }
  if (id === "horse" || id === "wild-boar")
    for (let i = 0; i < 6; i++)
      body.push(
        ellipsoid(
          lod,
          [0, p.y + h * 0.94 + (id === "horse" ? i * 0.025 : 0), -l * 0.55 + i * l * 0.2],
          [w * 0.23, h * 0.22, l * 0.19],
          p.accent,
        ),
      );
  if (id === "goat")
    body.push(
      taper(
        lod,
        [0, hy - p.head[1] * 0.65, hz + 0.11],
        [0, hy - p.head[1] * 1.65, hz + 0.1],
        0.055,
        0.005,
        p.accent,
      ),
    );
  if (id === "fox" || id === "dog" || id === "cat" || id === "hare" || id === "squirrel")
    body.push(
      ellipsoid(lod, [0, p.y - h * 0.55, l * 0.48], [w * 0.65, h * 0.66, l * 0.38], p.accent),
    );
  if (id === "wild-boar")
    for (const s of [-1, 1])
      body.push(
        taper(
          lod,
          [s * 0.105, hy - 0.12, hz + 0.3],
          [s * 0.17, hy - 0.025, hz + 0.43],
          0.04,
          0.004,
          "#e9dfc4",
        ),
      );
  const nodes: AnimalParts["nodes"] = [];
  for (const s of [-1, 1])
    for (const end of [-1, 1]) {
      const pivot: Vec = [s * w * 0.58, p.y - h * 0.22, end * l * 0.58];
      const ankle: Vec = [pivot[0], p.foot * 0.85, pivot[2] + (end === -1 ? -0.05 : 0)];
      nodes.push({
        name: `${end === 1 ? "front" : "rear"}-${s === 1 ? "right" : "left"}`,
        pivot,
        stride: s * end,
        parts: [
          ellipsoid(lod, pivot, [w * 0.34, h * 0.38, l * 0.23], p.color),
          taper(lod, pivot, ankle, p.foot * 1.2, p.foot * 0.62, p.color),
          ellipsoid(
            lod,
            [ankle[0], p.foot * 0.55, ankle[2] + p.foot * 0.2],
            [p.foot * 0.82, p.foot * 0.55, p.foot * 1.12],
            p.feet,
          ),
        ],
      });
    }
  const base: Vec = [0, p.y + h * 0.32, -l * 0.85],
    end: Vec = [
      0,
      id === "squirrel"
        ? p.y + p.tail
        : Math.max(
            p.foot,
            p.y +
              (id === "cat" || id === "goat" || id === "dog" || id === "fox"
                ? p.tail * 0.58
                : -p.tail * 0.65),
          ),
      -l - p.tail * 0.6,
    ];
  const tailColor =
    id === "fox" || id === "cat" || id === "dog" || id === "squirrel" ? p.color : p.accent;
  const tail = [
    taper(
      lod,
      base,
      end,
      id === "fox" ? p.tail * 0.25 : p.foot * 0.62,
      id === "cat" ? p.foot * 0.3 : 0.012,
      tailColor,
    ),
  ];
  if (id === "fox" || id === "squirrel" || id === "horse") {
    const dx = end[0] - base[0],
      dy = end[1] - base[1],
      dz = end[2] - base[2];
    const mid: Vec = [base[0] + dx * 0.57, base[1] + dy * 0.57, base[2] + dz * 0.57];
    const angle = Math.atan2(dy, -dz),
      length = Math.hypot(dy, dz);
    tail.push(
      ellipsoid(lod, mid, [p.tail * 0.18, p.tail * 0.18, length * 0.65], tailColor, [angle, 0, 0]),
    );
    if (id === "fox")
      tail.push(
        ellipsoid(lod, end, [p.tail * 0.12, p.tail * 0.12, p.tail * 0.14], p.accent, [angle, 0, 0]),
      );
  }
  nodes.push({ name: "tail", pivot: base, stride: 0, parts: tail });
  return { body, nodes };
}
