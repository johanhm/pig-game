import * as T from "three";
import { ToyBuilder } from "./toyGeometry";
import {
  gardenHarvested,
  gardenPlots,
  gardenTasks,
  type GardenCrop,
  type GardenPlotIndex,
  type GardenSession,
} from "../../../domain/activities/garden";

const wood = "#b68c60",
  trellis = "#8b7554",
  earth = "#5f4431",
  leaf = "#458946",
  lightLeaf = "#74b451",
  darkLeaf = "#325f37",
  flower = "#fff0df",
  red = "#d94739",
  pink = "#d74e50";
const H = Math.PI / 2;

/** Same protected 1.3m station footprint: three dwarf orchard trees, two
 * berry beds, carrots, peas, and a cutaway greenhouse for the two vines. */
const plots = [
  ["apple", -0.42, -0.42],
  ["pear", 0, -0.42],
  ["cherry", 0.42, -0.42],
  ["strawberry", -0.42, 0],
  ["wild-strawberry", 0, 0],
  ["tomato", 0.42, 0],
  ["cucumber", 0.42, 0.42],
  ["carrot", -0.42, 0.42],
  ["pea", 0, 0.42],
] as const satisfies readonly (readonly [GardenCrop, number, number])[];

function ball(
  b: ToyBuilder,
  size: [number, number, number],
  color: string,
  at: [number, number, number],
  turn = 0,
) {
  return b.add(new T.SphereGeometry(1, 8, 5), color, at, [0, 0, turn], size);
}
function canopy(
  b: ToyBuilder,
  size: [number, number, number],
  color: string,
  at: [number, number, number],
) {
  b.add(new T.IcosahedronGeometry(1, 1), color, at, [0, 0, 0], size);
}
function blade(
  b: ToyBuilder,
  x: number,
  y: number,
  z: number,
  rot: number,
  size = 1,
  color = leaf,
) {
  b.add(
    new T.SphereGeometry(1, 8, 4),
    color,
    [x, y, z],
    [0, rot, 0.65],
    [0.033 * size, 0.078 * size, 0.014 * size],
  );
}
function flowerHead(b: ToyBuilder, x: number, y: number, z: number, scale = 1, color = flower) {
  const size = 0.018 * scale;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ball(
      b,
      [size * 0.68, size, 0.008 * scale],
      color,
      [x + Math.cos(a) * size, y + Math.sin(a) * size, z],
      a - H,
    );
  }
  ball(b, [size * 0.36, size * 0.36, 0.007 * scale], "#e4b54e", [x, y, z + 0.009 * scale]);
}
function branch(
  b: ToyBuilder,
  a: [number, number, number],
  c: [number, number, number],
  thickness: number,
  color: string,
) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...c),
    dir = end.clone().sub(start);
  const mid = start.clone().addScaledVector(dir, 0.5);
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
  const e = new T.Euler().setFromQuaternion(q);
  b.add(
    new T.CylinderGeometry(thickness * 0.63, thickness, dir.length(), 6),
    color,
    [mid.x, mid.y, mid.z],
    [e.x, e.y, e.z],
  );
}
function fruit(b: ToyBuilder, crop: GardenCrop, x: number, y: number, z: number) {
  switch (crop) {
    case "apple":
      ball(b, [0.055, 0.047, 0.049], red, [x, y, z]);
      ball(b, [0.027, 0.034, 0.014], "#e89151", [x - 0.026, y, z + 0.035]);
      branch(b, [x, y + 0.042, z], [x + 0.006, y + 0.067, z], 0.004, trellis);
      blade(b, x + 0.014, y + 0.058, z, 0, 0.38, lightLeaf);
      break;
    case "pear":
      ball(b, [0.042, 0.055, 0.041], "#c4cf62", [x, y, z]);
      ball(b, [0.027, 0.033, 0.026], "#c4cf62", [x, y + 0.043, z]);
      branch(b, [x, y + 0.068, z], [x + 0.005, y + 0.09, z], 0.004, trellis);
      break;
    case "cherry":
      for (const s of [-1, 1]) {
        ball(b, [0.031, 0.032, 0.032], "#b62942", [x + s * 0.028, y, z]);
        branch(b, [x + s * 0.028, y + 0.023, z], [x, y + 0.082, z], 0.003, leaf);
      }
      break;
    default:
      break;
  }
}
function orchard(
  b: ToyBuilder,
  session: GardenSession,
  plot: GardenPlotIndex,
  crop: GardenCrop,
  x: number,
  z: number,
) {
  const h = crop === "pear" ? 0.9 : crop === "cherry" ? 0.79 : 0.84,
    base = 0.15;
  const trunk = "#78503a",
    season = session.season;
  branch(b, [x, base, z], [x, h, z], 0.031, trunk);
  const ends = [
    [-0.105, 0.06, 0.018],
    [0.108, 0.02, 0.042],
    [-0.037, 0.105, -0.05],
    [0.02, 0.11, 0.056],
  ] as const;
  const pruned = season === "spring" && session.plots[plot]! > 0;
  ends.forEach(([dx, dy, dz], i) => {
    branch(b, [x, h - 0.16, z], [x + dx, h + dy, z + dz], 0.014, trunk);
    if (season === "winter") {
      if (i < 2)
        branch(
          b,
          [x + dx, h + dy, z + dz],
          [x + dx * 1.35, h + dy + 0.1, z + dz - 0.03],
          0.008,
          trunk,
        );
      ball(b, [0.06, 0.015, 0.048], "#e4f3fa", [x + dx * 0.52, h - 0.035 + dy, z + dz * 0.6]);
    } else {
      const hue = season === "autumn" ? (i % 2 ? "#cf9b46" : "#a8ae50") : i % 2 ? lightLeaf : leaf;
      canopy(b, [0.16, 0.2, 0.14], hue, [x + dx * 0.75, h + dy - 0.02, z + dz]);
      if (season === "spring") {
        flowerHead(
          b,
          x + dx,
          h + dy + 0.025,
          z + dz + 0.14,
          0.8,
          crop === "cherry" ? "#f6b8bf" : flower,
        );
      }
    }
  });
  if (season !== "winter")
    canopy(b, [0.18, 0.18, 0.14], season === "autumn" ? "#e2af55" : darkLeaf, [
      x,
      h + 0.035,
      z - 0.016,
    ]);
  if (!pruned && season === "spring")
    branch(b, [x, h - 0.2, z], [x - 0.145, h - 0.1, z + 0.075], 0.009, trunk);
  const ripe = crop === "cherry" ? season === "summer" : season === "autumn";
  const immature = crop !== "cherry" && season === "summer";
  if ((ripe || immature) && !gardenHarvested(session, plot)) {
    for (const [dx, dy, dz] of [
      [-0.13, -0.055, 0.17],
      [0.14, 0.015, 0.17],
      [-0.04, 0.08, 0.19],
      [0.02, -0.095, 0.17],
    ] as const) {
      if (ripe) fruit(b, crop, x + dx, h + dy, z + dz);
      else ball(b, [0.028, 0.032, 0.027], "#b9d271", [x + dx, h + dy, z + dz]);
    }
  }
}
function berries(
  b: ToyBuilder,
  session: GardenSession,
  plot: GardenPlotIndex,
  crop: GardenCrop,
  x: number,
  z: number,
) {
  const wild = crop === "wild-strawberry",
    s = wild ? 0.68 : 1;
  for (const [dx, dz] of [
    [-0.1, -0.07],
    [0.09, 0.075],
  ] as const) {
    const px = x + dx,
      pz = z + dz,
      y = 0.21;
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * 2 * Math.PI;
      b.add(
        new T.SphereGeometry(1, 7, 4),
        i === 1 ? lightLeaf : leaf,
        [px + Math.cos(a) * 0.065 * s, y, pz + Math.sin(a) * 0.065 * s],
        [H - 0.22, 0, a],
        [0.043 * s, 0.072 * s, 0.02 * s],
      );
    }
    if (session.season === "spring") flowerHead(b, px, y + 0.09, pz + 0.035, s);
    if (session.season === "summer" && !gardenHarvested(session, plot)) {
      for (const sign of [-1, 1]) {
        const bx = px + sign * 0.045 * s,
          bz = pz + 0.075 * s;
        ball(
          b,
          [0.031 * s, 0.046 * s, 0.029 * s],
          wild ? "#ce3440" : pink,
          [bx, 0.19, bz],
          sign * 0.25,
        );
        ball(b, [0.029 * s, 0.008 * s, 0.021 * s], leaf, [bx, 0.228, bz]);
        if (!wild)
          for (const d of [-0.015, 0.012])
            ball(b, [0.004, 0.004, 0.004], "#f0cf75", [bx + d, 0.187, bz + 0.026]);
      }
    }
  }
}
function vine(
  b: ToyBuilder,
  session: GardenSession,
  plot: GardenPlotIndex,
  crop: GardenCrop,
  x: number,
  z: number,
) {
  const stage = session.plots[plot]!,
    season = session.season;
  const spring = season === "spring",
    h = spring ? 0.31 : crop === "pea" ? 0.76 : 0.9;
  if (season === "winter" || season === "autumn") return;
  if (spring && stage === 0) return;
  for (const sign of [-1, 1]) {
    const px = x + sign * 0.09,
      pz = z + sign * 0.045;
    branch(b, [px, 0.15, pz], [px, h, pz], 0.009, leaf);
    if (!spring)
      branch(b, [px + 0.03, 0.15, pz - 0.025], [px + 0.03, h + 0.06, pz - 0.025], 0.009, trellis);
    for (let j = 0; j < (spring ? 2 : 4); j++) {
      const y = 0.22 + j * (spring ? 0.045 : 0.11);
      blade(
        b,
        px + 0.045 * Math.cos(j * 2.7),
        y,
        pz + 0.035,
        sign * 0.3,
        1.05,
        j % 2 ? lightLeaf : leaf,
      );
      blade(b, px - 0.04 * Math.cos(j * 2.7), y + 0.03, pz - 0.03, sign * 0.7, 0.8, darkLeaf);
      if (!spring && !gardenHarvested(session, plot) && j > 0) {
        if (crop === "tomato") {
          branch(b, [px, y, pz], [px + sign * 0.04, y - 0.045, pz + 0.06], 0.005, leaf);
          ball(b, [0.036, 0.034, 0.034], red, [px + sign * 0.04, y - 0.045, pz + 0.075]);
          ball(b, [0.026, 0.008, 0.02], darkLeaf, [px + sign * 0.04, y - 0.009, pz + 0.075]);
        } else if (crop === "cucumber") {
          ball(
            b,
            [0.026, 0.076, 0.027],
            "#4b8c43",
            [px + sign * 0.032, y - 0.05, pz + 0.06],
            sign * 0.3,
          );
          ball(
            b,
            [0.011, 0.053, 0.008],
            "#7eb44a",
            [px + sign * 0.022, y - 0.05, pz + 0.082],
            sign * 0.3,
          );
        } else {
          ball(b, [0.023, 0.054, 0.017], "#9bc452", [px + 0.044, y - 0.04, pz + 0.055], -0.4);
          for (const d of [-0.025, 0, 0.025])
            ball(b, [0.012, 0.012, 0.007], "#b8d46e", [
              px + 0.044 + d * 0.3,
              y - 0.04 + d,
              pz + 0.068,
            ]);
        }
      }
    }
  }
  if (season === "summer" && stage > 0) {
    b.box([0.24, 0.025, 0.022], trellis, [x, h + 0.05, z]);
    for (const y of [0.32, 0.49]) b.box([0.23, 0.014, 0.014], "#b39a69", [x, y, z + 0.015]);
  }
}
function carrot(
  b: ToyBuilder,
  session: GardenSession,
  plot: GardenPlotIndex,
  x: number,
  z: number,
) {
  if (session.season === "winter" || gardenHarvested(session, plot)) return;
  if (session.season === "spring" && session.plots[plot] === 0) return;
  for (const [dx, dz] of [
    [-0.1, -0.08],
    [0.1, -0.08],
    [-0.1, 0.09],
    [0.1, 0.09],
  ] as const) {
    if (session.season === "autumn")
      b.add(new T.ConeGeometry(0.038, 0.15, 8), "#e78a42", [x + dx, 0.19, z + dz], [Math.PI, 0, 0]);
    for (const s of [-1, 0, 1])
      blade(b, x + dx + s * 0.022, 0.235, z + dz, 0.7 + s, 0.95, s === 0 ? lightLeaf : leaf);
  }
}
const expandedX = (x: number) => x * 2.25 - 0.55;

