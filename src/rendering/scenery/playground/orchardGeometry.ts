import * as T from "three";
import { ToyBuilder } from "./toyGeometry";
import {
  type GardenSession,
  type GardenPlotIndex,
  gardenHarvested,
} from "../../../domain/activities/garden";
import {
  orchardTreeX,
  orchardLadderBaseZ,
  orchardLadderTopZ,
  orchardLadderHeight,
  orchardAppleFruit,
  orchardLowAppleFruit,
} from "../../../domain/activities/orchard";
type V = [number, number, number];
const bark = "#765237",
  wood = "#92683e",
  grass = "#71904c";
function branch(b: ToyBuilder, a: V, c: V, thickness: number, color = bark) {
  const start = new T.Vector3(...a),
    end = new T.Vector3(...c),
    dir = end.clone().sub(start);
  const mid = start.clone().addScaledVector(dir, 0.5);
  const rotation = new T.Euler().setFromQuaternion(
    new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize()),
  );
  b.add(
    new T.CylinderGeometry(thickness * 0.68, thickness, dir.length(), 9),
    color,
    [mid.x, mid.y, mid.z],
    [rotation.x, rotation.y, rotation.z],
  );
}
function fruitSphere(
  b: ToyBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  color: string,
  stretch = 1,
) {
  b.add(new T.SphereGeometry(1, 10, 7), color, [x, y, z], [0, 0, 0], [r, r * stretch, r]);
}
function fruit(
  b: ToyBuilder,
  plot: GardenPlotIndex,
  x: number,
  y: number,
  z: number,
  ripe: boolean,
) {
  if (plot === 0) {
    fruitSphere(b, x, y, z, ripe ? 0.12 : 0.065, ripe ? "#d54836" : "#b9cf62", 0.9);
    if (ripe) {
      b.ellipsoid([0.05, 0.06, 0.024], "#ed8752", [x - 0.045, y + 0.02, z + 0.092]);
      branch(b, [x, y + 0.105, z], [x + 0.015, y + 0.165, z], 0.009, wood);
      b.add(
        new T.SphereGeometry(1, 8, 4),
        "#6d9d4c",
        [x + 0.048, y + 0.15, z],
        [0, 0, -0.65],
        [0.062, 0.023, 0.021],
      );
    }
  } else if (plot === 1) {
    const r = ripe ? 0.105 : 0.06,
      color = ripe ? "#c8d55d" : "#a5c15e";
    fruitSphere(b, x, y, z, r, color, 1.05);
    fruitSphere(b, x, y + r * 0.8, z, r * 0.54, color, 1.3);
    branch(b, [x, y + r * 1.35, z], [x - 0.01, y + r * 1.62, z], 0.009, wood);
  } else {
    for (const s of [-1, 1]) {
      fruitSphere(b, x + s * 0.061, y, z, 0.063, "#c32e45");
      branch(b, [x + s * 0.06, y + 0.049, z], [x, y + 0.155, z], 0.007, "#58804b");
    }
  }
}
function blossom(b: ToyBuilder, x: number, y: number, z: number, pink: boolean) {
  const r = 0.058;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    b.add(
      new T.SphereGeometry(1, 7, 4),
      pink ? "#f3a9bc" : "#fff0e2",
      [x + Math.cos(a) * r, y + Math.sin(a) * r, z],
      [0, 0, a],
      [r * 0.7, r * 0.54, 0.018],
    );
  }
  fruitSphere(b, x, y, z + 0.019, 0.029, "#e7b65a", 0.78);
}
function lobe(
  b: ToyBuilder,
  x: number,
  y: number,
  z: number,
  scale: V,
  color: string,
  seed: number,
) {
  const geo = new T.IcosahedronGeometry(1, 1),
    p = geo.getAttribute("position");
  // Deterministic gentle canopy variation without adding draw calls or noise.
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i),
      py = p.getY(i),
      pz = p.getZ(i),
      k = 1 + 0.055 * Math.sin(px * 7 + py * 3 + pz * 5 + seed);
    p.setXYZ(i, px * k, py * k, pz * k);
  }
  p.needsUpdate = true;
  geo.computeVertexNormals();
  b.add(geo, color, [x, y, z], [0, 0.1 * seed, 0], scale);
}
function adultTree(
  b: ToyBuilder,
  session: GardenSession,
  plot: GardenPlotIndex,
  x: number,
  pickingAppleRemoved: boolean | "low" | "high",
) {
  const season = session.season,
    pear = plot === 1,
    cherry = plot === 2,
    height = pear ? 0.86 : cherry ? 0.69 : 1.03;
  const up = (y: number) => y * height;
  // The grown orchard now has genuinely mature trunks, a full crown, and
  // a low spreading scaffold dedicated to the physical picking ladder.
  branch(b, [x, 0.015, 0], [x - 0.06, up(1.95), 0.015], 0.29);
  branch(b, [x - 0.06, up(1.72), 0.015], [x + 0.08, up(4.55), -0.07], 0.19);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + plot * 0.4;
    branch(b, [x, 0.29, 0], [x + Math.cos(a) * 0.57, 0.04, Math.sin(a) * 0.57], 0.1);
  }
  const limbs: readonly V[] = [
    [-1.25, 4.12, 0.08],
    [1.32, 4.25, 0.12],
    [-0.38, 4.54, -1.02],
    [0.24, 3.38, 0.86],
    [0.15, 5.2, -0.14],
  ];
  for (const [i, [dx, y, dz]] of limbs.entries()) {
    const edge: V = [x + dx, up(y), dz];
    branch(b, [x, up(i === 3 ? 2.13 : 2.5 + i * 0.17), 0], edge, 0.17 - i * 0.018);
    branch(b, edge, [x + dx * 1.23, up(y + 0.38), dz * 1.22], 0.063);
    branch(b, edge, [x + dx * 0.73, up(y + 0.54), dz + 0.16], 0.055);
  }
  // The target apple hangs from a twig rather than floating inside the crown.
  if (plot === 0) {
    branch(
      b,
      [x + 0.24, up(3.38), 0.86],
      [x + orchardAppleFruit.x, orchardAppleFruit.y + 0.13, orchardAppleFruit.z],
      0.028,
    );
    branch(b, [x, 1.8, 0], [x - 0.47, 2.32, 1.07], 0.088);
    branch(
      b,
      [x - 0.47, 2.32, 1.07],
      [x + orchardLowAppleFruit.x, orchardLowAppleFruit.y + 0.13, orchardLowAppleFruit.z],
      0.024,
    );
  }
  if (season === "winter") {
    for (const [dx, y, dz] of limbs) {
      b.ellipsoid([0.14, 0.04, 0.11], "#ecf5f8", [x + dx * 0.88, up(y) + 0.04, dz]);
    }
    b.ellipsoid([0.68, 0.08, 0.61], "#eef7fa", [x, 0.1, 0]);
  } else {
    const hues =
      season === "autumn"
        ? ["#c29d4c", "#cbb454", "#d9ad54", "#a6a44e", "#bb8744"]
        : ["#558943", "#78a34e", "#83ad56", "#4f8040", "#6f9c4a"];
    const w = pear ? 0.84 : cherry ? 0.76 : 1;
    const masses: [number, number, number, V][] = [
      [-0.93, 4.42, 0.02, [0.94, 0.91, 1.0]],
      [0.94, 4.52, -0.04, [0.97, 0.88, 1.02]],
      [0.02, 5.15, -0.17, [1.0, 0.88, 1.04]],
      [0, 4.22, 0.71, [0.91, 0.64, 0.79]],
      [-0.16, 4.62, -0.71, [1.05, 0.86, 0.99]],
      [0.24, 3.55, 0.86, [0.4, 0.36, 0.38]],
    ];
    masses.forEach(([dx, y, z, scale], i) =>
      lobe(
        b,
        x + dx * w,
        Math.max(up(y), i === 5 ? 2.7 : 3.0 + scale[1] * height),
        z * (cherry ? 0.72 : 1),
        [scale[0] * w, scale[1] * height, scale[2] * (cherry ? 0.78 : 1)],
        hues[i % hues.length],
        plot * 7 + i,
      ),
    );
    for (let i = 0; i < 5; i++) {
      const a = i * 2.39 + plot * 0.3;
      lobe(
        b,
        x + Math.cos(a) * 1.19 * w,
        Math.max(3.35, up(4.66 + Math.sin(i * 1.8) * 0.39)),
        Math.sin(a) * (cherry ? 0.72 : 1.0),
        [0.49, 0.42 * height, 0.46],
        hues[(i + 2) % hues.length],
        i + plot * 13,
      );
    }
    if (season === "spring") {
      for (const [dx, dy, dz] of [
        [-1.4, 4.2, 0.79],
        [-0.35, 4.73, 1.4],
        [0.28, 3.55, 1.15],
        [1.2, 4.4, 0.94],
        [-0.52, 5.35, 0.75],
        [0.57, 5.15, 1.0],
      ] as const)
        blossom(b, x + dx * w, up(dy), dz, cherry);
    }
  }
  const ripe = cherry ? season === "summer" : season === "autumn";
  const young = !cherry && season === "summer";
  if ((ripe || young) && !gardenHarvested(session, plot)) {
    const anchors: V[] = [
      [orchardAppleFruit.x, orchardAppleFruit.y, orchardAppleFruit.z],
      [-1.23, 3.86, 0.83],
      [1.18, 3.96, 0.88],
      [-0.46, 3.78, 1.32],
      [-1.52, 4.63, 0.67],
      [1.47, 4.65, 0.61],
      [0.07, 5.1, 0.95],
      [-0.82, 3.85, -1.0],
      [0.82, 4.0, -1.15],
    ];
    anchors.forEach(([dx, y, z], i) => {
      if (
        plot === 0 &&
        i === 0 &&
        (pickingAppleRemoved === true || pickingAppleRemoved === "high") &&
        ripe
      )
        return;
      // The exact hand-pick fruit uses the public anchor, rather than a scaled position.
      const yy = plot === 0 && i === 0 ? y : up(y);
      fruit(b, plot, x + dx, yy, z, ripe);
    });
    if (plot === 0 && !(pickingAppleRemoved === "low" && ripe))
      fruit(
        b,
        plot,
        x + orchardLowAppleFruit.x,
        orchardLowAppleFruit.y,
        orchardLowAppleFruit.z,
        ripe,
      );
  }
  // Existing gardening chores show a tidy mulch ring and clearer soil.
  const tended = session.plots[plot]! > 0;
  b.add(new T.CylinderGeometry(0.65, 0.68, 0.045, 18), tended ? "#594631" : "#7b6649", [
    x,
    0.0225,
    0,
  ]);
  if (tended)
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      b.box(
        [0.15, 0.018, 0.055],
        "#a98454",
        [x + Math.cos(a) * 0.47, 0.058, Math.sin(a) * 0.47],
        [0, -a, 0],
      );
    }
}
function ladder(b: ToyBuilder, x: number) {
  for (const sign of [-1, 1])
    branch(
      b,
      [x + sign * 0.255, 0.035, orchardLadderBaseZ],
      [x + sign * 0.255, orchardLadderHeight, orchardLadderTopZ],
      0.045,
      wood,
    );
  for (let i = 1; i <= 8; i++) {
    const t = i / 9;
    b.box([0.56, 0.065, 0.082], "#bd925d", [
      x,
      orchardLadderHeight * t,
      orchardLadderBaseZ + (orchardLadderTopZ - orchardLadderBaseZ) * t,
    ]);
  }
}
function basket(b: ToyBuilder) {
  const x = 0.62,
    z = 1.1;
  // Hollow woven basket at the foot of the apple ladder.
  const profile = [
    [0, 0.035],
    [0.14, 0.035],
    [0.19, 0.08],
    [0.22, 0.22],
    [0.19, 0.22],
    [0.16, 0.1],
    [0, 0.07],
  ].map(([r, y]) => new T.Vector2(r, y));
  b.add(new T.LatheGeometry(profile, 24), "#ad7f48", [x, 0, z]);
  for (let i = 0; i < 3; i++)
    b.ring(0.151 + i * 0.029, 0.009, "#c89d60", [x, 0.08 + i * 0.065, z], [Math.PI / 2, 0, 0]);
  const pts: V[] = [
    [-0.19, 0.21, 0],
    [-0.12, 0.37, 0],
    [0, 0.42, 0],
    [0.12, 0.37, 0],
    [0.19, 0.21, 0],
  ];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1],
      c = pts[i];
    branch(b, [x + a[0], a[1], z + a[2]], [x + c[0], c[1], z + c[2]], 0.016, "#996a3b");
  }
}
/** Keepsake planted together: a real new little sapling and heart plaque,
 * only present when the durable shared-tree quest has been completed. */
