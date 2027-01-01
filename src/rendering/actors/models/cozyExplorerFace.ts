import * as T from "three";
import { type AvatarPalette, type AvatarStyle } from "./avatarStyle";
import { part, sphere, type ModelMaterial } from "./geometry";
import { ellipticLoft, taperedCurve, type EllipticRing } from "./sculptGeometry";
import { threeStrandPlait } from "./plaitGeometry";
import { cozyShortHair } from "./cozyShortHair";

/** A separate original adventure-character sculpt for the two named players.
 * Facial features sit on the continuous head surface, not on independent
 * eyeball, cheek and moustache primitives. Existing animation pivots remain. */
export function cozyExplorerFace(head: T.Group, m: AvatarPalette, style: AvatarStyle) {
  const male = !!style.shortBeard;
  const spa = !male && style.wavyHair && style.outfit === "spa";
  const contour: EllipticRing[] = [
    [-0.31, 0.045, 0.065, 0.012],
    [-0.27, male ? 0.16 : 0.145, 0.13, 0.025],
    [-0.21, male ? 0.235 : 0.215, 0.188, 0.026],
    [-0.13, 0.278, 0.225, 0.013],
    [-0.035, 0.302, 0.25, 0],
    [0.07, 0.302, 0.249, -0.01],
    [0.17, 0.277, 0.23, -0.024],
    [0.25, 0.211, 0.18, -0.037],
    [0.306, 0.094, 0.09, -0.046],
    [0.32, 0.018, 0.022, -0.046],
  ];
  const rings = contour.flatMap((r, i) => {
    const next = contour[i + 1];
    if (!next) return [r];
    const subdivisions = male ? 4 : 3;
    return Array.from({ length: subdivisions }, (_, j): EllipticRing => [
      T.MathUtils.lerp(r[0], next[0], j / subdivisions),
      T.MathUtils.lerp(r[1], next[1], j / subdivisions),
      T.MathUtils.lerp(r[2], next[2], j / subdivisions),
      T.MathUtils.lerp(r[3] ?? 0, next[3] ?? 0, j / subdivisions),
    ]);
  });
  const faceGeometry = ellipticLoft(rings, male ? 44 : 40);
  const position = faceGeometry.getAttribute("position");
  const colors: number[] = [];
  const skin = m.skin.color.clone(),
    copper = new T.Color("#a45c36");
  const blush = new T.Color("#c59682"),
    mask = new T.Color("#a4bd9b");
  const smooth = T.MathUtils.smoothstep;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const front = smooth(z, 0.055, 0.17);
    const nose =
      (0.073 * Math.exp(-((x / 0.052) ** 2 + ((y + 0.042) / 0.042) ** 2)) +
        0.024 * Math.exp(-((x / 0.035) ** 2 + ((y - 0.03) / 0.082) ** 2))) *
      front;
    position.setZ(i, z + nose);
    // Warmth remains part of the skin material, never separate raised cheeks.
    const tint =
      Math.exp(-(((Math.abs(x) - 0.174) / 0.071) ** 2 + ((y + 0.082) / 0.061) ** 2)) * 0.1 * front;
    const c = skin.clone().lerp(blush, tint);
    if (male) {
      // Softly blend the close beard into cheeks, along the actual head
      // surface. A quiet moustache connects into the sides without blobs.
      const jawLine = -0.164 + smooth(Math.abs(x), 0.095, 0.277) * 0.176;
      const jaw = (1 - smooth(y, jawLine - 0.03, jawLine + 0.025)) * smooth(z, -0.09, 0.08);
      c.lerp(copper, jaw * 0.93);
    } else {
      // Small, baked nose modelling keeps her features readable even under
      // the deliberately even face lighting. It never reaches the lower jaw.
      const bridge = Math.exp(-((x / 0.039) ** 2 + ((y + 0.006) / 0.075) ** 2));
      const sides = Math.exp(-(((Math.abs(x) - 0.056) / 0.028) ** 2 + ((y + 0.041) / 0.04) ** 2));
      c.multiplyScalar(1 + front * (0.17 * bridge - 0.085 * sides));
    }
    if (spa) {
      // A cream mask conforms to the real face, with natural open skin around
      // the lips and eyes, and does not alter the underlying silhouette.
      const perimeter = 1 - smooth(Math.hypot(x / 0.265, (y + 0.03) / 0.26), 0.9, 1.05);
      const mouthOpening = smooth(Math.hypot(x / 0.103, (y + 0.14) / 0.035), 0.78, 1.2);
      const eyeOpening = smooth(
        Math.hypot((Math.abs(x) - 0.105) / 0.073, (y - 0.047) / 0.052),
        0.75,
        1.15,
      );
      c.lerp(mask, perimeter * front * mouthOpening * eyeOpening);
    }
    colors.push(c.r, c.g, c.b);
  }
  position.needsUpdate = true;
  faceGeometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  faceGeometry.computeVertexNormals();
  // Only the facial sculpt has vertex colour shading; hands/neck keep skin.
  const complexion = m.skin.clone();
  complexion.name = "cozyComplexion";
  complexion.color.set("#ffffff");
  complexion.vertexColors = true;
  const face = part(head, "cozy_head", faceGeometry, complexion);
  if (!male) {
    // A very gently lit portrait material is deliberate here: physically lit
    // downward-facing jaw facets can resemble stubble at game scale. Retain
    // the actual skin/mask vertex palette and blend in just enough scene light
    // for the face to stay cohesive with her surroundings. The eyes, hair,
    // clothes, hands, neck and Johan's beard remain normally shaded.
    complexion.bumpMap = null;
    complexion.bumpScale = 0;
    const lightMix = 0.02,
      portraitExposure = 1.25;
    complexion.userData.portraitLightMix = lightMix;
    complexion.userData.portraitExposure = portraitExposure;
    complexion.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `outgoingLight = mix(diffuseColor.rgb * ${portraitExposure}, outgoingLight, ${lightMix});
#include <opaque_fragment>`,
      );
    };
    complexion.customProgramCacheKey = () => "jennie-even-complexion-v2";
    face.receiveShadow = false;
  }
  const localFace = new T.Mesh(faceGeometry, complexion);
  localFace.updateMatrixWorld(true);
  const ray = new T.Raycaster();
  const surfaceZ = (x: number, y: number, fallback = 0.21) => {
    ray.set(new T.Vector3(x, y, 1), new T.Vector3(0, 0, -1));
    return ray.intersectObject(localFace, false)[0]?.point.z ?? fallback;
  };
  // Sample both sides of the actual sculpt and use the forward-most depth.
  // One canonical eye shape can then be mirrored exactly without either
  // side clipping into the triangulated cheek or forehead surface.
  const symmetricFaceZ = (x: number, y: number) => Math.max(surfaceZ(x, y), surfaceZ(-x, y));
  function patch(
    name: string,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    mat: ModelMaterial,
    almond = false,
    offset = 0.0025,
    dome = 0.005,
    slope = 0,
    mirrorSign?: -1 | 1,
  ) {
    const verts: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const steps = 20,
      radial = 3;
    for (let j = 0; j <= radial; j++) {
      const r = j / radial;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * 2 * Math.PI;
        const u = Math.cos(a) * r;
        const v = Math.sin(a) * r * (almond ? 1 - Math.abs(u) * 0.28 : 1);
        const x = cx + u * rx,
          y = cy + v * ry + slope * u;
        verts.push(
          mirrorSign !== undefined ? mirrorSign * x : x,
          y,
          (mirrorSign !== undefined ? symmetricFaceZ(x, y) : surfaceZ(x, y)) +
            offset +
            dome * (1 - r * r),
        );
        uv.push(0.5 + u * 0.5, 0.5 + v * 0.5);
      }
    }
    for (let j = 0; j < radial; j++)
      for (let i = 0; i < steps; i++) {
        const a = j * (steps + 1) + i,
          b = a + 1,
          c = a + steps + 1,
          d = c + 1;
        if (mirrorSign === -1) indices.push(a, b, c, b, d, c);
        else indices.push(a, c, b, b, c, d);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    part(head, name, g, mat);
  }
  function line(
    name: string,
    points: [number, number][],
    width: number,
    mat: ModelMaterial,
    offset = 0.007,
    mirrorSign?: -1 | 1,
  ) {
    const g = new T.BufferGeometry();
    const verts: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    points.forEach(([x, y], i) => {
      const thick = width * (0.34 + 0.66 * Math.sin((i / (points.length - 1)) * Math.PI));
      for (const sign of [-1, 1]) {
        const py = y + sign * thick;
        verts.push(
          mirrorSign !== undefined ? mirrorSign * x : x,
          py,
          (mirrorSign !== undefined ? symmetricFaceZ(x, py) : surfaceZ(x, py)) + offset,
        );
        uv.push(i / (points.length - 1), (sign + 1) / 2);
      }
      if (i > 0) {
        const j = i * 2;
        if (mirrorSign === -1) indices.push(j - 2, j - 1, j, j - 1, j + 1, j);
        else indices.push(j - 2, j, j - 1, j - 1, j, j + 1);
      }
    });
    g.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    part(head, name, g, mat);
  }
  const darkEye = m.dark.clone();
  darkEye.name = "softEyeOutline";
  darkEye.color.set("#665048");
  const lip = m.blush.clone();
  lip.name = "softSmile";
  lip.color.set(male ? "#985b4e" : "#a86965");
  // The white, iris, pupil, glint and upper lid are all built from the same
  // canonical right-side coordinates and reflected. Higher layer separation
  // and a traced almond edge keep the two eyes from looking uneven or ragged.
  m.white.roughness = 0.72;
  m.iris.roughness = 0.66;
  m.black.roughness = 0.62;
  for (const sign of [-1, 1] as const) {
    const ex = 0.105,
      ey = 0.047;
    const rx = 0.068,
      ry = 0.037,
      slope = 0.004;
    patch("almond_eye", ex, ey, rx, ry, m.white, true, 0.006, 0.003, slope, sign);
    patch("blue_iris", ex, ey, 0.028, 0.029, m.iris, false, 0.015, 0.0015, 0, sign);
    patch("pupil", ex, ey, 0.013, 0.019, m.black, false, 0.021, 0.001, 0, sign);
    patch("eye_glint", ex - 0.006, ey + 0.009, 0.0045, 0.0045, m.white, false, 0.025, 0, 0, sign);
    const upper: [number, number][] = Array.from({ length: 17 }, (_, i) => {
      const a = Math.PI * (1 - i / 16);
      const u = Math.cos(a),
        v = Math.sin(a) * (1 - Math.abs(u) * 0.28);
      return [ex + rx * u, ey + ry * v + slope * u];
    });
    line("upper_lash", upper, 0.0025, darkEye, 0.011, sign);
    const brow: [number, number][] = Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const u = t * 2 - 1;
      return [ex + u * 0.058, 0.115 + 0.012 * Math.sin(t * Math.PI) + u * 0.004];
    });
    line("natural_brow", brow, male ? 0.008 : 0.0085, m.hair, 0.006, sign);
    if (male)
      part(
        head,
        "rounded_ear",
        sphere(12, 9),
        m.skin,
        [sign * 0.285, -0.01, -0.005],
        [0.051, 0.072, 0.044],
        [0, sign * 0.12, sign * 0.1],
      );
  }
  if (male) {
    // Surface-conforming tapered moustache, lighter and quieter than the
    // beard edge. No isolated shapes projecting out from the upper lip.
    for (const sign of [-1, 1]) {
      const points: [number, number][] = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        return [sign * (0.012 + t * 0.081), -0.084 - 0.019 * t + 0.009 * Math.sin(t * Math.PI)];
      });
      if (sign < 0) points.reverse();
      line("short_moustache", points, 0.008, m.hair, 0.004);
    }
  }
  for (const sign of [-1, 1])
    patch("nostril_shadow", sign * 0.031, -0.062, 0.008, 0.004, lip, false, 0.003, 0);
  line(
    "relaxed_smile",
    Array.from({ length: 17 }, (_, i) => {
      const u = i / 8 - 1;
      return [u * (male ? 0.073 : 0.079), -0.141 + 0.021 * u * u];
    }),
    0.005,
    lip,
    0.004,
  );
  if (spa) {
    // Fresh cucumber rounds: a dark green thin rind, paler juicy interior,
    // and tiny cream seeds. All conform to the original face surface.
    const rind = m.blush.clone(),
      flesh = m.blush.clone(),
      seed = m.blush.clone();
    rind.name = "spaCucumberRind";
    rind.color.set("#477c44");
    flesh.name = "spaCucumberFlesh";
    flesh.color.set("#c3dca0");
    seed.name = "spaCucumberSeed";
    seed.color.set("#f0ebc2");
    for (const sign of [-1, 1]) {
      const x = sign * 0.105,
        y = 0.047;
      patch("cucumber_slice_rind", x, y, 0.079, 0.069, rind, false, 0.028, 0.008);
      patch("cucumber_slice_flesh", x, y, 0.068, 0.058, flesh, false, 0.033, 0.009);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 + 0.7;
        patch(
          "cucumber_seed",
          x + 0.023 * Math.cos(a),
          y + 0.019 * Math.sin(a),
          0.005,
          0.009,
          seed,
          false,
          0.045,
          0.001,
        );
      }
    }
  }
  hairSculpt(head, m, style, surfaceZ);
}

