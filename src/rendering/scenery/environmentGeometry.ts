import * as THREE from "three";
import type { AssetManifestEntry } from "../../domain/world/types";
import { board, combine, painted, tone, type Part, type Vec3 } from "./environmentMesh";

export type EnvironmentLod = AssetManifestEntry["lods"][number]["level"];
function taperedBranch(from: Vec3, to: Vec3, radius: number, color: string): Part {
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const delta = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(radius * 0.46, radius, delta.length(), 7);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize()),
  );
  geometry.translate(...start.add(end).multiplyScalar(0.5).toArray());
  return { geometry, color };
}

// A needle spray is a closed elongated cross-section, broader in the middle and
// tapered at the woody attachment and outer tip. Several irregular sprays
// overlap across tiers, making a natural conifer silhouette without individual needles.
function needleSpray(from: Vec3, to: Vec3, width: number, depth: number, color: string): Part {
  const a = new THREE.Vector3(...from),
    b = new THREE.Vector3(...to);
  const axis = b.clone().sub(a).normalize();
  const side = new THREE.Vector3(-axis.z, 0, axis.x).normalize();
  const up = axis.clone().cross(side).normalize();
  const mid = a.clone().lerp(b, 0.43),
    shoulder = a.clone().lerp(b, 0.72);
  const p = [
    a,
    mid.clone().addScaledVector(side, width),
    mid.clone().addScaledVector(up, depth),
    mid.clone().addScaledVector(side, -width),
    mid.clone().addScaledVector(up, -depth * 0.55),
    shoulder.clone().addScaledVector(side, width * 0.55),
    shoulder.clone().addScaledVector(up, depth * 0.62),
    shoulder.clone().addScaledVector(side, -width * 0.55),
    shoulder.clone().addScaledVector(up, -depth * 0.38),
    b,
  ];
  const indices: number[] = [];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    indices.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 5 + i, 1 + j, 5 + j, 5 + i, 5 + i, 5 + j, 9);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      p.flatMap((v) => v.toArray()),
      3,
    ),
  );
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return { geometry, color, variation: 0.035 };
}
function canopyLobe(position: Vec3, scale: Vec3, shade: string, seed: number, detail: 0 | 1): Part {
  const geometry = new THREE.IcosahedronGeometry(1, detail),
    p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const d = 1 + 0.13 * Math.sin(x * 5.7 + y * 6.2 + seed) * Math.cos(z * 4.9 - y * 3.1 + seed);
    p.setXYZ(i, x * d, y * d, z * d);
  }
  const n = geometry.getAttribute("normal");
  for (let i = 0; i < p.count; i++) {
    const normal = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).normalize();
    n.setXYZ(i, normal.x, normal.y, normal.z);
  }
  return {
    ...painted(geometry, shade, position, [0.05, Math.sin(seed) * 0.55, 0.09], scale),
    variation: 0.04,
  };
}
export function createTreeGeometry(kind: "spruce" | "birch", seed: number): THREE.BufferGeometry {
  const k = Number.isFinite(seed) ? seed : 0;
  const parts: Part[] = [];
  if (kind === "spruce") {
    parts.push({
      ...painted(new THREE.CylinderGeometry(0.07, 0.22, 2.4, 8), "#79543a", [0, 1.2, 0]),
      variation: 0.04,
    });
    // Asymmetrical buttress roots are part of the one merged visual asset.
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + k * 0.31;
      parts.push(
        taperedBranch([0, 0.27, 0], [Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3], 0.09, "#76513a"),
      );
    }
    const tiers = [
      [1.02, 1.45, 0.8, "#204d36"],
      [0.91, 1.91, 1.27, "#2d6542"],
      [0.74, 2.36, 1.82, "#386d45"],
      [0.54, 2.83, 2.33, "#487d4a"],
      [0.315, 3.15, 2.82, "#628e4e"],
    ] as const;
    for (const [t, [radius, y, tipY, shade]] of tiers.entries()) {
      parts.push(
        painted(
          new THREE.ConeGeometry(radius * 0.57, Math.min(0.94, (3.49 - y - 0.14) * 2), 7),
          tone(shade, -0.025),
          [0, y + 0.14, 0],
        ),
      );
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI * 2) / 6 + t * 0.47 + k * 0.19;
        const length = radius * (0.89 + 0.1 * Math.sin(k * 1.1 + j * 2.7 + t));
        parts.push(
          needleSpray(
            [Math.cos(a) * 0.045, y + 0.08, Math.sin(a) * 0.045],
            [Math.cos(a) * length, tipY + 0.11 * Math.sin(k + j * 3.1), Math.sin(a) * length],
            length * 0.44,
            length * 0.32,
            tone(shade, 0.028 * Math.sin(k + j * 2.2 + t)),
          ),
        );
      }
    }
    // Small upright evergreen leader, exact previous maximum-height envelope.
    parts.push(painted(new THREE.ConeGeometry(0.19, 0.62, 8), "#6e995a", [0, 3.17, 0]));
  } else {
    const trunk = new THREE.CylinderGeometry(0.05, 0.17, 2.83, 10);
    const vertex = trunk.getAttribute("position");
    for (let i = 0; i < vertex.count; i++) {
      const t = (vertex.getY(i) + 1.415) / 2.83;
      vertex.setX(i, vertex.getX(i) + Math.sin(t * 2.9 + k * 0.2) * 0.1 * t);
      vertex.setZ(i, vertex.getZ(i) + Math.sin(t * 4.1 + k * 0.11) * 0.08 * t);
    }
    trunk.computeVertexNormals();
    parts.push({ ...painted(trunk, "#e4dbc4", [0, 1.415, 0]), variation: 0.035 });
    const branches: Vec3[] = [
      [-0.5, 2.44, -0.22],
      [0.47, 2.66, 0.08],
      [-0.18, 2.96, 0.21],
      [0.13, 3.07, -0.32],
    ];
    branches.forEach((tip, i) => {
      parts.push(taperedBranch([0, 1.2 + i * 0.27, 0], tip, 0.075 - i * 0.012, "#d9cdb5"));
      for (let j = 0; j < 4; j++) {
        const a = k * 0.1 + (j * Math.PI) / 2 + i * 0.65;
        const pos: Vec3 = [
          tip[0] + Math.cos(a) * 0.2,
          tip[1] + 0.06 + Math.sin(j * 2.9 + i) * 0.15,
          tip[2] + Math.sin(a) * 0.21,
        ];
        parts.push(
          canopyLobe(
            pos,
            [0.33, 0.27, 0.34],
            ["#849c4f", "#9bb962", "#6e9846", "#a6bd6b"][j],
            k + i * 5 + j,
            j === 0 ? 1 : 0,
          ),
        );
      }
    });
    // Irregular ink-like bark scars use single quads rather than box solids.
    for (let i = 0; i < 19; i++) {
      const a = k + i * 2.399963,
        y = 0.21 + i * 0.125,
        t = y / 2.83,
        radius = 0.17 - (0.17 - 0.05) * t + 0.004;
      const cx = Math.sin(t * 2.9 + k * 0.2) * 0.1 * t,
        cz = Math.sin(t * 4.1 + k * 0.11) * 0.08 * t;
      const spot = new THREE.PlaneGeometry(0.067 + 0.025 * (i % 3), 0.019 + 0.013 * (i % 3));
      parts.push(
        painted(
          spot,
          "#575349",
          [cx + Math.sin(a) * radius, y, cz + Math.cos(a) * radius],
          [0, a, ((i % 3) - 1) * 0.18],
        ),
      );
    }
  }
  return combine(parts);
}

