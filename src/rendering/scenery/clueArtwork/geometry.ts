import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Matrix4,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Vec = readonly [number, number, number];
type Primitive = {
  shape: "box" | "disc" | "sphere" | "ring";
  dimensions: Vec;
  position: Vec;
  rotation: Vec;
  color: string;
};
export interface ClueArtBatch {
  readonly color: string;
  readonly geometry: BufferGeometry;
}
const zero: Vec = [0, 0, 0];
const paper = "#eee1bc",
  cream = "#fff0cf",
  ink = "#493e31",
  red = "#a84e40",
  gold = "#d4ac4b",
  wood = "#805d3c",
  gray = "#626462",
  dark = "#3d3c37",
  green = "#63804c",
  blue = "#576f91",
  mud = "#73533d";
const box = (dimensions: Vec, position: Vec, color: string, rotation: Vec = zero): Primitive => ({
  shape: "box",
  dimensions,
  position,
  rotation,
  color,
});
const disc = (dimensions: Vec, position: Vec, color: string, rotation: Vec = zero): Primitive => ({
  shape: "disc",
  dimensions,
  position,
  rotation,
  color,
});
const sphere = (
  dimensions: Vec,
  position: Vec,
  color: string,
  rotation: Vec = zero,
): Primitive => ({ shape: "sphere", dimensions, position, rotation, color });
const ring = (dimensions: Vec, position: Vec, color: string, rotation: Vec = zero): Primitive => ({
  shape: "ring",
  dimensions,
  position,
  rotation,
  color,
});

// Paper symbols are local in an XY sheet, front +Z. Vertical board sheets are intentionally
// small enough not to overlap nearby independent targets; tabletop documents lie flat.
const rect = (w: number, h: number, x: number, y: number, color: string, z = 0.016) =>
  box([w, h, 0.008], [x, y, z], color);
const stroke = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 0.018,
  z = 0.017,
): Primitive => {
  const dx = x2 - x1,
    dy = y2 - y1;
  return box([Math.hypot(dx, dy), width, 0.008], [(x1 + x2) / 2, (y1 + y2) / 2, z], color, [
    0,
    0,
    Math.atan2(dy, dx),
  ]);
};
const spot = (x: number, y: number, r: number, color: string, z = 0.018) =>
  disc([r, 0.007, r], [x, y, z], color, [Math.PI / 2, 0, 0]);
