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
  const cols = 48,
    rows = 15,
    sidePart = 1.94;
  const root = m.hair.color.clone();
  const highlight = new T.Color("#d2a37d");
  const distanceToPart = (a: number) => Math.abs(a - sidePart);
  function scalpPoint(a: number, t: number, lift = 0) {
    const front = Math.max(0, Math.sin(a));
    const partGroove = Math.exp(-((distanceToPart(a) / 0.065) ** 2)) * front;
    // Swept fringe sits a little lower on the fuller side; sides and nape are short.
    const edge =
      0.95 +
      1.02 * (1 - front) ** 1.13 +
      0.29 * front * Math.max(0, Math.cos(a)) -
      0.07 * partGroove +
      0.055 * front * Math.cos(a * 9 + 0.5);
    const p = t * edge,
      crown = Math.min(Math.PI / 2, p),
      nape = Math.max(0, p - Math.PI / 2);
    const side = 1 - 0.1 * nape;
    const ridge = 0.009 * Math.cos(a * 16 + t * 7.5) * Math.sin(crown) * (1 - 0.45 * nape);
    const fullSide = 0.024 * Math.max(0, Math.cos(a)) * Math.sin(crown) * Math.cos(crown);
    const x = Math.cos(a) * (0.312 + ridge) * Math.sin(crown) * side;
    const y =
      0.065 +
      0.27 * Math.cos(crown) -
      0.23 * nape +
      fullSide -
      0.008 * partGroove * Math.sin(crown);
    let z = -0.027 + Math.sin(a) * (0.257 + ridge) * Math.sin(crown) * side;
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
    0.12, 0.34, 0.56, 0.78, 1.0, 1.22, 1.43, 1.64, 1.79, 2.06, 2.28, 2.5, 2.72, 2.94, 3.16, 3.45,
    3.82, 4.2, 4.58, 4.96, 5.34, 5.72, 6.03,
  ];
  for (const [k, start] of startAngles.entries()) {
    const pos: number[] = [],
      tint: number[] = [],
      tex: number[] = [],
      triangles: number[] = [];
    const direction = start < sidePart ? -1 : 1;
    const startT = 0.26 + 0.065 * Math.sin(k * 1.8),
      finalT = 0.94 + 0.045 * Math.sin(k * 2.3);
    const steps = 9;
    for (let j = 0; j <= steps; j++) {
      const u = j / steps,
        t = T.MathUtils.lerp(startT, finalT, u);
      const taper = Math.sin(u * Math.PI) ** 0.55;
      const center = start + direction * 0.21 * u;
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
}