// The orchard combines a recognizable wide, low deciduous crown and visible
// red fruit. Each tier uses one merged body, with identical ground-center
// pivot and trunk footprint. Leaf and fruit density varies, not placement.
export function createAppleTreeGeometry(lod: EnvironmentLod, seed: number): THREE.BufferGeometry {
  const safeSeed = Number.isFinite(seed) ? seed : 0;
  const parts: Part[] = [
    painted(
      new THREE.CylinderGeometry(0.095, 0.19, 1.77, lod === "high" ? 12 : 8),
      "#715139",
      [0, 0.885, 0],
    ),
  ];
  if (lod !== "low")
    for (let root = 0; root < (lod === "high" ? 4 : 2); root++) {
      const a = root * Math.PI * 0.5 + safeSeed * 0.13;
      parts.push(
        taperedBranch(
          [0, 0.27, 0],
          [Math.cos(a) * 0.25, 0.04, Math.sin(a) * 0.25],
          0.075,
          "#79573f",
        ),
      );
    }
  const branchTips: Vec3[] = [
    [-0.64, 2.12, 0.07],
    [0.64, 2.15, 0.12],
    [0.01, 2.36, -0.35],
    [0.1, 2.0, 0.48],
  ];
  const branchCount = lod === "low" ? 2 : lod === "medium" ? 3 : 4;
  branchTips.slice(0, branchCount).forEach((tip, index) => {
    parts.push(taperedBranch([0, 1.02 + index * 0.12, 0], tip, 0.095 - index * 0.012, "#79563b"));
  });
  const crowns: { position: Vec3; scale: Vec3; color: string }[] = [
    { position: [-0.46, 2.05, 0], scale: [0.68, 0.61, 0.73], color: "#68934c" },
    { position: [0.46, 2.05, 0.02], scale: [0.68, 0.59, 0.73], color: "#769c4e" },
    { position: [0, 2.39, -0.1], scale: [0.73, 0.55, 0.7], color: "#8aac59" },
    { position: [0.03, 1.83, 0.42], scale: [0.61, 0.49, 0.55], color: "#5c8645" },
    { position: [-0.12, 2.17, -0.45], scale: [0.63, 0.51, 0.54], color: "#72974f" },
  ];
  // Keep each silhouette-defining lobe even at low detail; reduce tessellation
  // and small branches/fruit instead of shrinking the crown footprint.
  crowns.forEach(({ position, scale, color }, index) => {
    parts.push(
      canopyLobe(
        position,
        [scale[0] * 0.94, scale[1] * 0.95, scale[2] * 0.94],
        color,
        safeSeed + index,
        lod === "high" ? 1 : 0,
      ),
    );
  });
  if (lod !== "low") {
    const count = lod === "high" ? 8 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + safeSeed * 0.17;
      parts.push(
        canopyLobe(
          [Math.cos(a) * 0.66, 2.1 + 0.19 * Math.sin(i * 2.4 + safeSeed), Math.sin(a) * 0.61],
          [0.31, 0.27, 0.29],
          tone("#779e51", 0.04 * Math.sin(i * 2.1)),
          safeSeed + i * 3,
          0,
        ),
      );
    }
  }
  // Every tier retains red fruit at exposed outer-crown anchors, so this
  // never becomes an indistinguishable decorative broadleaf at distance.
  const fruitAnchors: Vec3[] = [
    [-0.88, 1.8, 0.48],
    [0.83, 1.84, 0.59],
    [-0.25, 1.72, 0.92],
    [0.22, 2.38, 0.68],
    [1.01, 2.05, -0.15],
    [-0.94, 2.3, -0.3],
    [0.4, 1.84, -0.88],
    [-0.42, 2.2, -0.84],
  ];
  const fruitCount = lod === "high" ? 8 : lod === "medium" ? 6 : 4;
  fruitAnchors.slice(0, fruitCount).forEach((position, index) => {
    const shade = Math.sin(safeSeed + index * 1.81) > 0 ? "#d84d3e" : "#b83229";
    const size = 0.137 + 0.009 * Math.sin(safeSeed * 0.7 + index * 1.17);
    parts.push(
      painted(
        new THREE.IcosahedronGeometry(size, lod === "high" ? 1 : 0),
        shade,
        position,
        [0.05, 0.18, 0.08],
        [1, 0.93, 1],
      ),
    );
    if (lod === "high")
      parts.push(
        painted(
          new THREE.CylinderGeometry(0.012, 0.014, 0.055, 5),
          "#765336",
          [position[0], position[1] + size, position[2]],
          [0, 0, 0.22],
        ),
      );
  });
  return combine(parts);
}

