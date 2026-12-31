import * as T from "three";
import type { Vec3 } from "./geometry";
export type EllipticRing = readonly [
  height: number,
  widthRadius: number,
  depthRadius: number,
  centerZ?: number,
];

/** Indexed sculpt with separately controlled jaw, cheek, abdomen, shoulder,
 * hoof or garment cross-sections. All rings have an explicit UV seam. */
export function ellipticLoft(rings: readonly EllipticRing[], radial = 20): T.BufferGeometry {
  if (rings.length < 2 || radial < 6) throw new RangeError("Invalid loft");
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (const [i, [y, rx, rz, cz = 0]] of rings.entries()) {
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      positions.push(Math.cos(a) * rx, y, cz + Math.sin(a) * rz);
      uv.push(j / radial, i / (rings.length - 1));
    }
  }
  const stride = radial + 1;
  for (let i = 0; i < rings.length - 1; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j,
        b = a + 1,
        c = a + stride,
        d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  const caps = [rings[0], rings[rings.length - 1]];
  caps.forEach(([y, , , cz = 0], end) => {
    const center = positions.length / 3,
      ring = end ? (rings.length - 1) * stride : 0;
    positions.push(0, y, cz);
    uv.push(0.5, end);
    for (let j = 0; j < radial; j++)
      if (end) index.push(center, ring + j + 1, ring + j);
      else index.push(center, ring + j, ring + j + 1);
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  smoothUvSeam(g, rings.length, radial);
  return g;
}
export interface TaperSection {
  readonly width: number;
  readonly depth: number;
}
/** Variable elliptical section along an actual curve: hair locks, feather
 * vanes, tails and anatomical crests. Smooth normals, cheap indexed topology. */
export function taperedCurve(
  points: readonly Vec3[],
  radii: readonly TaperSection[],
  segments = 10,
  radial = 8,
): T.BufferGeometry {
  if (points.length < 2 || radii.length !== points.length || segments < 1 || radial < 4)
    throw new RangeError("Invalid tapered sculpt");
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments,
      s = t * (radii.length - 1),
      lo = Math.min(radii.length - 2, Math.floor(s)),
      blend = s - lo;
    const width = T.MathUtils.lerp(radii[lo].width, radii[lo + 1].width, blend),
      depth = T.MathUtils.lerp(radii[lo].depth, radii[lo + 1].depth, blend);
    const p = curve.getPointAt(t),
      n = frames.normals[i],
      b = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2,
        vertex = p
          .clone()
          .addScaledVector(n, Math.cos(a) * width)
          .addScaledVector(b, Math.sin(a) * depth);
      positions.push(vertex.x, vertex.y, vertex.z);
      uv.push(j / radial, t);
    }
  }
  const stride = radial + 1;
  for (let i = 0; i < segments; i++)
    for (let j = 0; j < radial; j++) {
      const a = i * stride + j,
        b = a + 1,
        c = a + stride,
        d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  [0, segments].forEach((i, end) => {
    const center = positions.length / 3,
      p = curve.getPointAt(i / segments);
    positions.push(p.x, p.y, p.z);
    uv.push(0.5, end);
    for (let j = 0; j < radial; j++)
      if (end) index.push(center, i * stride + j, i * stride + j + 1);
      else index.push(center, i * stride + j + 1, i * stride + j);
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  smoothUvSeam(g, segments + 1, radial);
  return g;
}

function smoothUvSeam(g: T.BufferGeometry, rings: number, radial: number): void {
  const normal = g.getAttribute("normal"),
    stride = radial + 1,
    v = new T.Vector3(),
    w = new T.Vector3();
  for (let i = 0; i < rings; i++) {
    const a = i * stride,
      b = a + radial;
    v.fromBufferAttribute(normal, a);
    w.fromBufferAttribute(normal, b);
    v.add(w).normalize();
    normal.setXYZ(a, v.x, v.y, v.z);
    normal.setXYZ(b, v.x, v.y, v.z);
  }
  normal.needsUpdate = true;
}
/** Small piping/laces do not need the radial resolution of a silhouette. */
export function fineCurve(points: readonly Vec3[], radius: number, segments = 6): T.BufferGeometry {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
    segments,
    radius,
    4,
    false,
  );
}