function ruled(rows = 4, color = ink): Primitive[] {
  return Array.from({ length: rows }, (_, i) =>
    rect(i % 2 === 0 ? 0.19 : 0.14, 0.008, -0.015, 0.035 - i * 0.038, color),
  );
}
function tulipSymbol(x = 0, y = 0, size = 1): Primitive[] {
  return [
    stroke(x, y - 0.05 * size, x, y + 0.015 * size, green, 0.018 * size),
    spot(x - 0.015 * size, y + 0.027 * size, 0.021 * size, red),
    spot(x + 0.015 * size, y + 0.027 * size, 0.021 * size, red),
    spot(x, y + 0.045 * size, 0.019 * size, red),
    stroke(x, y - 0.025 * size, x + 0.035 * size, y - 0.01 * size, green, 0.012 * size),
  ];
}
function clockSymbol(x = 0, y = 0, size = 1): Primitive[] {
  return [
    spot(x, y, 0.055 * size, gray),
    spot(x, y, 0.044 * size, cream, 0.027),
    stroke(x, y, x, y + 0.029 * size, ink, 0.01 * size, 0.035),
    stroke(x, y, x + 0.024 * size, y, ink, 0.01 * size, 0.035),
  ];
}
function trophySymbol(x = 0, y = 0, size = 1): Primitive[] {
  return [
    rect(0.1 * size, 0.025 * size, x, y - 0.067 * size, gold),
    rect(0.03 * size, 0.075 * size, x, y - 0.025 * size, gold),
    spot(x, y + 0.036 * size, 0.055 * size, gold),
    spot(x - 0.055 * size, y + 0.056 * size, 0.018 * size, gold),
    spot(x + 0.055 * size, y + 0.056 * size, 0.018 * size, gold),
    rect(0.052 * size, 0.027 * size, x, y + 0.018 * size, wood, 0.025),
    spot(x - 0.012 * size, y + 0.018 * size, 0.005 * size, cream, 0.034),
    spot(x + 0.012 * size, y + 0.018 * size, 0.005 * size, cream, 0.034),
  ];
}
function greenhouseSymbol(x = 0, y = 0, size = 1): Primitive[] {
  return [
    rect(0.105 * size, 0.08 * size, x, y, blue),
    stroke(x - 0.065 * size, y + 0.035 * size, x, y + 0.09 * size, green, 0.012 * size),
    stroke(x, y + 0.09 * size, x + 0.065 * size, y + 0.035 * size, green, 0.012 * size),
    stroke(x, y - 0.04 * size, x, y + 0.035 * size, cream, 0.01 * size, 0.026),
  ];
}
function paperSheet(
  symbol: readonly Primitive[],
  vertical: boolean,
  type: "sheet" | "book" | "frame" = "sheet",
): Primitive[] {
  const base: Primitive[] =
    type === "frame"
      ? [
          box([0.285, 0.325, 0.025], [0, 0, 0], wood),
          box([0.247, 0.287, 0.013], [0, 0, 0.009], cream),
        ]
      : type === "book"
        ? [
            box([0.295, 0.325, 0.032], [0, 0, -0.013], blue),
            box([0.28, 0.3, 0.018], [0, 0, 0.005], paper),
            rect(0.012, 0.29, 0, 0, wood, 0.018),
          ]
        : [box([0.265, 0.305, 0.012], [0, 0, 0], paper), rect(0.24, 0.018, 0, 0.131, cream, 0.01)];
  // Transform paper into a tabletop XZ sheet with the visible side +Y.
  return [...base, ...symbol].map((p) =>
    vertical
      ? p
      : {
          ...p,
          position: [p.position[0], p.position[2] + 0.025, -p.position[1]],
          rotation: [p.rotation[0] - Math.PI / 2, p.rotation[1], p.rotation[2]],
        },
  );
}
function document(
  variant:
    | "receipt"
    | "register"
    | "order"
    | "roster"
    | "inventory"
    | "log"
    | "schedule"
    | "menu"
    | "invitation"
    | "stage-list"
    | "delivery"
    | "route"
    | "repair",
  vertical = false,
): Primitive[] {
  const title = rect(
    0.19,
    0.025,
    0,
    0.105,
    variant === "invitation" || variant === "route" ? red : blue,
  );
  let marks: Primitive[] = [title, ...ruled()];
  switch (variant) {
    case "receipt":
      marks = [title, ...ruled(4), rect(0.065, 0.017, 0.075, -0.115, red)];
      break;
    case "register":
      marks = [title, ...ruled(5), stroke(0.05, -0.13, 0.05, 0.07, gray, 0.008)];
      break;
    case "order":
      marks = [
        title,
        ...ruled(3),
        tulipSymbol(0.085, -0.075, 0.65)[0],
        ...tulipSymbol(0.075, -0.09, 0.75),
      ];
      break;
    case "roster":
      marks = [
        title,
        ...[-0.006, -0.047, -0.088].flatMap((y) => [
          spot(-0.085, y, 0.014, blue),
          rect(0.12, 0.008, 0.01, y, ink),
        ]),
      ];
      break;
    case "inventory":
      marks = [
        title,
        ...[-0.005, -0.05, -0.095].flatMap((y) => [
          rect(0.034, 0.03, -0.08, y, wood),
          rect(0.115, 0.008, 0.027, y, ink),
        ]),
      ];
      break;
    case "log":
      marks = [title, ...ruled(3), ...clockSymbol(0.075, -0.08, 0.7)];
      break;
    case "schedule":
      marks = [
        title,
        ...clockSymbol(-0.065, 0.01, 0.9),
        rect(0.095, 0.009, 0.06, 0.02, ink),
        rect(0.13, 0.009, 0.02, -0.08, ink),
        rect(0.12, 0.009, 0.015, -0.115, ink),
      ];
      break;
    case "menu":
      marks = [
        title,
        ...[-0.08, 0, 0.08].flatMap((x) => [
          spot(x, 0.015, 0.025, wood),
          rect(0.045, 0.045, x, -0.035, blue),
        ]),
        spot(-0.06, -0.105, 0.027, red),
        stroke(-0.06, -0.08, -0.045, -0.065, green, 0.01),
        rect(0.08, 0.035, 0.05, -0.1, gold),
      ];
      break;
    case "invitation":
      marks = [
        title,
        ...tulipSymbol(0, 0.01, 1.4),
        rect(0.14, 0.009, 0, -0.07, ink),
        rect(0.12, 0.009, 0, -0.105, ink),
      ];
      break;
    case "stage-list":
      marks = [
        title,
        ...trophySymbol(-0.055, -0.035, 0.65),
        ...tulipSymbol(0.065, -0.035, 0.75),
        rect(0.18, 0.009, 0, -0.117, ink),
      ];
      break;
    case "delivery":
      marks = [
        title,
        ...ruled(3),
        ...greenhouseSymbol(0.07, -0.085, 0.65),
        rect(0.045, 0.012, -0.06, -0.115, red),
      ];
      break;
    case "route":
      marks = [
        title,
        stroke(-0.095, 0.035, -0.03, -0.01, green, 0.02),
        stroke(-0.03, -0.01, 0.04, 0.025, green, 0.02),
        stroke(0.04, 0.025, 0.085, -0.072, green, 0.02),
        spot(-0.095, 0.035, 0.018, red),
        spot(-0.03, -0.01, 0.018, red),
        spot(0.04, 0.025, 0.018, red),
        ...greenhouseSymbol(0.065, -0.085, 0.55),
      ];
      break;
    case "repair":
      marks = [
        title,
        ...trophySymbol(0, -0.015, 0.95),
        stroke(0.035, -0.06, 0.105, -0.095, red, 0.01, 0.029),
        rect(0.065, 0.008, 0.063, -0.113, ink),
      ];
      break;
  }
  return paperSheet(
    marks,
    vertical,
    ["register", "log", "repair", "order"].includes(variant) && !vertical ? "book" : "sheet",
  );
}
function latch(): Primitive[] {
  return [
    box([0.24, 0.15, 0.035], [0, 0, 0], wood),
    box([0.17, 0.045, 0.045], [-0.035, 0, 0.035], gray),
    box([0.065, 0.08, 0.048], [0.09, 0, 0.04], dark),
    disc([0.025, 0.045, 0.025], [-0.075, 0, 0.055], ink, [Math.PI / 2, 0, 0]),
    box([0.04, 0.035, 0.06], [0.01, 0.04, 0.065], gold, [0, 0, -0.4]),
  ];
}
function tracks(hoof: boolean): Primitive[] {
  if (hoof) {
    return [-0.32, -0.06, 0.23, 0.49].flatMap((z, i) =>
      [-0.055, 0.055].map((x) =>
        disc([0.038, 0.013, 0.072], [x + (i % 2 === 0 ? -0.12 : 0.12), 0.009, z], mud, [
          0,
          i % 2 === 0 ? -0.12 : 0.12,
          0,
        ]),
      ),
    );
  }
  const result: Primitive[] = [];
  for (const x of [-0.24, 0.24])
    for (let i = 0; i < 8; i++) {
      if (x > 0.0 && (i === 2 || i === 6)) continue;
      result.push(
        box([0.13, 0.016, 0.075], [x, 0.009, -0.38 + i * 0.105], mud, [
          0,
          i % 2 === 0 ? 0.12 : -0.12,
          0,
        ]),
      );
    }
  return result;
}
function feedFloor(): Primitive[] {
  return [
    box([0.7, 0.035, 0.48], [0, 0.018, 0], "#b99b6e"),
    ...[-0.17, 0.13].map((x) => sphere([0.15, 0.22, 0.115], [x, 0.21, -0.08], "#b79d71")),
    ...[-0.17, 0.13].map((x) => box([0.16, 0.025, 0.1], [x, 0.43, -0.08], wood)),
    ...[-0.23, -0.09, 0.06, 0.21].map((x) =>
      box([0.008, 0.01, 0.29], [x, 0.045, 0.035], "#987c54"),
    ),
  ];
}
function keys(): Primitive[] {
  return [
    box([0.27, 0.31, 0.025], [0, 0, 0], wood),
    box([0.22, 0.25, 0.012], [0, 0, 0.02], paper),
    ...[-0.058, 0.064].flatMap((x, i) => [
      ring([0.035, 0.009, 0.035], [x, 0.055, 0.044], i === 0 ? gold : gray),
      box([0.018, 0.1, 0.018], [x, -0.025, 0.043], i === 0 ? gold : gray),
      box([0.045, 0.019, 0.018], [x + 0.017, -0.064, 0.043], i === 0 ? gold : gray),
    ]),
  ];
}
function cloth(): Primitive[] {
  return [
    box([0.33, 0.024, 0.2], [0, 0.024, 0], cream, [0, 0.15, 0]),
    box([0.29, 0.018, 0.14], [-0.023, 0.047, 0.015], paper, [0.1, -0.15, 0]),
    box([0.19, 0.018, 0.15], [0.06, 0.066, -0.02], "#cfbda3", [-0.16, 0.42, 0.12]),
    box([0.1, 0.008, 0.036], [0.064, 0.08, 0.012], gold, [0, 0.3, 0]),
  ];
}
function foil(): Primitive[] {
  return [
    box([0.3, 0.012, 0.2], [0, 0.02, 0], gold, [0, 0.32, 0]),
    box([0.19, 0.015, 0.12], [-0.02, 0.04, 0.03], cream, [0.1, 0, 0.15]),
    box([0.19, 0.014, 0.08], [0.068, 0.06, -0.024], "#ba853e", [-0.48, 0.3, 0]),
    box([0.09, 0.012, 0.07], [0.065, 0.077, 0.003], paper, [0, 0.2, 0]),
    box([0.04, 0.009, 0.012], [0.064, 0.09, 0.003], red, [0, 0.2, 0]),
  ];
}
function dentFragment(): Primitive[] {
  return [
    box([0.27, 0.16, 0.03], [0, 0, 0], wood),
    box([0.22, 0.105, 0.008], [0, 0, 0.02], "#936642"),
    stroke(-0.1, 0.035, 0.05, -0.04, dark, 0.016, 0.026),
    stroke(-0.045, 0.043, 0.09, -0.015, ink, 0.01, 0.027),
    box([0.09, 0.025, 0.025], [0.12, 0.025, 0.055], gold, [0.2, 0.3, 0.5]),
  ];
}
function intactLock(): Primitive[] {
  return [
    box([0.25, 0.25, 0.045], [0, 0, 0], wood),
    box([0.14, 0.2, 0.02], [0, 0, 0.032], gray),
    ring([0.055, 0.013, 0.055], [0, 0.038, 0.06], gold),
    box([0.11, 0.095, 0.044], [0, -0.028, 0.06], gold),
    disc([0.014, 0.009, 0.014], [0, -0.025, 0.09], ink, [Math.PI / 2, 0, 0]),
  ];
}
function glimpse(): Primitive[] {
  return [
    box([0.42, 0.37, 0.025], [0, 0, 0], wood),
    box([0.36, 0.31, 0.012], [0, 0, 0.017], "#93bec0"),
    box([0.012, 0.31, 0.018], [0, 0, 0.03], wood),
    box([0.36, 0.012, 0.018], [0, 0, 0.03], wood),
    box([0.11, 0.028, 0.012], [0.096, -0.085, 0.041], cream),
    sphere([0.06, 0.04, 0.012], [-0.094, -0.075, 0.04], "#bd998d"),
    ...[-0.16, -0.075, 0.075, 0.16].map((x) =>
      box([0.045, 0.055, 0.01], [x, 0.112, 0.04], x < 0 ? red : green, [0, 0, 0.2]),
    ),
  ];
}