// Two curved and tapered leaf ribbons, viewed from either side. Each is a thin
// double-sided surface rendered with DoubleSide on its foliage material.
function tulipLeaf(side: number, height: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= 8; row++) {
    const t = row / 8;
    const width = (0.008 + 0.065 * Math.sin(Math.PI * t)) * (1 - 0.78 * t);
    for (let column = 0; column <= 4; column++) {
      const u = (column / 4) * 2 - 1;
      positions.push(
        side * (0.02 + 0.22 * Math.sin(t * 1.4)),
        0.1 + height * (t - t * t * 0.28) + 0.016 * (1 - u * u),
        width * u + 0.06 * Math.sin(t * 2),
      );
    }
  }
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 4; column++) {
      const a = row * 5 + column;
      indices.push(a, a + 1, a + 5, a + 1, a + 6, a + 5);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createTulipFoliageGeometry(): THREE.BufferGeometry {
  return combine([
    painted(new THREE.CylinderGeometry(0.018, 0.026, 0.7, 8), "#46763b", [0, 0.35, 0]),
    { geometry: tulipLeaf(-1, 0.57), color: "#689c4c" },
    { geometry: tulipLeaf(1, 0.63).rotateY(0.42), color: "#8ab35c" },
  ]);
}

// Six petal-shaped connected strips form a deeply cupped flower silhouette.
// A light tip and shaded base are baked per vertex; instanceColor chooses hue.
export function createTulipBloomGeometry(): THREE.BufferGeometry {
  const segments = 36;
  const rings = 8;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring <= rings; ring++) {
    const t = ring / rings;
    for (let segment = 0; segment < segments; segment++) {
      const a = segment * ((Math.PI * 2) / segments);
      const lobes = Math.cos(6 * a);
      const radius = (0.035 + 0.12 * Math.sin(t * Math.PI * 0.73)) * (1 + 0.09 * lobes * t);
      positions.push(
        radius * Math.cos(a),
        0.68 + t * 0.24 + 0.021 * lobes * t ** 4,
        radius * Math.sin(a),
      );
      const shade = 0.64 + 0.29 * t + 0.07 * lobes * t;
      colors.push(shade, shade, shade);
    }
  }
  for (let ring = 0; ring < rings; ring++) {
    for (let segment = 0; segment < segments; segment++) {
      const a = ring * segments + segment;
      const b = ring * segments + ((segment + 1) % segments);
      const c = a + segments;
      const d = b + segments;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createBarnGeometry(color: string, roofColor: string): THREE.BufferGeometry {
  const parts: Part[] = [
    { ...board([2.8, 1.98, 2.2], color, [0, 1.21, 0]), variation: 0.012 },
    { ...board([2.8, 0.22, 2.2], "#908779", [0, 0.11, 0]), variation: 0.045 },
  ];
  // Uneven mortar joints at the foundation, inset within the pre-existing footprint.
  for (const z of [-1.104, 1.104]) {
    for (let i = 0; i < 8; i++) {
      const x = -1.24 + i * 0.35;
      if (z > 0 && Math.abs(x) < 0.45) continue;
      parts.push(
        painted(
          new THREE.PlaneGeometry(0.018, 0.18),
          "#625e54",
          [x, 0.11, z],
          [0, z < 0 ? Math.PI : 0, 0],
        ),
      );
    }
  }
  for (const x of [-1.404, 1.404])
    for (let i = 0; i < 6; i++)
      parts.push(
        painted(
          new THREE.PlaneGeometry(0.02, 0.18),
          "#625e54",
          [x, 0.11, -0.9 + i * 0.36],
          [0, x > 0 ? Math.PI / 2 : -Math.PI / 2, 0],
        ),
      );
  // Swedish vertical timber siding. Small battens change shade but not the
  // original 2.8 x 2.2 footprint, door location, or 3.3-unit silhouette.
  for (let index = 0; index < 13; index++) {
    const x = -1.32 + index * 0.22;
    for (const z of [-1.108, 1.108]) {
      if (z > 0 && Math.abs(x) < 0.49) continue;
      parts.push(board([0.045, 1.93, 0.032], tone(color, ((index % 3) - 1) * 0.055), [x, 1.2, z]));
    }
  }
  for (let index = 0; index < 10; index++) {
    const z = -0.99 + index * 0.22;
    for (const x of [-1.408, 1.408])
      parts.push(board([0.032, 1.93, 0.045], tone(color, ((index % 3) - 1) * 0.055), [x, 1.2, z]));
  }
  for (const x of [-1.38, 1.38]) {
    for (const z of [-1.095, 1.095]) parts.push(board([0.12, 2.2, 0.12], "#e8dbc4", [x, 1.1, z]));
  }
  const rise = 1.06;
  const half = 1.55;
  const pitch = Math.atan2(rise, half);
  const slope = Math.hypot(rise, half);
  for (const side of [-1, 1]) {
    parts.push(
      board(
        [slope, 0.11, 2.42],
        roofColor,
        [(side * half) / 2, 2.18 + rise / 2, 0],
        [0, 0, -side * pitch],
      ),
    );
    // Standing seams add fine roof rhythm with no extra mesh draw calls.
    for (let index = 0; index < 7; index++) {
      parts.push(
        board(
          [slope * 0.97, 0.025, 0.026],
          tone(roofColor, 0.075),
          [(side * half) / 2, 2.25 + rise / 2, -1.04 + index * 0.345],
          [0, 0, -side * pitch],
        ),
      );
    }
  }
  const gable = new THREE.Shape();
  gable.moveTo(-1.43, 0);
  gable.lineTo(1.43, 0);
  gable.lineTo(0, rise);
  gable.closePath();
  for (const z of [-1.105, 1.065])
    parts.push(
      painted(new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false }), color, [
        0,
        2.16,
        z,
      ]),
    );
  parts.push(board([0.16, 0.1, 2.5], tone(roofColor, -0.045), [0, 3.28, 0]));
  // Fascia, eaves and old iron fittings add deep shadows without expanding collider.
  for (const side of [-1, 1]) {
    for (const z of [-1.193, 1.193])
      parts.push(
        board(
          [slope, 0.063, 0.071],
          "#e7d4b8",
          [(side * half) / 2, 2.1 + rise / 2, z],
          [0, 0, -side * pitch],
        ),
      );
    parts.push(board([0.09, 0.12, 2.37], "#503e32", [side * 1.52, 2.1, 0]));
    for (const y of [0.48, 1.19])
      parts.push(board([0.19, 0.058, 0.018], "#3b3d39", [side * 0.335, y, 1.221]));
    // Small lateral ventilation window with inset glazing and horizontal frame.
    const sign = side > 0 ? 1 : -1;
    for (const [color, w, h, depth] of [
      ["#eaddc2", 0.52, 0.52, 0.028],
      ["#354b4a", 0.42, 0.42, 0.04],
    ] as const)
      parts.push(board([depth, h, w], color, [side * (1.428 + depth * 0.5), 1.53, -0.42]));
    parts.push(board([0.071, 0.046, 0.53], "#eaddc2", [sign * 1.45, 1.53, -0.42]));
  }

  parts.push(board([0.8, 1.56, 0.08], "#4e3426", [0, 0.81, 1.14]));
  for (const x of [-0.42, 0.42])
    parts.push(board([0.075, 1.68, 0.095], "#dfd0b4", [x, 0.85, 1.14]));
  parts.push(board([0.92, 0.075, 0.095], "#dfd0b4", [0, 1.65, 1.14]));
  parts.push(board([0.07, 1.49, 0.025], "#a27f55", [0, 0.82, 1.195]));
  for (const angle of [-0.43, 0.43])
    parts.push(board([0.075, 1.52, 0.03], "#986b48", [0, 0.82, 1.2], [0, 0, angle]));
  parts.push(painted(new THREE.TorusGeometry(0.055, 0.014, 5, 10), "#c2af8a", [0.22, 0.85, 1.205]));
  parts.push(board([0.38, 0.32, 0.035], "#ebdec0", [0, 2.46, 1.16]));
  parts.push(board([0.29, 0.23, 0.045], "#343b37", [0, 2.46, 1.185]));
  for (const y of [2.41, 2.5]) parts.push(board([0.29, 0.022, 0.018], "#a48c6a", [0, y, 1.21]));
  return combine(parts);
}

// A compact glasshouse / garden lodge with painted timber, mullions, sash
// frames and standing seams. Original lodge footprint and ridge are retained.
export function createGardenHouseGeometry(): THREE.BufferGeometry {
  const parts: Part[] = [
    { ...board([7.6, 0.22, 4.8], "#c2b49a", [0, 0.12, 0]), variation: 0.05 },
    { ...board([4.8, 2.96, 3.2], "#e9dfc6", [0, 1.84, 0]), variation: 0.015 },
    board([4.88, 0.14, 3.22], "#82796c", [0, 0.27, 0]),
    board([4.94, 0.09, 3.27], "#f0e9d8", [0, 0.36, 0]),
  ];
  for (const x of [-2.15, 2.15]) {
    parts.push(board([1.6, 2.3, 2.1], "#efe7d6", [x, 1.28, 0]));
    parts.push(board([1.85, 0.12, 2.34], "#b94b49", [x, 2.47, 0]));
    parts.push(board([1.46, 1.58, 0.1], "#a5c9b2", [x, 1.42, 1.08]));
    for (const offset of [-0.74, 0, 0.74])
      parts.push(board([0.075, 1.62, 0.12], "#fff3dc", [x + offset, 1.42, 1.15]));
    for (const y of [0.61, 1.42, 2.23])
      parts.push(board([1.56, 0.075, 0.12], "#fff3dc", [x, y, 1.15]));
  }
  const half = 1.79,
    rise = 0.64,
    pitch = Math.atan2(rise, half),
    slope = Math.hypot(half, rise);
  for (const side of [-1, 1]) {
    parts.push(
      board(
        [5.3, 0.15, slope],
        "#b94b49",
        [0, 3.24 + rise / 2, (side * half) / 2],
        [side * pitch, 0, 0],
      ),
    );
    // Rectangular clay tiles, staggered row by row with curved leading lips. Each
    // tile is a four-triangle relief patch; all are merged into one opaque mesh.
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 13; col++) {
        const width = 5.23 / 13,
          length = (slope * 0.94) / 5;
        const x = -2.615 + (col + 0.5) * width;
        const v = -slope * 0.47 + (row + 0.5) * length;
        const y = 3.24 + rise / 2 + 0.088 - v * Math.sin(side * pitch);
        const z = (side * half) / 2 + v * Math.cos(side * pitch);
        const geom = new THREE.BufferGeometry();
        geom.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(
            [
              -width * 0.49,
              0,
              -length * 0.5,
              0,
              0.037,
              -length * 0.5,
              width * 0.49,
              0,
              -length * 0.5,
              -width * 0.49,
              0.012,
              length * 0.5,
              0,
              0.05,
              length * 0.5,
              width * 0.49,
              0.012,
              length * 0.5,
            ],
            3,
          ),
        );
        geom.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5]);
        geom.computeVertexNormals();
        parts.push(
          painted(
            geom,
            tone("#b34c43", 0.04 * Math.sin(row * 3.4 + col * 1.7)),
            [x, y, z],
            [side * pitch, 0, 0],
          ),
        );
      }
    }
    for (const x of [-2.64, 2.64])
      parts.push(
        board(
          [0.07, 0.095, slope],
          "#f2dfbd",
          [x, 3.22 + rise / 2, (side * half) / 2],
          [side * pitch, 0, 0],
        ),
      );
  }
  parts.push(board([5.38, 0.11, 0.18], "#8d3437", [0, 3.95, 0]));
  const gable = new THREE.Shape();
  gable.moveTo(-1.65, 0);
  gable.lineTo(1.65, 0);
  gable.lineTo(0, rise);
  gable.closePath();
  for (const x of [-2.43, 2.38])
    parts.push(
      painted(
        new THREE.ExtrudeGeometry(gable, { depth: 0.05, bevelEnabled: false }),
        "#efe4ce",
        [x, 3.25, 0],
        [0, Math.PI / 2, 0],
      ),
    );
  // Siding only along exposed flanks, frame shadows around main front windows.
  for (let index = 0; index < 18; index++) {
    const offset = -2.29 + index * 0.27;
    for (const z of [-1.61, 1.61]) {
      if (z > 0 && Math.abs(offset) < 1.95) continue;
      parts.push(board([0.033, 3.14, 0.035], "#e4d7bf", [offset, 1.72, z]));
    }
  }
  for (const x of [-1.37, 1.37]) {
    parts.push(board([0.81, 1.03, 0.09], "#8d7762", [x, 1.82, 1.65]));
    parts.push(board([0.72, 0.94, 0.1], "#b3d2db", [x, 1.82, 1.71]));
    for (const offset of [-0.37, 0, 0.37])
      parts.push(board([0.046, 1.04, 0.12], "#fff5df", [x + offset, 1.82, 1.76]));
    for (const y of [1.32, 1.82, 2.32])
      parts.push(board([0.81, 0.046, 0.12], "#fff5df", [x, y, 1.76]));
    parts.push(board([0.92, 0.08, 0.21], "#ddc9aa", [x, 1.28, 1.8]));
  }
  parts.push(board([1.06, 1.86, 0.12], "#7d5540", [0, 0.98, 1.68]));
  parts.push(board([0.72, 0.6, 0.07], "#a5c4c6", [0, 1.46, 1.76]));
  for (const offset of [-0.53, 0, 0.53])
    parts.push(
      board([0.08, offset === 0 ? 0.66 : 1.95, 0.1], "#f1e4cb", [
        offset,
        offset === 0 ? 1.46 : 0.99,
        1.77,
      ]),
    );
  parts.push(board([1.16, 0.08, 0.1], "#f1e4cb", [0, 1.94, 1.78]));
  parts.push(board([0.76, 0.065, 0.1], "#f1e4cb", [0, 1.46, 1.78]));
  parts.push(painted(new THREE.SphereGeometry(0.045, 10, 8), "#d5af5d", [0.39, 0.95, 1.795]));
  // Shallow lintels, sill boxes, six panes, dark hinges and porch deck.
  for (const x of [-1.37, 1.37]) {
    parts.push(board([1.04, 0.1, 0.26], "#f2ebd6", [x, 2.4, 1.78]));
    parts.push(board([0.91, 0.16, 0.29], "#725c42", [x, 1.17, 1.83]));
    parts.push(board([0.87, 0.07, 0.27], "#433e32", [x, 1.26, 1.83]));
    for (let i = 0; i < 5; i++)
      parts.push(
        painted(
          new THREE.IcosahedronGeometry(0.11, 0),
          i % 2 ? "#a35c79" : "#6e9950",
          [x - 0.34 + i * 0.17, 1.34 + 0.035 * (i % 2), 1.84],
          [0, 0, 0],
          [0.9, 1, 0.75],
        ),
      );
  }
  for (const x of [-0.61, 0.61]) parts.push(board([0.085, 1.9, 0.09], "#f2e5c7", [x, 1.25, 2.1]));
  parts.push(board([1.52, 0.12, 0.87], "#b34c43", [0, 2.23, 1.94], [0.17, 0, 0]));
  parts.push(board([1.57, 0.065, 0.09], "#f0e8d5", [0, 2.19, 2.36]));
  // French door-like brass hinges and side porch trim remain original material.
  for (const y of [0.54, 1.66]) parts.push(board([0.12, 0.046, 0.03], "#4c4434", [-0.39, y, 1.78]));
  parts.push(board([2.12, 0.14, 0.74], "#e7dcc3", [0, 0.22, 2.05]));
  parts.push(board([1.65, 0.1, 0.42], "#cebea4", [0, 0.13, 2.45]));
  return combine(parts);
}