function greenhouseFrame(b: ToyBuilder) {
  const x = expandedX(0.42),
    z = 0.21,
    y = 1.0,
    h = 1.27,
    half = 0.43,
    d = 0.4;
  const frame = "#d1d9c5";
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.box([0.035, y, 0.035], frame, [x + sx * half, y / 2 + 0.12, z + sz * d]);
      branch(b, [x + sx * half, y + 0.12, z + sz * d], [x, h + 0.12, z + sz * d], 0.017, frame);
    }
    b.box([0.035, 0.035, 2 * d], frame, [x + sx * half, y + 0.12, z]);
    b.box([0.035, 0.035, 2 * d], frame, [x + sx * half, 0.15, z]);
    b.box([0.028, 0.62, 0.028], frame, [x + sx * half, 0.78, z]);
  }
  b.box([0.035, 0.035, 2 * d], frame, [x, h + 0.12, z]);
  b.box([2 * half, 0.035, 0.035], frame, [x, y + 0.12, z - d]);
  // One open front gives the player a clear view of ripe plants.
  b.box([2 * half, 0.035, 0.035], frame, [x, 0.15, z - d]);
}
/** Optional transparent side/roof panes are separate from the opaque garden.
 * No roof across the access aisle or terrain-footprint change. */
export function gardenGlassGeometry() {
  const b = new ToyBuilder(),
    glass = "#a9d8d1",
    x = expandedX(0.42);
  b.box([0.008, 0.95, 0.76], glass, [x + 0.43, 0.625, 0.21]);
  b.box([0.008, 0.95, 0.76], glass, [x - 0.43, 0.625, 0.21]);
  b.box([0.5, 0.009, 0.76], glass, [x + 0.215, 1.255, 0.21], [0, 0, -0.56]);
  return b.finish();
}