/** All neutral inspection markers from the authored world layout. No culprit identity,
 * answers or proof sets are encoded in these graphical props. */
export const literalClueArtwork: Readonly<Record<string, readonly Primitive[]>> = {
  "gra-feed": feedFloor(),
  "pig-open-gate": latch(),
  "gold-photo": paperSheet(
    [...trophySymbol(0, 0.035, 1), rect(0.17, 0.012, 0, -0.108, gray)],
    true,
    "frame",
  ),
  "gold-base": dentFragment(),
  "gold-cart-trace": tracks(false),
  "gold-no-force": intactLock(),
  "gold-kim-sale": document("register"),
  "gold-kim-label": foil(),
  "gold-repair-order": [
    ...document("receipt"),
    box([0.065, 0.024, 0.022], [0.17, 0.026, 0.1], gold, [0, 0.4, 0]),
  ],
  "gold-cloth": cloth(),
  "gold-repair-book": document("repair"),
  "gold-berta-log": document("log"),
  "gold-signe-keys": keys(),
  "gold-volunteer-roster": document("roster", true),
  "gold-inventory": document("inventory", true),
  "tulp-route": document("route", true),
  "tulp-schedule": document("schedule", true),
  "tulp-order": document("order"),
  "tulp-menu": document("menu"),
  "tulp-receipts": document("register"),
  "tulp-signal-log": document("log"),
  "tulp-invite-draft": document("invitation", true),
  "tulp-stage-list": document("stage-list"),
  "tulp-hooves": tracks(true),
  "tulp-glimpse": glimpse(),
  "tulp-delivery": document("delivery"),
  "tulp-gate-latch": latch(),
};
export function hasLiteralClueArtwork(targetId: string): boolean {
  return Object.prototype.hasOwnProperty.call(literalClueArtwork, targetId);
}