function sharedSapling(b: ToyBuilder, session: GardenSession) {
  const x = 1.6,
    z = 0.9;
  b.add(new T.CylinderGeometry(0.26, 0.28, 0.045, 14), "#7e674b", [x, 0.0225, z]);
  branch(b, [x, 0.045, z], [x, 0.73, z], 0.041);
  branch(b, [x, 0.4, z], [x - 0.16, 0.69, z + 0.02], 0.024);
  branch(b, [x, 0.5, z], [x + 0.16, 0.77, z - 0.02], 0.021);
  if (session.season === "winter") {
    b.ellipsoid([0.24, 0.045, 0.22], "#f1f7f8", [x, 0.056, z]);
  } else {
    const color = session.season === "autumn" ? "#d2aa57" : "#81ad65";
    lobe(b, x - 0.11, 0.75, z, [0.17, 0.19, 0.14], color, 19);
    lobe(b, x + 0.12, 0.83, z - 0.01, [0.18, 0.19, 0.14], color, 20);
    lobe(b, x, 0.94, z, [0.17, 0.18, 0.14], color, 21);
  }
  // The stake and heart plaque face the orchard walking approach.
  branch(b, [x + 0.28, 0.02, z + 0.22], [x + 0.28, 0.61, z + 0.22], 0.025, wood);
  b.box([0.31, 0.18, 0.042], "#bd925d", [x + 0.28, 0.57, z + 0.22]);
  b.plate(
    [
      [0, -0.052],
      [-0.077, 0.025],
      [-0.065, 0.066],
      [-0.02, 0.066],
      [0, 0.036],
      [0.02, 0.066],
      [0.065, 0.066],
      [0.077, 0.025],
    ],
    0.012,
    "#c64e64",
    [x + 0.28, 0.58, z + 0.249],
  );
}

/** Adult-sized seasonal fruit trees with a real ladder and basket; actual
 * stored garden harvest state controls fruit visibility, not decorative props. */
export function orchardGeometry(
  session: GardenSession,
  pickingAppleRemoved: boolean | "low" | "high" = false,
  sharedTreePlanted = false,
) {
  const b = new ToyBuilder();
  for (let i = 0; i < orchardTreeX.length; i++) {
    adultTree(b, session, i as GardenPlotIndex, orchardTreeX[i], pickingAppleRemoved);
    // Seasonal orchard grasses around mulched root beds.
    if (session.season !== "winter")
      for (let j = 0; j < 5; j++) {
        const a = j * 2.3999 + i,
          xx = orchardTreeX[i] + Math.cos(a) * 0.85,
          zz = Math.sin(a) * 0.82;
        b.add(new T.ConeGeometry(0.035, 0.16, 4), grass, [xx, 0.08, zz], [0, 0, 0.23]);
      }
  }
  ladder(b, 0);
  basket(b);
  if (sharedTreePlanted) sharedSapling(b, session);
  return b.finish();
}
