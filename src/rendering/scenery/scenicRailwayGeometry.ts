import * as T from "three";
import {
  batchModel,
  material,
  part,
  type ModelMaterial,
  type Vec3,
} from "../actors/models/geometry";
import type { ScenicRailway } from "../../domain/world/types";
import { RAIL_HALF_WIDTH } from "../../domain/world/scenicRailway";

/** Geometry-only viaduct. Each arch follows the same chord as the rails;
 * pillars and both approach abutments extend into sampled terrain. */
export function createViaductModel(railway: ScenicRailway): T.Group {
  const root = new T.Group();
  root.name = "stone-arched-railway-viaduct";
  const sandstone = material("warm-grey-masonry", "#b4ab99", 0.96),
    darker = material("arch-trim", "#746a5d", 0.93),
    ballast = material("rail-ballast", "#625e57", 0.99),
    steel = material("rails", "#b0aead", 0.4, 0.62),
    wood = material("sleepers", "#514035", 0.9),
    water = material("loch-water", "#357d9c", 0.32, 0.12),
    shore = material("loch-natural-bank", "#6a7849", 0.99),
    spruceTrunk = material("spruce-bark", "#76543a"),
    needle = [
      material("spruce-deep", "#244b33"),
      material("spruce-middle", "#37633b"),
      material("spruce-tip", "#547d47"),
    ],
    stationWall = material("station-cream", "#eadbc0"),
    stationRoof = material("station-deep-red", "#853f32"),
    stationGlass = material("station-window", "#467082", 0.4);
  const cube = (
    name: string,
    mat: ModelMaterial,
    position: Vec3,
    size: Vec3,
    rotation: Vec3 = [0, 0, 0],
  ) => part(root, name, new T.BoxGeometry(...size), mat, position, [1, 1, 1], rotation);
  for (let i = 1; i < railway.points.length; i++) {
    const a = railway.points[i - 1],
      b = railway.points[i],
      dx = b.x - a.x,
      dz = b.z - a.z,
      dy = b.y - a.y;
    const span = Math.hypot(dx, dz),
      length = Math.hypot(span, dy),
      yaw = -Math.atan2(dz, dx),
      grade = Math.atan2(dy, span);
    const group = new T.Group();
    group.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    group.rotation.order = "YXZ";
    group.rotation.set(0, yaw, grade);
    const localBox = (name: string, mat: ModelMaterial, p: Vec3, sz: Vec3) =>
      part(group, name, new T.BoxGeometry(...sz), mat, p);
    const viaduct = railway.viaductSegments.includes(i - 1);
    // Arch crown has an actual open semicircle, not a painted hole.
    const half = length / 2,
      radius = half - 0.6,
      rise = Math.min(2.65, radius),
      spring = -0.67 - rise;
    const shape = new T.Shape();
    shape.moveTo(-half - 0.08, -0.3);
    shape.lineTo(-half - 0.08, spring);
    shape.lineTo(-radius, spring);
    for (let j = 1; j <= 12; j++) {
      const theta = Math.PI - (j * Math.PI) / 12;
      shape.lineTo(Math.cos(theta) * radius, spring + Math.sin(theta) * rise);
    }
    shape.lineTo(half + 0.08, spring);
    shape.lineTo(half + 0.08, -0.3);
    shape.closePath();
    if (viaduct) {
      const stone = new T.ExtrudeGeometry(shape, {
        depth: RAIL_HALF_WIDTH * 2,
        bevelEnabled: false,
        curveSegments: 2,
      });
      stone.translate(0, 0, -RAIL_HALF_WIDTH);
      part(group, "open-stone-arch", stone, sandstone);
      // Contrasting voussoir ring visible on both elevations, low polygon count.
      for (const side of [-1, 1]) {
        const ring = new T.Shape();
        for (let j = 0; j <= 12; j++) {
          const theta = Math.PI - (j * Math.PI) / 12;
          const x = Math.cos(theta) * (radius + 0.24),
            y = spring + Math.sin(theta) * (rise + 0.24);
          if (j === 0) ring.moveTo(x, y);
          else ring.lineTo(x, y);
        }
        for (let j = 12; j >= 0; j--) {
          const theta = Math.PI - (j * Math.PI) / 12;
          ring.lineTo(Math.cos(theta) * radius, spring + Math.sin(theta) * rise);
        }
        ring.closePath();
        const mesh = new T.ExtrudeGeometry(ring, {
          depth: 0.055,
          bevelEnabled: false,
          curveSegments: 2,
        });
        mesh.translate(0, 0, side * (RAIL_HALF_WIDTH + 0.025) - 0.0275);
        part(group, "arch-key-stone-band", mesh, darker);
      }
    }
    for (const side of [-1, 1]) {
      if (viaduct) {
        localBox(
          "stone-parapet",
          sandstone,
          [0, 0.3, side * (RAIL_HALF_WIDTH - 0.14)],
          [length + 0.13, 0.64, 0.28],
        );
        localBox(
          "parapet-cap",
          darker,
          [0, 0.65, side * (RAIL_HALF_WIDTH - 0.14)],
          [length + 0.15, 0.13, 0.35],
        );
      }
      localBox("rail-steel-head", steel, [0, 0.16, side * 0.87], [length + 0.11, 0.12, 0.1]);
    }
    localBox("bridge-deck", ballast, [0, -0.12, 0], [length + 0.16, 0.3, RAIL_HALF_WIDTH * 2]);
    for (let x = -half + 0.25; x < half; x += 0.8)
      localBox("timber-sleeper", wood, [x, 0.065, 0], [0.16, 0.1, 2.21]);
    // Bake static chord transform before batching in the root. No per-span draw calls.
    group.updateMatrix();
    for (const child of [...group.children]) {
      child.updateMatrix();
      child.matrix.premultiply(group.matrix);
      child.matrix.decompose(child.position, child.quaternion, child.scale);
      root.add(child);
    }
  }
  // Closed line: no buffer stops, every pier is anchored to sampled ground.
  for (let i = 0; i < railway.points.length - 1; i++) {
    const p = railway.points[i];
    const isArch =
      railway.viaductSegments.includes(i) ||
      railway.viaductSegments.includes(
        (i + railway.points.length - 2) % (railway.points.length - 1),
      );
    const previous = railway.points[(i + railway.points.length - 2) % (railway.points.length - 1)];
    const next = railway.points[i + 1];
    const rise = (other: typeof p) =>
      Math.min(2.65, Math.hypot(p.x - other.x, p.z - other.z) / 2 - 0.6);
    const bothArches =
      railway.viaductSegments.includes(i) &&
      railway.viaductSegments.includes(
        (i + railway.points.length - 2) % (railway.points.length - 1),
      );
    const top = bothArches ? p.y - 0.67 - Math.min(rise(previous), rise(next)) : p.y - 0.27;
    const bottom = p.ground - 0.4,
      height = Math.max(0, top - bottom);
    if (height > 0) {
      cube(
        isArch ? "grounded-stone-pier" : "railway-embankment-pier",
        sandstone,
        [p.x, bottom + height / 2, p.z],
        [isArch ? 1.05 : 2.55, height, isArch ? 1.55 : 2.55],
      );
      if (isArch) cube("pier-cornice", darker, [p.x, top - 0.15, p.z], [1.35, 0.3, 1.75]);
    }
  }
  // One flat lake surface follows accepted submerged columns. Its exposed
  // boundary has a narrow earthy/reedy edge that reaches actual ground.
  const waterY = railway.lake.center.y;
  for (const c of railway.lake.cells) {
    part(
      root,
      "loch-water-cell",
      new T.PlaneGeometry(1.015, 1.015),
      water,
      [c.x + 0.5, waterY, c.z + 0.5],
      [1, 1, 1],
      [-Math.PI / 2, 0, 0],
    );
    if ((((c.x * 7 + c.z * 13) % 11) + 11) % 11 === 0)
      cube("tiny-lake-ripple", steel, [c.x + 0.5, waterY + 0.025, c.z + 0.5], [0.68, 0.012, 0.045]);
  }
  // Shallow earthen shoulders visually contain water while meeting sampled
  // adjacent ground. No levitating vertical retaining walls/collision edits.
  for (const bank of railway.lake.banks) {
    const { x, z, dx, dz } = bank;
    const edgeX = x + 0.5 + dx * 0.49,
      edgeZ = z + 0.5 + dz * 0.49;
    const sx = -dz,
      sz = dx;
    const innerY = waterY + 0.045,
      outerY = Math.max(innerY - 1.6, bank.ground + 0.035);
    const vertices = [
      edgeX + sx * 0.55,
      innerY,
      edgeZ + sz * 0.55,
      edgeX - sx * 0.55,
      innerY,
      edgeZ - sz * 0.55,
      edgeX + dx * 1.45 + sx * 0.75,
      outerY,
      edgeZ + dz * 1.45 + sz * 0.75,
      edgeX + dx * 1.45 - sx * 0.75,
      outerY,
      edgeZ + dz * 1.45 - sz * 0.75,
    ];
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex([0, 2, 1, 1, 2, 3]);
    g.computeVertexNormals();
    part(root, "natural-shore-slope", g, shore);
  }
  for (const [i, t] of railway.lake.spruces.entries()) {
    const { x, y, z } = t.position,
      s = t.scale;
    cube("spruce-trunk", spruceTrunk, [x, y + 0.85 * s, z], [0.17 * s, 1.7 * s, 0.17 * s]);
    for (let tier = 0; tier < 5; tier++) {
      part(
        root,
        "spruce-needle-tier",
        new T.ConeGeometry((1.05 - tier * 0.16) * s, (1.5 - tier * 0.105) * s, 8),
        needle[Math.min(2, Math.floor(tier / 2))],
        [x, y + (1.1 + tier * 0.55) * s, z],
        [1, 1, 1],
        [0, i * 1.7 + tier * 0.4, 0],
      );
    }
  }
  for (const [index, station] of railway.stations.entries()) {
    const p = station.position;
    const group = new T.Group();
    group.name = station.name;
    group.position.set(p.x, p.y, p.z);
    group.rotation.y = station.yaw;
    // Platforms remain outside the track, with a large shared support wall.
    const side =
      (p.x - railway.center.x) * Math.cos(station.yaw) -
        (p.z - railway.center.z) * Math.sin(station.yaw) >=
      0
        ? 1
        : -1;
    const b = (
      name: string,
      mat: ModelMaterial,
      position: Vec3,
      size: Vec3,
      rotation: Vec3 = [0, 0, 0],
    ) => part(group, name, new T.BoxGeometry(...size), mat, position, [1, 1, 1], rotation);
    const height = Math.max(0.2, p.y - station.ground + 0.35);
    b("station-platform-wall", sandstone, [side * 3.1, -height / 2, 0], [2.65, height, 12]);
    b("station-platform-stone", darker, [side * 3.1, 0.08, 0], [2.75, 0.26, 12.3]);
    b("station-platform-edge", stationWall, [side * 1.85, 0.23, 0], [0.13, 0.11, 12.3]);
    b(
      "station-building",
      index === 0 ? stationWall : stationRoof,
      [side * 3.7, 1.39, -2.8],
      [1.35, 2.4, 3.8],
    );
    b("station-base", darker, [side * 3.7, 0.28, -2.8], [1.48, 0.2, 4.0]);
    // Distinct cream / red station buildings, matching gabled roofs.
    for (const slope of [-1, 1])
      b(
        "station-gable-roof",
        index === 0 ? stationRoof : darker,
        [side * 3.7 + slope * 0.47, 2.63, -2.8],
        [1.1, 0.12, 4.2],
        [0, 0, -slope * 0.4],
      );
    for (const z of [-3.8, -1.9])
      b("station-window", stationGlass, [side * 2.99, 1.6, z], [0.065, 0.65, 0.65]);
    b("station-door", darker, [side * 2.97, 1.0, -2.8], [0.07, 1.45, 0.65]);
    for (const z of [1.4, 4.5])
      b("platform-shelter-post", wood, [side * 3.9, 1.4, z], [0.12, 2.5, 0.12]);
    b("platform-shelter-roof", stationRoof, [side * 3.65, 2.64, 2.95], [1.7, 0.14, 3.8]);
    b("station-bench-seat", wood, [side * 3.5, 0.76, 3.1], [0.48, 0.12, 1.6]);
    for (const z of [2.5, 3.7]) b("bench-leg", darker, [side * 3.5, 0.49, z], [0.11, 0.42, 0.12]);
    for (const z of [0.2, 5])
      b("station-sign-post", wood, [side * 4.05, 1.35, z], [0.12, 2.3, 0.12]);
    b("station-name-board", stationWall, [side * 4.03, 2.1, 2.6], [0.16, 0.56, 4.95]);
    if (typeof document !== "undefined" && typeof WebGL2RenderingContext !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 768;
      canvas.height = 96;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#eadbc0";
        ctx.fillRect(0, 0, 768, 96);
        ctx.strokeStyle = "#853f32";
        ctx.lineWidth = 7;
        ctx.strokeRect(4, 4, 760, 88);
        ctx.font = "bold 44px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#402e26";
        ctx.fillText(station.name, 384, 50, 720);
        const texture = new T.CanvasTexture(canvas);
        texture.colorSpace = T.SRGBColorSpace;
        const signMaterial = material("station-name-lettering", "#ffffff", 0.9);
        signMaterial.map = texture;
        // Front face looks towards rails, back face towards countryside.
        part(
          group,
          "station-name-front",
          new T.PlaneGeometry(4.85, 0.52),
          signMaterial,
          [side * 3.94, 2.1, 2.6],
          [1, 1, 1],
          [0, (-side * Math.PI) / 2, 0],
        );
        part(
          group,
          "station-name-back",
          new T.PlaneGeometry(4.85, 0.52),
          signMaterial,
          [side * 4.12, 2.1, 2.6],
          [1, 1, 1],
          [0, (side * Math.PI) / 2, 0],
        );
      }
    }

    root.add(group);
  }
  // Flatten station geometry as well, so shared surfaces all batch together.
  for (const station of [...root.children]) {
    if (!(station instanceof T.Group)) continue;
    station.updateMatrix();
    for (const child of [...station.children]) {
      child.updateMatrix();
      child.matrix.premultiply(station.matrix);
      child.matrix.decompose(child.position, child.quaternion, child.scale);
      root.add(child);
    }
    root.remove(station);
  }
  return batchModel(root);
}