function primitiveGeometry(p: Primitive): BufferGeometry {
  let geometry: BufferGeometry;
  switch (p.shape) {
    case "box":
      geometry = new BoxGeometry(...p.dimensions);
      break;
    case "disc":
      geometry = new CylinderGeometry(p.dimensions[0], p.dimensions[0], p.dimensions[1], 12);
      geometry.scale(1, 1, p.dimensions[2] / p.dimensions[0]);
      break;
    case "sphere":
      geometry = new SphereGeometry(1, 9, 6);
      geometry.scale(...p.dimensions);
      break;
    case "ring":
      geometry = new TorusGeometry(p.dimensions[0], p.dimensions[1], 5, 12);
      geometry.scale(1, p.dimensions[2] / p.dimensions[0], 1);
      break;
  }
  const matrix = new Matrix4().makeRotationFromEuler(new Euler(...p.rotation));
  matrix.setPosition(new Vector3(...p.position));
  geometry.applyMatrix4(matrix);
  return geometry;
}
/** Merge each material's primitives into one mesh. Geometry is caller-owned and must be disposed. */
export function createClueArtworkGeometry(targetId: string): ClueArtBatch[] {
  if (!hasLiteralClueArtwork(targetId)) return [];
  const primitives = literalClueArtwork[targetId];
  const byColor = new Map<string, BufferGeometry[]>();
  for (const p of primitives) {
    const indexed = primitiveGeometry(p);
    const geometry = indexed.index ? indexed.toNonIndexed() : indexed;
    if (geometry !== indexed) indexed.dispose();
    const group = byColor.get(p.color) ?? [];
    group.push(geometry);
    byColor.set(p.color, group);
  }
  const result: ClueArtBatch[] = [];
  for (const [color, group] of byColor) {
    const geometry = mergeGeometries(group);
    for (const g of group) g.dispose();
    if (!geometry) throw new Error(`Could not merge clue artwork ${targetId}`);
    geometry.computeBoundingBox();
    result.push({ color, geometry });
  }
  return result;
}