export function gardenGeometry(session: GardenSession) {
  const b = new ToyBuilder();
  // The existing connected east-village grade pad extends along local X.
  // Widen AWAY from the original approach at +1.35; terrain/seed unchanged.
  const width = 2.925,
    cx = -0.55;
  b.box([width - 0.16, 0.082, 1.14], "#78563c", [cx, 0.041, 0]);
  for (const x of [cx - width / 2 + 0.04, cx + width / 2 - 0.04])
    b.box([0.08, 0.16, 1.3], wood, [x, 0.08, 0]);
  for (const z of [-0.61, 0.61]) b.box([width - 0.16, 0.16, 0.08], wood, [cx, 0.08, z]);
  for (const x of [-0.21, 0.21]) b.box([0.035, 0.09, 1.17], wood, [expandedX(x), 0.09, 0]);
  for (const z of [-0.21, 0.21]) b.box([width - 0.14, 0.09, 0.03], wood, [cx, 0.09, z]);
  for (const plot of gardenPlots) {
    const [crop, px, z] = plots[plot],
      x = expandedX(px),
      stage = session.plots[plot]!,
      season = session.season;
    const steps = gardenTasks(season, plot);
    const tended = stage > 0;
    const cleared = steps.indexOf("clear") >= 0 && stage > steps.indexOf("clear");
    const soil = season === "winter" && !tended ? "#edf6fa" : tended ? "#413329" : earth;
    b.box([0.9, 0.043, 0.39], soil, [x, 0.121, z]);
    if (season === "winter" && !tended) ball(b, [0.16, 0.04, 0.16], "#f7fbff", [x, 0.157, z]);
    if (tended) {
      // A slatted stake and freshly worked ground visibly identify plots tended this season.
      b.box([0.095, 0.016, 0.025], "#b69c67", [x - 0.13, 0.147, z + 0.15]);
      for (const d of [-0.1, 0, 0.1])
        b.box([0.12, 0.01, 0.012], "#806348", [x + d, 0.149, z - 0.13]);
    }
    if (plot < 3) orchard(b, session, plot, crop, x, z);
    else if (season === "winter" || cleared || (season === "autumn" && crop !== "carrot")) continue;
    else if (crop === "strawberry" || crop === "wild-strawberry") {
      berries(b, session, plot, crop, x - 0.22, z);
      berries(b, session, plot, crop, x + 0.22, z);
    } else if (crop === "carrot") {
      carrot(b, session, plot, x - 0.22, z);
      carrot(b, session, plot, x + 0.22, z);
    } else {
      vine(b, session, plot, crop, x - 0.21, z);
      vine(b, session, plot, crop, x + 0.21, z);
    }
  }
  greenhouseFrame(b);
  return b.finish();
}
