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
  const sandstone = material("warm-grey-masonry", "#9a8d7b", 0.96),
    darker = material("arch-trim", "#746a5d", 0.93),
    ballast = material("rail-ballast", "#625e57", 0.99),
    steel = material("rails", "#b0aead", 0.4, 0.62),
    wood = material("sleepers", "#514035", 0.9),
    buffer = material("buffer-stop", "#ad4736", 0.8);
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
      localBox("rail-steel-head", steel, [0, 0.16, side * 0.87], [length + 0.11, 0.12, 0.1]);
    }
    localBox("bridge-deck", ballast, [0, -0.12, 0], [length + 0.16, 0.3, RAIL_HALF_WIDTH * 2]);
    for (let x = -half + 0.25; x < half; x += 0.63)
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
  for (let i = 0; i < railway.points.length; i++) {
    const p = railway.points[i],
      atEnd = i === 0 || i === railway.points.length - 1;
    const top = atEnd ? p.y - 0.26 : p.y - 2.85,
      bottom = p.ground - 0.4,
      height = Math.max(0, top - bottom);
    if (height > 0) {
      cube(
        atEnd ? "grounded-abutment" : "grounded-stone-pier",
        sandstone,
        [p.x, bottom + height / 2, p.z],
        [atEnd ? 3.5 : 1.55, height, atEnd ? 3.5 : 1.55],
      );
      if (!atEnd) cube("pier-cornice", darker, [p.x, top - 0.16, p.z], [1.75, 0.32, 1.75]);
    }
    if (atEnd) {
      const other = railway.points[i === 0 ? 1 : i - 1],
        yaw = Math.atan2(other.x - p.x, other.z - p.z);
      cube("terminal-buffer-stop", buffer, [p.x, p.y + 0.48, p.z], [2.3, 0.72, 0.25], [0, yaw, 0]);
    }
  }
  return batchModel(root);
}