function hairSculpt(
  head: T.Group,
  m: AvatarPalette,
  style: AvatarStyle,
  surfaceZ: (x: number, y: number, fallback?: number) => number,
) {
  const long = !!style.wavyHair,
    braided = long && (style.outfit ?? "work") === "work",
    capped = !long && style.workCap && (style.outfit ?? "work") === "work",
    cols = braided ? 44 : capped ? 32 : 48,
    rows = braided ? 12 : capped ? 10 : 18;
  if (!long && !capped) {
    cozyShortHair(head, m, surfaceZ);
    return;
  }
  const positions: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const base = m.hair.color.clone(),
    highlights = new T.Color(style.hairHighlight ?? "#d99d73");
  // One connected crown and long, softly waved side/back hair mass. The
  // front hairline rises around a natural side part instead of separate tufts.
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * Math.PI * 2;
      const front = Math.max(0, Math.sin(a));
      const parting = braided ? 0 : Math.cos(a - 0.9);
      const edge = long
        ? 0.95 +
          (1 - front) ** 1.18 * (braided ? 1.08 : 1.8) +
          (braided
            ? (0.15 * front + 0.21 * Math.sin(front * Math.PI)) * Math.abs(Math.cos(a))
            : 0.06 * Math.sin(a * 3) + 0.19 * front * Math.cos(a + 0.25))
        : 1.045 +
          (1 - front) ** 1.25 * 0.87 +
          0.09 * Math.sin(a * 2) +
          0.26 * front * Math.max(0, Math.cos(a - 0.6));
      const p = t * edge;
      const crown = Math.min(Math.PI / 2, p);
      const down = Math.max(0, p - Math.PI / 2);
      const waves = (long ? 0.023 : 0.019) * Math.sin(a * 7 - t * 5) * Math.sin(crown);
      const sweptRidge =
        (long ? 0.011 : 0.022) * Math.cos(a * 6 - t * 2.7) * Math.sin(crown) * Math.cos(crown);
      const drape = long
        ? 1.0 - down * (braided ? 0.24 : -0.065) + 0.025 * Math.sin(down * 7)
        : Math.max(0.84, Math.cos(down));
      const x =
        Math.cos(a) * (0.325 + waves) * Math.sin(crown) * drape +
        0.035 * Math.sin(crown) * front * parting +
        (long ? Math.cos(a) * 0.021 * Math.sin(down * 13 + a * 2) * down : 0);
      const centerPart = braided
        ? Math.exp(-((Math.cos(a) / 0.105) ** 2)) * front * Math.sin(crown)
        : 0;
      const y =
        0.075 +
        (long ? 0.294 : 0.285) * Math.cos(crown) -
        (long ? (braided ? 0.47 : 0.59) : 0.25) * down +
        (long ? 0.018 : 0.025) * front * Math.sin(crown) * Math.cos(crown) +
        sweptRidge -
        0.011 * centerPart;
      // Long sections stay behind the cheeks and have a rounded, wavering hem.
      const rear = long ? down * 0.06 * Math.max(0.25, front) : 0;
      // Untied hair falls naturally over both shoulders. Gathered hair stops
      // at the nape, where the independent left and right braids begin.
      const looseSweep = long && !braided ? down * 0.11 * Math.abs(Math.cos(a)) ** 4 : 0;
      const outerZ =
        -0.035 - rear + looseSweep + Math.sin(a) * (0.294 + waves) * Math.sin(crown) * drape;
      // Tuck the front hairline onto the face surface so it does not float
      // like a helmet visor. The higher crown retains its sculpted volume.
      const fit = T.MathUtils.smoothstep(t, 0.83, 1) * T.MathUtils.smoothstep(front, 0.55, 0.87);
      let z = fit > 0 ? T.MathUtils.lerp(outerZ, surfaceZ(x, y, outerZ) + 0.006, fit) : outerZ;
      // Keep side locks which overlap the facial silhouette in front of it;
      // otherwise the old surface could clip through as bright white flecks.
      if (
        long &&
        (braided ? front > 0.02 && t > 0.35 && y < 0.22 : front > 0.06 && t > 0.48 && y < 0.18)
      ) {
        const margin = braided ? 0.027 : 0.012;
        z = Math.max(z, surfaceZ(x, y, z - margin) + margin);
      }
      // Tuck Johan's crown hair under the cloth cap, not through its sides.
      // Below the hat line the natural hair remains visible.
      const tuck = capped ? 0.2 * T.MathUtils.smoothstep(y, 0.073, 0.145) : 0;
      const tuckedX = x * (1 - tuck);
      let tuckedZ = -0.035 + (z + 0.035) * (1 - tuck);
      if (capped && front > 0.02 && t > 0.35 && y < 0.135)
        tuckedZ = Math.max(tuckedZ, surfaceZ(tuckedX, y, tuckedZ - 0.022) + 0.022);
      positions.push(tuckedX, y, tuckedZ);
      uv.push(i / cols, t);
      const strength = long
        ? 0.04 + 0.25 * (0.5 + 0.5 * Math.sin(a * 9 - t * 2)) ** 3
        : 0.055 + 0.24 * (0.5 + 0.5 * Math.sin(a * 6 - t * 4));
      const c = base.clone().lerp(highlights, strength);
      if (braided) c.lerp(m.skin.color, 0.32 * centerPart);
      colors.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = j * (cols + 1) + i,
        b = a + 1,
        c = a + cols + 1,
        d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  const mat = m.hair.clone();
  mat.name = long ? "hairHighlight" : "cozySweptHair";
  mat.color.set("#ffffff");
  mat.vertexColors = true;
  part(head, "coherent_hair_sculpt", g, mat);
  if (braided) {
    // Two slim, dense plaits. The braid starts below the ears
    // and lies over each shoulder; its tail ends at the second shirt button
    // from the bottom (world height 1.48m, head-local height -1.06m).
    const spine = [
      [0.254, -0.19, -0.028],
      [0.263, -0.3, 0.05],
      [0.245, -0.42, 0.13],
      [0.222, -0.55, 0.205],
      [0.195, -0.68, 0.258],
      [0.182, -0.84, 0.277],
      [0.177, -0.94, 0.27],
    ] satisfies [number, number, number][];
    const plaitMaterial = m.hair.clone();
    plaitMaterial.name = "plaitHair";
    plaitMaterial.color.set("#ffffff");
    plaitMaterial.vertexColors = true;
    const hairTie = m.cream.clone();
    hairTie.name = "plaitPaleTie";
    hairTie.color.set("#d9c6a9");
    for (const sign of [-1, 1] as const) {
      // Gather the side hair into each plait below the ear, rather than
      // leaving the narrow braid hanging separately from its crown.
      part(
        head,
        `plait_root_${sign}`,
        taperedCurve(
          [
            [sign * 0.252, -0.07, -0.04],
            [sign * 0.263, -0.135, -0.034],
            [sign * 0.254, -0.205, -0.02],
          ],
          [
            { width: 0.039, depth: 0.032 },
            { width: 0.045, depth: 0.037 },
            { width: 0.038, depth: 0.03 },
          ],
          4,
          4,
        ),
        m.hair,
      );
      for (const [strand, path] of threeStrandPlait(spine, sign).entries()) {
        const geometry = taperedCurve(path.points, path.sections, 32, 4);
        const position = geometry.getAttribute("position");
        const fibers: number[] = [];
        for (let i = 0; i < position.count; i++) {
          const hair = base
            .clone()
            .lerp(highlights, 0.02 + strand * 0.06 + 0.04 * (0.5 + 0.5 * Math.sin(i * 1.31)));
          fibers.push(hair.r, hair.g, hair.b);
        }
        geometry.setAttribute("color", new T.Float32BufferAttribute(fibers, 3));
        part(head, `shoulder_plait_${sign}`, geometry, plaitMaterial);
      }
      part(
        head,
        `braid_tie_${sign}`,
        sphere(6, 4),
        hairTie,
        [sign * 0.177, -0.94, 0.27],
        [0.018, 0.01, 0.018],
      );
      // A tiny tapered untied end below the pale band.
      part(
        head,
        `plait_tassel_${sign}`,
        taperedCurve(
          [
            [sign * 0.177, -0.94, 0.27],
            [sign * 0.176, -0.98, 0.269],
            [sign * 0.18, -1.02, 0.264],
            [sign * 0.185, -1.06, 0.259],
          ],
          [
            { width: 0.013, depth: 0.013 },
            { width: 0.024, depth: 0.017 },
            { width: 0.021, depth: 0.014 },
            { width: 0.003, depth: 0.003 },
          ],
          6,
          5,
        ),
        m.hair,
      );
    }
  }
}
