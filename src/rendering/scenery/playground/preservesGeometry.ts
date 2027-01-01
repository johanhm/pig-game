import * as T from "three";
import { ToyBuilder } from "./toyGeometry";

const stone = ["#7d8277", "#96988b", "#a4a295", "#737a72"];
const oak = "#826044",
  pine = "#b68a58",
  deepWood = "#5b4735",
  cream = "#e7d9bb";
const H = Math.PI / 2;

/** Small kitchen utensils/canning tools live on the existing counter, not a
 * new appliance footprint. This visible workspace mirrors the preserving UI. */
export function kitchenPreservingTools(b: ToyBuilder) {
  // A lidded enamel preserving pot, lid knob, side handles and ladle.
  b.cylinder(0.165, 0.135, 0.18, "#b44b40", [-0.96, 1.035, -1.03])
    .cylinder(0.175, 0.175, 0.024, "#f1e7d5", [-0.96, 1.137, -1.03])
    .cylinder(0.036, 0.03, 0.038, "#4f4b43", [-0.96, 1.167, -1.03]);
  for (const s of [-1, 1])
    b.ring(0.046, 0.011, "#69554a", [-0.96 + s * 0.17, 1.078, -1.03], [0, Math.PI / 2, 0]);
  b.box([0.24, 0.024, 0.22], pine, [-0.38, 0.936, -1.0]);
  b.cylinder(0.016, 0.016, 0.22, pine, [-0.39, 0.96, -1.0], [0, 0, H]);
  b.ellipsoid([0.06, 0.014, 0.037], pine, [-0.5, 0.96, -1.0]);
  // Clean empty jars and bottles await the player's produce.
  jar(b, -0.36, 0.948, -1.21, "#9abcb3", 0.79);
  jar(b, -0.18, 0.925, -1.21, "#abc9bf", 0.68);
  bottle(b, 0.62, 0.925, -1.18, "#c0caca", 0.8);
  // A wall-mounted rack for mixing tools, safely over the back cabinet.
  b.box([0.53, 0.043, 0.18], oak, [-0.9, 1.44, -1.24]);
  b.box([0.05, 0.16, 0.05], oak, [-1.1, 1.36, -1.31]);
  b.box([0.05, 0.16, 0.05], oak, [-0.7, 1.36, -1.31]);
  b.ellipsoid([0.1, 0.05, 0.068], "#e0c896", [-1.05, 1.5, -1.23]);
  b.cylinder(0.027, 0.027, 0.17, deepWood, [-0.83, 1.55, -1.23]);
  b.cylinder(0.06, 0.06, 0.026, "#d4c3a2", [-0.83, 1.64, -1.23]);
}

function jar(b: ToyBuilder, x: number, y: number, z: number, contents: string, s = 1) {
  const r = 0.075 * s,
    h = 0.16 * s;
  b.cylinder(r, r * 0.94, h, contents, [x, y + h * 0.5, z]);
  b.cylinder(r * 0.94, r, 0.028 * s, "#c5d0c0", [x, y + h + 0.014 * s, z]);
  b.cylinder(r * 0.97, r * 0.97, 0.025 * s, "#d2ae65", [x, y + h + 0.04 * s, z]);
  b.box([0.095 * s, 0.064 * s, 0.008 * s], cream, [x, y + h * 0.5, z + r + 0.004 * s]);
  b.box([0.052 * s, 0.013 * s, 0.004 * s], "#886141", [x, y + h * 0.5, z + r + 0.01 * s]);
}
function bottle(b: ToyBuilder, x: number, y: number, z: number, contents: string, s = 1) {
  const r = 0.055 * s,
    h = 0.16 * s;
  b.cylinder(r, r * 0.94, h, contents, [x, y + h * 0.5, z]);
  b.cylinder(r * 0.46, r, 0.065 * s, contents, [x, y + h + 0.032 * s, z]);
  b.cylinder(r * 0.4, r * 0.46, 0.055 * s, contents, [x, y + h + 0.092 * s, z]);
  b.cylinder(r * 0.52, r * 0.52, 0.024 * s, "#d6b283", [x, y + h + 0.132 * s, z]);
  b.box([0.07 * s, 0.072 * s, 0.007 * s], cream, [x, y + h * 0.56, z + r]);
}
function crate(b: ToyBuilder, x: number, y: number, z: number) {
  b.box([0.43, 0.06, 0.29], deepWood, [x, y + 0.03, z]);
  for (const s of [-1, 1]) {
    for (const dy of [0.072, 0.14]) b.box([0.43, 0.052, 0.036], pine, [x, y + dy, z + s * 0.127]);
    b.box([0.036, 0.18, 0.25], oak, [x + s * 0.2, y + 0.09, z]);
  }
  for (const s of [-1, 1])
    for (const sz of [-1, 1])
      b.box([0.035, 0.18, 0.035], deepWood, [x + s * 0.19, y + 0.09, z + sz * 0.12]);
}
function archBlock(b: ToyBuilder, start: number, end: number, z: number, color: string) {
  const outerX = 0.885,
    outerY = 0.78,
    innerX = 0.68,
    innerY = 0.6,
    cy = 0.75;
  b.plate(
    [
      [Math.cos(start) * outerX, cy + Math.sin(start) * outerY],
      [Math.cos(end) * outerX, cy + Math.sin(end) * outerY],
      [Math.cos(end) * innerX, cy + Math.sin(end) * innerY],
      [Math.cos(start) * innerX, cy + Math.sin(start) * innerY],
    ],
    0.18,
    color,
    [0, 0, z],
  );
}
/** A closed volume of painted soil with a grassy outer roof and rock inner
 * ceiling. Cutaway front segment leaves shelves and opening visible. */
