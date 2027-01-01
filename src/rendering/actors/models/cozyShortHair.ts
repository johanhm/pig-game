import * as T from "three";
import type { AvatarPalette } from "./avatarStyle";
import { part } from "./geometry";

/** Short side-parted hair: a low-profile sculpt with a real off-centre part,
 * asymmetric swept fringe and individually raised, tapering combed locks.
 * Nothing floats above the scalp, so the shape reads as hair, not a helmet. */
export function cozyShortHair(
  head: T.Group,
  m: AvatarPalette,
  surfaceZ: (x: number, y: number, fallback?: number) => number,
) {
  const cols = 44,
    rows = 12,
    sidePart = 2.24;
  const root = m.hair.color.clone();
  const highlight = new T.Color("#d2a37d");
  const distanceToPart = (a: number) => Math.abs(a - sidePart);
  function scalpPoint(a: number, t: number, lift = 0) {
    const front = Math.max(0, Math.sin(a));
    const partGroove = Math.exp(-((distanceToPart(a) / 0.065) ** 2)) * front;
    // Swept fringe sits a little lower on the fuller side; sides and nape are short.
    const edge =
      0.99 +
      1.02 * (1 - front) ** 1.13 +
      0.24 * front * T.MathUtils.smoothstep(Math.cos(a), -0.5, 0.65) -
      0.07 * partGroove +
      0.075 * front * Math.cos(a * 9 + 0.5);
    const p = t * edge,
      crown = Math.min(Math.PI / 2, p),
      nape = Math.max(0, p - Math.PI / 2);
    const side = 1 - 0.1 * nape;
    const ridge = 0.009 * Math.cos(a * 16 + t * 7.5) * Math.sin(crown) * (1 - 0.45 * nape);
    const fullSide = 0.024 * Math.max(0, Math.cos(a)) * Math.sin(crown) * Math.cos(crown);
    // A connected lifted forelock swept out of the side part, rather than a
    // uniform cap-height surface. The nape and temples stay close cropped.
    const quiff =
      0.032 *
      front *
      T.MathUtils.smoothstep(Math.cos(a), -0.38, 0.65) *
      Math.exp(-(((t - 0.38) / 0.37) ** 2));
    const x = Math.cos(a) * (0.312 + ridge) * Math.sin(crown) * side;
    const y =
      0.065 +
      0.294 * Math.cos(crown) -
      0.23 * nape +
      fullSide +
      quiff -
      0.008 * partGroove * Math.sin(crown);
    let z = -0.027 + Math.sin(a) * (0.257 + ridge) * Math.sin(crown) * side + 0.6 * quiff;
    if (front > 0.025 && t > 0.48) z = Math.max(z, surfaceZ(x, y, z - 0.011) + 0.011);
    const position = new T.Vector3(x, y, z);
    const outward = new T.Vector3(
      Math.cos(a) * Math.sin(crown),
      Math.cos(crown),
      Math.sin(a) * Math.sin(crown),
    ).normalize();
    return position.addScaledVector(outward, lift);
  }
  const vertices: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * 2 * Math.PI;
      vertices.push(...scalpPoint(a, t).toArray());
      uv.push(i / cols, t);
      const front = Math.max(0, Math.sin(a));
      const groove = Math.exp(-((distanceToPart(a) / 0.075) ** 2)) * front;
      const sweep = 0.5 + 0.5 * Math.cos(a * 16 + t * 7.5);
      const pigment = root
        .clone()
        .multiplyScalar(0.82 - 0.3 * groove + 0.11 * sweep)
        .lerp(highlight, 0.06 + 0.16 * sweep ** 3);
      colors.push(pigment.r, pigment.g, pigment.b);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i,
        b = a + 1,
        c = a + cols + 1,
        d = c + 1;
      index.push(a, b, c, b, d, c);
    }
  const scalp = new T.BufferGeometry();
  scalp.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  scalp.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  scalp.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  scalp.setIndex(index);
  scalp.computeVertexNormals();
  const roots = m.hair.clone();
  roots.name = "shortHairRoots";
  roots.color.set("#ffffff");
  roots.vertexColors = true;
  roots.roughness = 0.95;
  roots.bumpScale = 0.006;
  part(head, "close_cropped_hair", scalp, roots);

  // Raised flattened locks follow that same scalp surface outward from the
  // side part. Their narrow highlight ribbons taper at both ends and their
  // roots remain embedded in the underlying sculpt (no detached curled chunks).
  const strands = m.hair.clone();
  strands.name = "shortHairSweptLocks";
  strands.color.set("#ffffff");
  strands.vertexColors = true;
  strands.roughness = 0.92;
  strands.bumpScale = 0.006;
  const startAngles = [
    0.09, 0.22, 0.36, 0.52, 2.38, 2.5, 2.63, 2.78, 2.94, 3.16, 3.45, 3.82, 4.2, 4.58, 4.96, 5.34,
    5.72, 6.03,
  ];
  for (const [k, start] of startAngles.entries()) {
    const pos: number[] = [],
      tint: number[] = [],
      tex: number[] = [],
      triangles: number[] = [];
    const direction = start < sidePart ? -1 : 1;
    const startT = 0.26 + 0.065 * Math.sin(k * 1.8),
      finalT = 0.94 + 0.045 * Math.sin(k * 2.3);
    const steps = 7;
    for (let j = 0; j <= steps; j++) {
      const u = j / steps,
        t = T.MathUtils.lerp(startT, finalT, u);
      const taper = Math.sin(u * Math.PI) ** 0.55;
      const center = start + direction * (0.21 + 0.1 * Math.sin(k * 1.7)) * u ** 1.3;
      for (let i = 0; i < 3; i++) {
        const v = i - 1;
        pos.push(
          ...scalpPoint(
            center + v * (0.036 + 0.012 * Math.sin(k)) * taper,
            t,
            0.002 + (1 - Math.abs(v)) * 0.013 * taper,
          ).toArray(),
        );
        tex.push(i / 2, u);
        const pigment = root
          .clone()
          .lerp(highlight, 0.1 + 0.25 * (1 - Math.abs(v)) * taper + 0.05 * Math.sin(k * 1.6) ** 2);
        tint.push(pigment.r, pigment.g, pigment.b);
      }
      if (j > 0)
        for (let i = 0; i < 2; i++) {
          const a = (j - 1) * 3 + i,
            b = a + 1,
            c = j * 3 + i,
            d = c + 1;
          triangles.push(a, b, c, b, d, c);
        }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(tex, 2));
    g.setIndex(triangles);
    g.computeVertexNormals();
    part(head, `swept_hair_lock_${k}`, g, strands);
  }
  // The longer top is combed across the forehead, not up into a pompadour.
  // Broad overlapping locks have flattened, organically tapered ends.
  // Each lock starts under a neighboring lock near the side part.
  const fringe = [
    [-0.185, 0.274, 0.12, 0.14, 0.028, 0.013],
    [-0.168, 0.3, 0.168, 0.172, 0.031, 0.017],
    [-0.14, 0.313, 0.209, 0.141, 0.028, 0.021],
    [-0.115, 0.331, 0.245, 0.124, 0.027, 0.021],
    [-0.072, 0.339, 0.273, 0.101, 0.026, 0.019],
    [-0.034, 0.334, 0.294, 0.077, 0.027, 0.017],
    [0.02, 0.33, 0.303, 0.051, 0.023, 0.015],
    [-0.17, 0.279, -0.282, 0.09, 0.025, 0.013],
    [-0.2, 0.261, -0.298, 0.074, 0.024, 0.016],
  ] as const;
  const fringeColor = new T.Color("#bc8d63");
  const scalpMesh = new T.Mesh(scalp, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const scalpRay = new T.Raycaster();
  scalpMesh.updateMatrixWorld(true);
  const shellDepth = (x: number, y: number) => {
    scalpRay.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1));
    const scalpZ = scalpRay.intersectObject(scalpMesh, false)[0]?.point.z;
    const faceZ = surfaceZ(x, y, -0.06);
    return Math.max(faceZ + 0.004, scalpZ ?? faceZ + 0.006);
  };
  for (const [k, [sx, sy, ex, ey, width, lift]] of fringe.entries()) {
    const curve = new T.CubicBezierCurve(
      new T.Vector2(sx, sy),
      new T.Vector2(sx + (ex - sx) * 0.35, sy + 0.009),
      new T.Vector2(ex - (ex - sx) * 0.2, ey + 0.095),
      new T.Vector2(ex, ey),
    );
    const geometry = new T.BufferGeometry();
    const points: number[] = [],
      colors: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const count = 10,
      cross = 4;
    for (let j = 0; j <= count; j++) {
      const t = j / count,
        p = curve.getPoint(t),
        tangent = curve.getTangent(t);
      const taper = Math.sin(Math.PI * t) ** 0.52;
      for (let i = 0; i <= cross; i++) {
        const v = (2 * i) / cross - 1;
        const w = width * taper * (1 + 0.09 * Math.sin(t * 9 + k));
        const x = p.x - tangent.y * v * w,
          y = p.y + tangent.x * v * w;
        const ridge = Math.sqrt(Math.max(0, 1 - v * v));
        const relief = (0.004 + lift * ridge) * taper;
        const z = shellDepth(x, y) + relief - 0.0015 * (1 - taper);
        points.push(x, y, z);
        const strand = 0.5 + 0.5 * Math.cos(v * 12 + k * 1.8 + t * 1.5);
        const pigment = root
          .clone()
          .lerp(fringeColor, 0.16 + 0.3 * ridge + 0.12 * strand)
          .multiplyScalar(0.78 + 0.19 * ridge + 0.08 * strand + 0.06 * Math.sin(k * 2.6));
        colors.push(pigment.r, pigment.g, pigment.b);
        uv.push(i / cross, t);
      }
    }
    for (let j = 0; j < count; j++)
      for (let i = 0; i < cross; i++) {
        const a = j * (cross + 1) + i,
          b = a + 1,
          c = a + cross + 1,
          d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    part(head, `side_swept_fringe_${k}`, geometry, strands);
  }
  scalpMesh.material.dispose();
}
