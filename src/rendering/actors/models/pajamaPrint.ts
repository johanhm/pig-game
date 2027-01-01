import * as T from "three";
import { type AvatarPalette } from "./avatarStyle";
import { part, type ModelMaterial } from "./geometry";

/** Small original festive fabric motifs projected onto the actual garment surface.
 * Flat surface print, rather than decorations floating above clothing. */
export function pajamaPrint(
  group: T.Group,
  cloth: T.Mesh,
  m: AvatarPalette,
  centers: [number, number, number][],
) {
  cloth.updateMatrix();
  const surface = new T.Mesh(cloth.geometry, cloth.material);
  surface.matrixAutoUpdate = false;
  surface.matrix.copy(cloth.matrix);
  surface.updateMatrixWorld(true);
  const ray = new T.Raycaster();
  const positions: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  function shape(
    mat: ModelMaterial,
    cx: number,
    cy: number,
    scale: number,
    coords: [number, number][],
  ) {
    type Point = [number, number];
    function triangle(a: Point, b: Point, c: Point, depth = 0) {
      // Tessellate broad motifs so they remain conforming on rounded limbs.
      const distance = (p: Point, q: Point) => Math.hypot(p[0] - q[0], p[1] - q[1]) * scale;
      const mid = (p: Point, q: Point): Point => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (depth < 2 && Math.max(distance(a, b), distance(b, c), distance(c, a)) > 0.026) {
        const ab = mid(a, b),
          bc = mid(b, c),
          ca = mid(c, a);
        triangle(a, ab, ca, depth + 1);
        triangle(ab, b, bc, depth + 1);
        triangle(ca, bc, c, depth + 1);
        triangle(ab, bc, ca, depth + 1);
        return;
      }
      const points = [a, b, c];
      if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) points.reverse();
      const xyz: number[] = [];
      for (const [u, v] of points) {
        const x = cx + u * scale,
          y = cy + v * scale;
        ray.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1));
        const hit = ray.intersectObject(surface, false)[0];
        if (!hit) return;
        xyz.push(x, y, hit.point.z + 0.006);
      }
      positions.push(...xyz);
      for (const [u, v] of points) {
        colors.push(mat.color.r, mat.color.g, mat.color.b);
        uv.push(u + 0.5, v + 0.5);
      }
    }
    for (let i = 1; i < coords.length - 1; i++) triangle(coords[0], coords[i], coords[i + 1]);
  }
  function disk(mat: ModelMaterial, x: number, y: number, s: number, r: number, dy: number) {
    const ring: [number, number][] = Array.from({ length: 10 }, (_, i) => [
      r * Math.cos((i / 10) * 2 * Math.PI),
      dy + r * Math.sin((i / 10) * 2 * Math.PI),
    ]);
    shape(mat, x, y, s, ring);
  }
  centers.forEach(([x, y, s], i) => {
    if (i % 3 === 0) {
      // Fir tree, three tiers and a tiny red trunk.
      for (let j = 0; j < 3; j++) {
        const w = 0.25 + j * 0.075,
          v = 0.45 - j * 0.27;
        shape(m.green, x, y, s, [
          [-w, v - 0.38],
          [w, v - 0.38],
          [0, v + 0.07],
        ]);
      }
      shape(m.red, x, y, s, [
        [-0.09, -0.51],
        [0.09, -0.51],
        [0.09, -0.31],
        [-0.09, -0.31],
      ]);
    } else if (i % 3 === 1) {
      // Two white circles and red scarf make a tiny snowman.
      disk(m.white, x, y, s, 0.28, -0.19);
      disk(m.white, x, y, s, 0.19, 0.19);
      shape(m.red, x, y, s, [
        [-0.23, -0.035],
        [0.23, -0.035],
        [0.23, 0.035],
        [-0.23, 0.035],
      ]);
    } else {
      // A red and white candy cane, with a curved hook and striped stem.
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * Math.PI,
          b = ((j + 1) / 8) * Math.PI;
        const cs = (r: number, t: number): [number, number] => [
          Math.cos(t) * r - 0.02,
          0.15 + Math.sin(t) * r,
        ];
        shape(j % 2 ? m.white : m.red, x, y, s, [
          cs(0.17, a),
          cs(0.31, a),
          cs(0.31, b),
          cs(0.17, b),
        ]);
      }
      for (let j = 0; j < 5; j++) {
        const y0 = -0.5 + j * 0.13,
          y1 = y0 + 0.13;
        shape(j % 2 ? m.red : m.white, x, y, s, [
          [0.15, y0],
          [0.29, y0],
          [0.29, y1],
          [0.15, y1],
        ]);
      }
    }
  });
  if (positions.length) {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const ink = new T.MeshStandardMaterial({
      name: "holidayFabricPrint",
      color: "#ffffff",
      vertexColors: true,
      roughness: 0.9,
    });
    part(group, "holiday_fabric_print", geo, ink);
  }
}