/** A distinct orchard greenhouse, not the existing lodge. The +Z front doorway
 * stays physically open in every tier. The glass is a separate translucent
 * surface batch; the timber/frame and foundation form one opaque batch. */
export function createGreenhouseGeometry(lod: EnvironmentLod): {
  frame: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
} {
  const frame: Part[] = [];
  const glass: Part[] = [];
  const timber = "#e4d8b9";
  const trim = "#78917c";
  const base = "#a69b83";
  const pane = "#a8d1c8";
  const halfX = 2.1,
    eave = 2.02,
    rise = 0.84;
  const pitch = Math.atan2(rise, halfX),
    slope = Math.hypot(halfX, rise);
  const entranceHalfWidth = 0.5;
  // Four foundation runs; front has an uninterrupted 1 m walking opening.
  for (const x of [-2.03, 2.03]) frame.push(board([0.14, 0.14, 3.2], base, [x, 0.07, 0]));
  frame.push(board([4.2, 0.14, 0.14], base, [0, 0.07, -1.53]));
  for (const side of [-1, 1])
    frame.push(
      board([halfX - entranceHalfWidth, 0.14, 0.14], base, [
        (side * (halfX + entranceHalfWidth)) / 2,
        0.07,
        1.53,
      ]),
    );
  // A small flush entrance sill can be stepped over; it is not an enclosed wall.
  frame.push(board([1.0, 0.025, 0.11], base, [0, 0.0125, 1.53]));
  for (const x of [-2.03, 2.03]) {
    for (const z of [-1.53, 1.53]) frame.push(board([0.12, eave, 0.12], timber, [x, eave / 2, z]));
    frame.push(board([0.11, 0.11, 3.14], trim, [x, eave, 0]));
    // Long side glass. Its frame spans from floor rail to eaves.
    glass.push(board([0.027, 1.82, 3.02], pane, [x, 1.11, 0]));
  }
  for (const z of [-1.53, 1.53]) frame.push(board([4.15, 0.11, 0.11], trim, [0, eave, z]));
  for (const side of [-1, 1]) {
    const x = (side * (halfX + entranceHalfWidth)) / 2;
    frame.push(board([0.095, 1.95, 0.12], timber, [side * 0.55, 0.975, 1.53]));
    glass.push(board([1.46, 1.82, 0.027], pane, [x, 1.11, 1.53]));
    frame.push(board([1.48, 0.065, 0.105], trim, [x, 0.18, 1.53]));
  }
  frame.push(board([1.14, 0.11, 0.12], trim, [0, 1.94, 1.53]));
  frame.push(board([4.06, 0.065, 0.105], trim, [0, 0.18, -1.53]));
  glass.push(board([4.02, 1.82, 0.027], pane, [0, 1.11, -1.53]));
  // Actual high / medium / low construction details; same exterior envelope,
  // same opening and structural silhouette at every tier.
  const postsZ = lod === "high" ? [-0.77, 0.77] : lod === "medium" ? [0] : [];
  for (const x of [-2.03, 2.03]) {
    for (const z of postsZ) frame.push(board([0.077, 1.86, 0.077], timber, [x, 1.11, z]));
    if (lod !== "low") frame.push(board([0.077, 0.07, 3.04], trim, [x, 1.1, 0]));
  }
  const rearPosts = lod === "high" ? [-1.38, 0, 1.38] : lod === "medium" ? [-1.02, 0, 1.02] : [0];
  for (const x of rearPosts) frame.push(board([0.071, 1.86, 0.077], timber, [x, 1.11, -1.53]));
  for (const side of [-1, 1]) {
    if (lod !== "low") frame.push(board([0.071, 1.86, 0.077], timber, [side * 1.28, 1.11, 1.53]));
    if (lod === "high") frame.push(board([1.46, 0.07, 0.105], trim, [side * 1.28, 1.1, 1.53]));
  }
  if (lod !== "low") frame.push(board([4.02, 0.07, 0.105], trim, [0, 1.1, -1.53]));
  for (const side of [-1, 1]) {
    // Two glazed slopes, no opaque roof. Rafters identify the silhouette.
    glass.push(
      board(
        [slope, 0.025, 3.12],
        pane,
        [(side * halfX) / 2, eave + rise / 2, 0],
        [0, 0, -side * pitch],
      ),
    );
    const rafters =
      lod === "high"
        ? [-1.55, -0.78, 0, 0.78, 1.55]
        : lod === "medium"
          ? [-1.55, 0, 1.55]
          : [-1.55, 1.55];
    for (const z of rafters)
      frame.push(
        board(
          [slope, 0.085, 0.075],
          timber,
          [(side * halfX) / 2, eave + rise / 2, z],
          [0, 0, -side * pitch],
        ),
      );
    if (lod === "high")
      frame.push(
        board([0.055, 0.07, 3.11], trim, [(side * halfX) / 2, eave + rise / 2 + 0.035, 0]),
      );
  }
  // Four high-tier diagonal braces replace four interior vertical mullions,
  // keeping the exact existing 722/554/422 catalog triangle ceilings intact.
  if (lod === "high") {
    for (const x of [-2.03, 2.03])
      for (const z of [-1.42, 1.42])
        frame.push(
          board(
            [0.065, 0.51, 0.063],
            tone(trim, -0.07),
            [x, 1.72, z],
            [z > 0 ? 0.52 : -0.52, 0, 0],
          ),
        );
  }
  frame.push(board([0.11, 0.105, 3.25], trim, [0, eave + rise, 0]));
  const gable = new THREE.Shape();
  gable.moveTo(-2.04, 0);
  gable.lineTo(2.04, 0);
  gable.lineTo(0, rise);
  gable.closePath();
  for (const z of [-1.53, 1.53]) {
    glass.push(painted(new THREE.ShapeGeometry(gable), pane, [0, eave, z]));
    frame.push(board([0.075, rise, 0.08], timber, [0, eave + rise / 2, z]));
  }
  return { frame: combine(frame), glass: combine(glass) };
}

export function createGroundGeometry(
  width: number,
  depth: number,
  centerX: number,
  centerZ: number,
  base: string,
): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(
    width,
    depth,
    Math.ceil(width / 2),
    Math.ceil(depth / 2),
  );
  const positions = geometry.getAttribute("position");
  const colors = new Float32Array(positions.count * 3);
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index) + centerX;
    const z = -positions.getY(index) + centerZ;
    // Continuous world-coordinate pattern avoids visible 42 m tile color seams.
    const noise =
      Math.sin(x * 0.42 + Math.sin(z * 0.22) * 1.2) * Math.cos(z * 0.36) * 0.022 +
      Math.sin(x * 0.075 - z * 0.11) * 0.028;
    new THREE.Color(base)
      .offsetHSL(0.006 * Math.sin(x * 0.18 + z * 0.23), noise * 0.45, noise)
      .toArray(colors, index * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}
