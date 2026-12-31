import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { CollectibleToy } from "../../../domain/playground/types";
export type Vec3 = [number, number, number];
/** Original reusable painted primitive geometry, one opaque draw per assembled toy. */
export class ToyBuilder {
  private readonly parts: THREE.BufferGeometry[] = [];
  add(
    geometry: THREE.BufferGeometry,
    color: string,
    position: Vec3 = [0, 0, 0],
    rotation: Vec3 = [0, 0, 0],
    scale: Vec3 = [1, 1, 1],
  ) {
    geometry.scale(...scale);
    geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)));
    geometry.translate(...position);
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const key of Object.keys(g.attributes))
      if (key !== "position" && key !== "normal") g.deleteAttribute(key);
    const rgb = new THREE.Color(color),
      colors = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }
  box(size: Vec3, color: string, position?: Vec3, rotation?: Vec3) {
    return this.add(new THREE.BoxGeometry(...size), color, position, rotation);
  }
  ellipsoid(size: Vec3, color: string, position?: Vec3, rotation?: Vec3) {
    return this.add(new THREE.SphereGeometry(1, 12, 8), color, position, rotation, size);
  }
  cylinder(
    rt: number,
    rb: number,
    height: number,
    color: string,
    position?: Vec3,
    rotation?: Vec3,
  ) {
    return this.add(new THREE.CylinderGeometry(rt, rb, height, 12), color, position, rotation);
  }
  ring(radius: number, tube: number, color: string, position?: Vec3, rotation?: Vec3) {
    return this.add(new THREE.TorusGeometry(radius, tube, 6, 16), color, position, rotation);
  }
  plate(
    points: readonly (readonly [number, number])[],
    thickness: number,
    color: string,
    position?: Vec3,
    rotation?: Vec3,
  ) {
    const shape = new THREE.Shape();
    shape.moveTo(...points[0]);
    points.slice(1).forEach((p) => shape.lineTo(...p));
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
    g.translate(0, 0, -thickness / 2);
    return this.add(g, color, position, rotation);
  }
  finish(normalize = false) {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((g) => g.dispose());
    if (!merged) throw new Error("Cannot assemble empty toy");
    if (normalize) {
      merged.computeBoundingBox();
      const center = merged.boundingBox!.getCenter(new THREE.Vector3());
      merged.translate(-center.x, -center.y, -center.z);
      const p = merged.getAttribute("position");
      let max = 0;
      for (let i = 0; i < p.count; i++)
        max = Math.max(max, Math.hypot(p.getX(i), p.getY(i), p.getZ(i)));
      merged.scale(1 / max, 1 / max, 1 / max);
    }
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }
}
const H = Math.PI / 2;
const cream = "#eee3c5",
  dark = "#4f4741",
  wood = "#b78c5c",
  green = "#6e9a65";