function vaultShell(b: ToyBuilder) {
  const pos: number[] = [],
    indices: number[] = [];
  const steps = 24,
    front = 0.24,
    back = -0.94;
  const turf = new T.Color("#7b9b58"),
    soil = new T.Color("#65503b"),
    ceiling = new T.Color("#797e73");
  function strip(z: number, rx: number, ry: number) {
    for (let i = 0; i <= steps; i++) {
      const angle = (Math.PI * i) / steps;
      pos.push(Math.cos(angle) * rx, 0.72 + Math.sin(angle) * ry, z);
    }
  }
  // ToyBuilder uses a uniform part color; each surface is assembled separately
  // as a mesh to preserve distinct turf, stone ceiling and exposed soil edge.
  const surfaces = [
    { r: [1.12, 0.98], z: [back, front], color: turf },
    { r: [0.89, 0.76], z: [front, back], color: ceiling },
  ] as const;
  const stride = steps + 1;
  for (const s of surfaces) {
    pos.length = 0;
    indices.length = 0;
    strip(s.z[0], s.r[0], s.r[1]);
    strip(s.z[1], s.r[0], s.r[1]);
    for (let i = 0; i < steps; i++) {
      const a = i,
        c = i + stride;
      indices.push(a, a + 1, c, a + 1, c + 1, c);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    b.add(geo, "#" + s.color.getHexString());
  }
  // Exposed cut edge: thin curved brown earth section with grassy top.
  for (const z of [front, back]) {
    const points: [number, number][] = [];
    for (let i = 0; i <= steps; i++) {
      const a = (Math.PI * i) / steps;
      points.push([Math.cos(a) * 1.12, 0.72 + Math.sin(a) * 0.98]);
    }
    for (let i = steps; i >= 0; i--) {
      const a = (Math.PI * i) / steps;
      points.push([Math.cos(a) * 0.89, 0.72 + Math.sin(a) * 0.76]);
    }
    b.plate(points, 0.035, "#" + soil.getHexString(), [0, 0, z]);
  }
}

/** Real earth-covered cellar, cutaway front, stone arch, a hinged wooden door
 * and interior shelving. Empty jars/crates by default; inventory may add stock
 * without changing the persistent world plan. */
export function rootCellarGeometry(
  stock?: {
    readonly storedProduce: readonly number[];
    readonly storedPreserves: readonly number[];
  },
  storedMushrooms = 0,
) {
  const b = new ToyBuilder();
  // Stone plinth and curved side berms on previously graded terrain.
  b.box([2.24, 0.055, 1.9], "#897662", [0, 0.0275, 0]);
  for (const s of [-1, 1]) {
    b.box([0.26, 0.73, 1.8], "#837f70", [s * 1.0, 0.42, -0.015]);
    b.box([0.19, 0.64, 1.37], "#8c8f82", [s * 0.77, 0.36, -0.185]);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        b.box([0.168, 0.16, 0.37], stone[(row + i) % stone.length], [
          s * 0.78,
          0.17 + row * 0.18,
          -0.66 + i * 0.43,
        ]);
      }
    }
    // Grass banks slope down at sides, no steep steps on the approach.
    b.add(
      new T.CylinderGeometry(0.16, 0.31, 0.52, 8),
      "#7e9a54",
      [s * 0.985, 0.31, -0.37],
      [0, 0, s * 0.24],
      [0.65, 1, 1.65],
    );
  }
  b.box([1.54, 0.75, 0.14], "#7c8075", [0, 0.43, -0.84]);
  b.plate(
    [
      [-0.77, 0.72],
      [-0.64, 1.06],
      [-0.33, 1.35],
      [0, 1.49],
      [0.33, 1.35],
      [0.64, 1.06],
      [0.77, 0.72],
    ],
    0.12,
    "#85887b",
    [0, 0, -0.84],
  );
  vaultShell(b);
  // Distinct layered stone front facade.
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++)
      b.box([0.22, 0.175, 0.18], stone[(i + (s > 0 ? 1 : 0)) % stone.length], [
        s * 0.78,
        0.11 + i * 0.185,
        0.76,
      ]);
  for (let i = 0; i < 11; i++)
    archBlock(
      b,
      (i / 11) * Math.PI + 0.013,
      ((i + 1) / 11) * Math.PI - 0.013,
      0.76,
      stone[i % stone.length],
    );
  // Rough gravel approach sill and an open inward swinging oak half-door.
  b.box([1.36, 0.045, 0.26], "#aaa394", [0, 0.048, 0.87]);
  const doorRoot: [number, number, number] = [-0.68, 0.06, 0.67];
  const yaw = 1.13;
  // Hinged door has a curved top, vertical boards, black iron hinges and ring.
  const doorOutline = [
    [0, 0],
    [0.69, 0],
    [0.69, 1.0],
    [0.57, 1.16],
    [0.36, 1.27],
    [0.15, 1.16],
    [0, 1.0],
  ] as const;
  b.plate(doorOutline, 0.06, oak, doorRoot, [0, yaw, 0]);
  const doorPoint = (u: number, v: number, z: number): [number, number, number] => [
    doorRoot[0] + Math.cos(yaw) * u + Math.sin(yaw) * z,
    doorRoot[1] + v,
    doorRoot[2] - Math.sin(yaw) * u + Math.cos(yaw) * z,
  ];
  for (const u of [0.12, 0.28, 0.44, 0.6])
    b.box([0.018, 0.95, 0.018], deepWood, doorPoint(u, 0.53, 0.038), [0, yaw, 0]);
  for (const v of [0.18, 0.88])
    b.box([0.65, 0.065, 0.032], "#444b43", doorPoint(0.34, v, 0.043), [0, yaw, 0]);
  b.ring(0.046, 0.011, "#454b45", doorPoint(0.55, 0.58, 0.06), [0, yaw, 0]);
  // Shelving runs across the back wall where it cannot obstruct the entrance.
  for (const x of [-0.62, 0.62]) b.box([0.06, 1.15, 0.06], deepWood, [x, 0.63, -0.56]);
  for (const y of [0.22, 0.58, 0.94]) b.box([1.29, 0.05, 0.34], pine, [0, y, -0.66]);
  crate(b, -0.3, 0.255, -0.65);
  crate(b, 0.3, 0.255, -0.65);
  // One representative model per stored crop/product, never artificially
  // multiply the inventory. Exact quantities are presented in the cellar UI.
  const hues = [
    "#c8554d",
    "#b8b34e",
    "#a13f46",
    "#d45850",
    "#cf6c61",
    "#c25d41",
    "#758e46",
    "#e18a42",
    "#72984e",
  ];
  for (let i = 0; i < 9; i++) {
    if (!(stock?.storedProduce[i] ?? 0)) continue;
    const crateX = i < 5 ? -0.3 : 0.3,
      index = i < 5 ? i : i - 5;
    const x = crateX + ((index % 3) - 1) * 0.115,
      z = -0.65 + (index < 3 ? 0.065 : -0.065),
      y = 0.43;
    if (i === 6 || i === 7 || i === 8) {
      b.ellipsoid([0.038, 0.055, 0.028], hues[i], [x, y, z], [0, 0, i === 7 ? 0.4 : -0.35]);
    } else {
      b.ellipsoid([0.044, 0.043, 0.04], hues[i], [x, y, z]);
      b.ellipsoid([0.023, 0.011, 0.015], "#6d984c", [x, y + 0.041, z]);
    }
  }
  for (let i = 3; i < 9; i++) {
    const x = -0.49 + (i - 3) * 0.195,
      stored = stock?.storedPreserves[i] ?? 0;
    jar(b, x, 0.615, -0.64, stored > 0 ? hues[i] : "#b0c3b6", 0.85);
  }
  for (let i = 0; i < 3; i++) {
    const x = -0.32 + i * 0.32,
      stored = stock?.storedPreserves[i] ?? 0;
    bottle(b, x, 0.975, -0.66, stored > 0 ? hues[i] : "#a8beb4", 1.04);
  }
  // A single representative purple jar mirrors the fictional mushroom stock.
  if (storedMushrooms > 0) jar(b, 0.51, 0.975, -0.65, "#9672c2", 0.73);
  // A little red slate roof ridge, vent and grass sprigs.
  b.cylinder(0.072, 0.087, 0.21, "#a4a59a", [0.34, 1.6, -0.54]);
  b.cylinder(0.105, 0.085, 0.045, "#756b57", [0.34, 1.73, -0.54]);
  for (const [x, z] of [
    [-0.82, -0.28],
    [0.86, -0.52],
    [-0.55, -0.7],
    [0.59, -0.18],
  ] as const) {
    const y = 0.72 + 0.98 * Math.sqrt(1 - (x / 1.12) ** 2);
    for (const s of [-1, 1])
      b.add(
        new T.ConeGeometry(0.022, 0.09, 4),
        "#648b43",
        [x + s * 0.018, y + 0.035, z],
        [0, 0, s * 0.32],
      );
  }
  return b.finish();
}