const triangle = [
  [-0.65, -0.4],
  [0.65, -0.4],
  [0, 0.65],
] as const;
function wheels(b: ToyBuilder, front = 0.48) {
  for (const x of [-0.54, 0.54])
    for (const z of [-front, front]) b.cylinder(0.24, 0.24, 0.14, dark, [x, -0.26, z], [0, 0, H]);
}
export function createToyGeometry(toy: CollectibleToy): THREE.BufferGeometry {
  const b = new ToyBuilder(),
    c = toy.color;
  switch (toy.shape) {
    case "block":
      b.box([1.25, 1.14, 1.25], c).box([1.28, 0.13, 1.28], cream, [0, 0.36, 0]);
      break;
    case "ball":
      b.ellipsoid([0.72, 0.72, 0.72], c).ring(0.72, 0.08, cream, [0, 0, 0], [H, 0, 0]);
      break;
    case "duck":
      b.ellipsoid([0.44, 0.38, 0.63], c, [0, -0.17, 0])
        .ellipsoid([0.31, 0.32, 0.31], c, [0, 0.27, 0.39])
        .ellipsoid([0.2, 0.095, 0.23], "#e5893e", [0, 0.21, 0.65]);
      for (const x of [-0.24, 0.24]) b.ellipsoid([0.057, 0.057, 0.057], dark, [x, 0.34, 0.51]);
      break;
    case "boat":
      b.ellipsoid([0.44, 0.28, 0.8], c, [0, -0.36, 0])
        .box([0.06, 1.15, 0.06], wood, [0, 0.23, 0])
        .plate(triangle, 0.05, cream, [0.05, 0.34, 0], [0, H, 0]);
      break;
    case "drum":
      b.cylinder(0.62, 0.62, 0.9, c)
        .cylinder(0.65, 0.65, 0.11, cream, [0, 0.47, 0])
        .cylinder(0.65, 0.65, 0.11, cream, [0, -0.47, 0]);
      for (const x of [-0.44, 0.44]) b.box([0.08, 0.75, 0.08], wood, [x, 0, 0.42], [0.15, 0, 0.3]);
      break;
    case "star": {
      const pts = Array.from({ length: 10 }, (_, i) => {
        const a = (i * Math.PI) / 5 + H,
          r = i % 2 ? 0.34 : 0.88;
        return [Math.cos(a) * r, Math.sin(a) * r] as const;
      });
      b.plate(pts, 0.24, c);
      break;
    }
    case "spade":
      b.cylinder(0.075, 0.075, 1.2, wood, [0, 0.28, 0], [0, 0, -0.28])
        .box([0.48, 0.5, 0.13], c, [-0.23, -0.52, 0], [0.15, 0, -0.28])
        .ring(0.14, 0.055, c, [0.22, 0.84, 0]);
      break;
    case "bucket":
      b.cylinder(0.58, 0.42, 0.8, c)
        .ring(0.56, 0.07, cream, [0, 0.4, 0], [H, 0, 0])
        .ring(0.58, 0.045, dark, [0, 0.35, 0]);
      break;
    case "train":
      b.box([0.95, 0.35, 1.48], c, [0, -0.08, 0])
        .cylinder(0.34, 0.34, 0.7, c, [0, 0.26, 0.23], [H, 0, 0])
        .box([0.62, 0.65, 0.45], cream, [0, 0.28, -0.43])
        .cylinder(0.12, 0.16, 0.28, dark, [0, 0.67, 0.4]);
      wheels(b);
      break;
    case "wagon":
      b.box([1.02, 0.34, 1.22], c, [0, 0.04, 0]).box([0.14, 0.11, 0.73], wood, [0, 0.05, 0.85]);
      wheels(b, 0.39);
      break;
    case "kite":
      b.plate(
        [
          [0, 0.93],
          [0.74, 0],
          [0, -0.62],
          [-0.74, 0],
        ],
        0.04,
        c,
      )
        .plate(
          [
            [0, 0.93],
            [0.74, 0],
            [0, -0.62],
          ],
          0.045,
          cream,
        )
        .box([0.045, 0.52, 0.045], wood, [0.1, -0.72, 0], [0, 0, 0.35]);
      break;
    case "plane":
      b.plate(
        [
          [0, 0.95],
          [0.81, -0.56],
          [0, -0.2],
          [-0.81, -0.56],
        ],
        0.06,
        c,
        [0, 0, 0],
        [H, 0, 0],
      ).box([0.08, 0.2, 0.96], cream, [0, 0.12, 0]);
      break;
    case "spool":
      b.cylinder(0.34, 0.34, 1.25, c)
        .cylinder(0.62, 0.62, 0.16, wood, [0, 0.63, 0])
        .cylinder(0.62, 0.62, 0.16, wood, [0, -0.63, 0]);
      for (let i = 0; i < 4; i++) b.ring(0.35, 0.03, cream, [0, -0.4 + i * 0.25, 0], [H, 0, 0]);
      break;
    case "ring":
      b.ring(0.62, 0.22, c, [0, 0, 0], [H, 0, 0]).ring(0.62, 0.055, cream, [0, 0.18, 0], [H, 0, 0]);
      break;
    case "flower":
      b.cylinder(0.075, 0.09, 0.75, green, [0, -0.42, 0]).ellipsoid(
        [0.22, 0.22, 0.11],
        cream,
        [0, 0.2, 0],
      );
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        b.ellipsoid(
          [0.22, 0.28, 0.1],
          c,
          [Math.cos(a) * 0.37, 0.2 + Math.sin(a) * 0.37, 0],
          [0, 0, a - H],
        );
      }
      break;
    case "apple":
      b.ellipsoid([0.65, 0.61, 0.65], c, [0, -0.05, 0])
        .cylinder(0.05, 0.07, 0.29, wood, [0, 0.65, 0], [0, 0, 0.2])
        .ellipsoid([0.28, 0.1, 0.12], green, [0.25, 0.68, 0], [0, 0, 0.3]);
      break;
    case "mushroom":
      b.cylinder(0.17, 0.28, 0.68, cream, [0, -0.36, 0]).ellipsoid(
        [0.72, 0.32, 0.72],
        c,
        [0, 0.25, 0],
      );
      for (const a of [0, 2.1, 4.2])
        b.ellipsoid([0.1, 0.055, 0.1], cream, [0.4 * Math.cos(a), 0.51, 0.4 * Math.sin(a)]);
      break;
    case "acorn":
      b.ellipsoid([0.45, 0.64, 0.45], c, [0, -0.15, 0])
        .ellipsoid([0.54, 0.24, 0.54], wood, [0, 0.35, 0])
        .cylinder(0.06, 0.08, 0.28, wood, [0.08, 0.66, 0], [0, 0, -0.3]);
      break;
    case "chalk":
      for (let i = 0; i < 3; i++)
        b.cylinder(0.17, 0.17, 1.14, [c, cream, "#ce7b75"][i], [(i - 1) * 0.35, 0, 0], [H, 0, 0]);
      break;
    case "cone":
      b.cylinder(0.065, 0.55, 1.25, c, [0, 0.12, 0])
        .box([1.18, 0.15, 1.18], cream, [0, -0.57, 0])
        .ring(0.34, 0.045, cream, [0, -0.05, 0], [H, 0, 0]);
      break;
    case "wheel":
      b.ring(0.59, 0.22, c).cylinder(0.18, 0.18, 0.22, wood, [0, 0, 0], [H, 0, 0]);
      for (let i = 0; i < 4; i++)
        b.box([0.095, 1.12, 0.11], cream, [0, 0, 0], [0, 0, (i * Math.PI) / 4]);
      break;
    case "top":
      b.cylinder(0.57, 0.06, 0.65, c, [0, -0.3, 0])
        .cylinder(0.38, 0.57, 0.27, cream, [0, 0.15, 0])
        .cylinder(0.1, 0.13, 0.43, wood, [0, 0.44, 0]);
      break;
    case "foam":
      b.box([1.22, 1.22, 1.22], c);
      for (const x of [-0.3, 0.3])
        for (const y of [-0.3, 0.3]) b.ellipsoid([0.09, 0.09, 0.04], cream, [x, y, 0.61]);
      break;
    case "pinwheel":
      b.cylinder(0.065, 0.065, 1.42, wood, [0, -0.22, 0]);
      for (let i = 0; i < 4; i++)
        b.plate(
          [
            [0, 0],
            [0.76, 0.18],
            [0.24, 0.7],
          ],
          0.06,
          [c, "#ca6e69", "#659794", "#8ba4c3"][i],
          [0, 0.38, 0],
          [0, 0, i * H],
        );
      b.ellipsoid([0.09, 0.09, 0.1], cream, [0, 0.38, 0.05]);
      break;
    case "sock":
      b.ellipsoid([0.68, 0.64, 0.65], c)
        .ring(0.64, 0.065, cream, [0, 0, 0], [H, 0.35, 0])
        .ellipsoid([0.23, 0.16, 0.12], cream, [0.35, 0.3, 0.43], [0, 0, 0.4]);
      break;
  }
  return b.finish(true);
}
