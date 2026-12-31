/*
 * Original Pig Game prop generator. Rebuild:
 * node build-props.mjs /path/to/checkout /path/to/output
 * Requires the project's existing Three.js package, no third-party art.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const project = path.resolve(process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url)));
const output = path.resolve(process.argv[3] ?? path.join(project, "public/assets/models/props"));
const req = createRequire(path.join(project, "package.json"));
const threeRoot = path.resolve(path.dirname(req.resolve("three")), "..");
const T = await import(pathToFileURL(path.join(threeRoot, "build/three.module.js")));
const { GLTFExporter } = await import(
  pathToFileURL(path.join(threeRoot, "examples/jsm/exporters/GLTFExporter.js"))
);
const { mergeGeometries, mergeVertices } = await import(
  pathToFileURL(path.join(threeRoot, "examples/jsm/utils/BufferGeometryUtils.js"))
);
const { RoundedBoxGeometry } = await import(
  pathToFileURL(path.join(threeRoot, "examples/jsm/geometries/RoundedBoxGeometry.js"))
);
globalThis.FileReader ??= class FileReader {
  result;
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = result;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((result) => {
      this.result = "data:" + blob.type + ";base64," + Buffer.from(result).toString("base64");
      this.onloadend?.();
    });
  }
};
const C = {
  wood: "#795037",
  woodLight: "#a67a52",
  woodEdge: "#69462f",
  trim: "#e8dbc4",
  red: "#ab5f41",
  redDark: "#814430",
  green: "#65965a",
  greenDark: "#2c5738",
  iron: "#3f4146",
  ironLight: "#959ca0",
  salt: "#e5dfd2",
  brass: "#c9a34e",
  brassDark: "#8a6135",
  skin: "#e8a7a1",
  apple: "#c95d42",
  appleLight: "#de7650",
  leaf: "#7ea854",
  blue: "#2f6da8",
  blueDark: "#204d7b",
  gold: "#e8c34e",
  tin: "#9ba8b5",
  fish: "#6a86a8",
  paper: "#e8d8ae",
  canvas: "#c6ab86",
};
const configs = {
  "prop.fence-rail": {
    label: "Weathered rail fence panel",
    sel: "environment",
    dim: "2.0 × 1.05m",
    collision: { center: [0, 0.52, 0], half: [1.04, 0.52, 0.11] },
    repeat: true,
    place: "Repeat every 2 m, yaw by path; no slope by default.",
  },
  "prop.crate": {
    label: "Farm timber shipping crate",
    sel: "environment",
    collision: { center: [0, 0.35, 0], half: [0.4, 0.35, 0.32] },
    repeat: true,
    place: "Stack or place beside barn. Pivot on bottom.",
  },
  "prop.barrel": {
    label: "Oak barrel with iron hoops",
    sel: "environment",
    collision: { center: [0, 0.46, 0], half: [0.34, 0.46, 0.34] },
    repeat: true,
    place: "Barns / pier / farmyard; rotatable.",
  },
  "prop.bench": {
    label: "Painted timber garden bench",
    sel: "environment",
    collision: { center: [0, 0.44, 0], half: [0.76, 0.44, 0.28] },
    repeat: true,
    place: "Face +Z; backrest at -Z; use as seating, not a platform.",
  },
  "prop.lantern": {
    label: "Signal lantern",
    sel: "quest",
    collision: null,
    repeat: false,
    place:
      "Place on table or hang via local socket [0,.69,0]. Emissive core, no runtime light cost.",
  },
  "prop.signpost": {
    label: "Two timber direction boards",
    sel: "environment",
    collision: { center: [0, 0.86, 0], half: [0.09, 0.86, 0.09] },
    repeat: true,
    place: "Text is provided by world UI; blank plaques have sockets.",
  },
  "prop.handcart": {
    label: "Rune’s two-wheel wooden handcart",
    sel: "quest",
    collision: { center: [0, 0.43, 0.09], half: [0.77, 0.43, 1.02] },
    repeat: false,
    place: "Front positive Z, notch on right wheel. Static clue model, no rig.",
  },
  "prop.trophy": {
    label: "Gyllene trynet trophy",
    sel: "quest",
    collision: null,
    repeat: false,
    place: "Display on plinth/table. Small pig snout and gold handles.",
  },
  "prop.evidence-tag": {
    label: "Tulip delivery tag",
    sel: "quest",
    collision: null,
    repeat: false,
    place: "Flat inspection-friendly tag; number supplied by clue UI, not embedded in model.",
  },
  "prop.apple": {
    label: "Red apple with green leaf",
    sel: "quest",
    collision: null,
    repeat: false,
    place: "Use standard scale for gameplay or enlarged inspection view. Not a collider.",
  },
  "prop.herring-tin": {
    label: "Open herring tin",
    sel: "quest",
    collision: null,
    repeat: false,
    place: "Place on table/bench. Open lid visibly distinguishes clue, no collider.",
  },
  "prop.blue-bag": {
    label: "Blue cloth satchel",
    sel: "quest",
    collision: null,
    repeat: false,
    place: "Place by path; blue shoulder bag with golden strap. No collider.",
  },
};
const lods = [
  { level: "high", segments: 20, detail: 2, distance: 18, maxDrawCalls: 2 },
  { level: "medium", segments: 12, detail: 1, distance: 45, maxDrawCalls: 2 },
  { level: "low", segments: 6, detail: 0, distance: 120, maxDrawCalls: 1 },
];
function meshBuilder(lod) {
  const parts = [],
    emissive = [];
  function add(geom, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], emission = false) {
    const g = geom.index ? geom.toNonIndexed() : geom;
    const tr = new T.Matrix4().compose(
      new T.Vector3(...pos),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(...scale),
    );
    g.applyMatrix4(tr);
    if (!g.attributes.normal) g.computeVertexNormals();
    // Only position/normal/color are consumed by our vertex-colored shader.
    for (const a of Object.keys(g.attributes))
      if (a !== "position" && a !== "normal") g.deleteAttribute(a);
    const v = new T.Color(color);
    const cols = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < cols.length; i += 3) {
      cols[i] = v.r;
      cols[i + 1] = v.g;
      cols[i + 2] = v.b;
    }
    g.setAttribute("color", new T.BufferAttribute(cols, 3));
    (emission && lod.detail > 0 ? emissive : parts).push(g);
    if (g !== geom) geom.dispose();
  }
  function box(w, h, d, c, x = 0, y = h / 2, z = 0, r = 0.015, rot = [0, 0, 0]) {
    const radius = Math.min(r, w * 0.22, h * 0.22, d * 0.22);
    const g =
      lod.detail === 2 && radius > 0
        ? new RoundedBoxGeometry(w, h, d, 1, radius)
        : new T.BoxGeometry(w, h, d);
    add(g, c, [x, y, z], rot);
  }
  function cyl(rt, rb, h, c, x, y, z = 0, rot = [0, 0, 0]) {
    add(new T.CylinderGeometry(rt, rb, h, lod.segments, 1, false), c, [x, y, z], rot);
  }
  function ellipsoid(xr, yr, zr, c, x, y, z = 0, rot = [0, 0, 0]) {
    add(new T.SphereGeometry(1, lod.segments, Math.max(4, lod.segments / 2)), c, [x, y, z], rot, [
      xr,
      yr,
      zr,
    ]);
  }
  function rod(a, b, r, c) {
    const va = new T.Vector3(...a),
      vb = new T.Vector3(...b),
      dir = vb.clone().sub(va);
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    const e = new T.Euler().setFromQuaternion(q);
    cyl(r, r, dir.length(), c, ...va.add(vb).multiplyScalar(0.5).toArray(), [e.x, e.y, e.z]);
  }
  function torus(r, t, c, x, y, z, rot = [0, 0, 0]) {
    add(
      new T.TorusGeometry(r, t, Math.max(4, Math.floor(lod.segments / 3)), lod.segments),
      c,
      [x, y, z],
      rot,
    );
  }
  function shape(points, c, depth, pos = [0, 0, 0], rot = [0, 0, 0]) {
    const s = new T.Shape();
    points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    add(g, c, pos, rot);
  }
  function lathe(points, c, pos = [0, 0, 0]) {
    add(
      new T.LatheGeometry(
        points.map(([r, y]) => new T.Vector2(r, y)),
        lod.segments,
      ),
      c,
      pos,
    );
  }
  function build(id) {
    const high = lod.detail === 2,
      detailed = lod.detail > 0;
    switch (id) {
      case "prop.fence-rail":
        for (const x of [-0.97, 0.97]) {
          box(0.14, 1.0, 0.17, C.woodEdge, x, 0.5, 0, 0.025);
          if (detailed) box(0.18, 0.055, 0.2, C.woodLight, x, 1.0, 0, 0.015);
        }
        for (const y of [0.34, 0.71]) {
          box(1.95, 0.13, 0.1, C.woodLight, 0, y, 0.045, 0.02);
          if (high)
            for (const x of [-0.88, 0.88])
              cyl(0.018, 0.018, 0.012, C.iron, x, y, 0.102, [Math.PI / 2, 0, 0]);
        }
        if (detailed) box(1.92, 0.025, 0.018, C.woodEdge, 0, 0.68, 0.106, 0.005);
        break;
      case "prop.crate":
        box(0.77, 0.68, 0.61, C.wood, 0, 0.34, 0, 0.012);
        if (detailed) {
          for (const z of [-0.307, 0.307])
            for (let i = 0; i < 5; i++)
              box(0.74, 0.12, 0.026, i % 2 ? C.woodLight : C.wood, 0, 0.075 + i * 0.133, z, 0.005);
          for (const x of [-0.393, 0.393])
            for (let i = 0; i < 5; i++)
              box(0.024, 0.12, 0.6, i % 2 ? C.woodLight : C.wood, x, 0.075 + i * 0.133, 0, 0.005);
          for (const x of [-0.32, 0.32])
            for (const z of [-0.325, 0.325]) box(0.095, 0.68, 0.035, C.woodEdge, x, 0.34, z, 0.006);
          for (const z of [-0.327, 0.327]) {
            box(0.74, 0.075, 0.035, C.woodEdge, 0, 0.62, z);
            box(0.74, 0.075, 0.035, C.woodEdge, 0, 0.07, z);
          }
          if (high)
            for (const z of [-0.348, 0.348])
              for (const x of [-0.32, 0.32])
                for (const y of [0.08, 0.62])
                  cyl(0.012, 0.012, 0.008, C.iron, x, y, z, [Math.PI / 2, 0, 0]);
          for (let x = -0.3; x <= 0.3; x += 0.12)
            box(0.11, 0.022, 0.59, C.woodLight, x, 0.685, 0, 0.005);
        }
        break;
      case "prop.barrel": {
        lathe(
          [
            [0, 0],
            [0.26, 0],
            [0.275, 0.06],
            [0.32, 0.24],
            [0.34, 0.46],
            [0.32, 0.68],
            [0.275, 0.86],
            [0.26, 0.91],
            [0, 0.91],
          ],
          C.woodLight,
        );
        for (const y of [0.13, 0.38, 0.54, 0.79])
          cyl(
            y > 0.24 && y < 0.7 ? 0.343 : 0.304,
            y > 0.24 && y < 0.7 ? 0.343 : 0.304,
            0.055,
            C.iron,
            0,
            y,
          );
        if (detailed) {
          cyl(0.245, 0.245, 0.025, C.wood, 0, 0.91);
          for (let i = 0; i < (high ? 20 : 12); i++) {
            const angle = (i * 2 * Math.PI) / (high ? 20 : 12);
            rod(
              [Math.sin(angle) * 0.274, 0.064, Math.cos(angle) * 0.274],
              [Math.sin(angle) * 0.337, 0.46, Math.cos(angle) * 0.337],
              0.006,
              C.woodEdge,
            );
            rod(
              [Math.sin(angle) * 0.337, 0.46, Math.cos(angle) * 0.337],
              [Math.sin(angle) * 0.274, 0.85, Math.cos(angle) * 0.274],
              0.006,
              C.woodEdge,
            );
          }
        }
        if (high)
          for (const y of [0.38, 0.54])
            cyl(0.018, 0.018, 0.012, C.ironLight, 0, y, 0.349, [Math.PI / 2, 0, 0]);
        break;
      }
      case "prop.bench":
        for (const x of [-0.61, 0.61])
          for (const z of [-0.21, 0.21])
            box(0.085, 0.45, 0.085, C.woodEdge, x, 0.225, z, 0.01, [0, 0, x > 0 ? -0.03 : 0.03]);
        for (const z of [-0.18, 0, 0.18]) box(1.5, 0.075, 0.15, C.greenDark, 0, 0.45, z, 0.02);
        for (const x of [-0.61, 0.61]) rod([x, 0.43, -0.19], [x, 0.9, -0.26], 0.052, C.woodEdge);
        for (const y of [0.63, 0.78])
          box(1.5, 0.125, 0.065, C.green, 0, y, -0.235, 0.015, [-0.12, 0, 0]);
        if (detailed)
          for (const x of [-0.6, 0.6]) box(0.13, 0.06, 0.36, C.greenDark, x, 0.67, 0.015, 0.02);
        if (high)
          for (const x of [-0.6, 0.6])
            for (const y of [0.63, 0.78])
              cyl(0.012, 0.012, 0.008, C.iron, x, y, -0.195, [Math.PI / 2, 0, 0]);
        break;
      case "prop.lantern":
        box(0.34, 0.075, 0.34, C.iron, 0, 0.037, 0, 0.015);
        box(0.31, 0.065, 0.31, C.iron, 0, 0.48, 0, 0.015);
        cyl(0.08, 0.15, 0.1, C.iron, 0, 0.56);
        add(new T.BoxGeometry(0.21, 0.32, 0.21), C.gold, [0, 0.27, 0], [0, 0, 0], [1, 1, 1], true);
        for (const x of [-0.132, 0.132])
          for (const z of [-0.132, 0.132]) box(0.028, 0.39, 0.028, C.iron, x, 0.26, z, 0.004);
        if (detailed) {
          torus(0.105, 0.015, C.iron, 0, 0.62, 0);
          for (const z of [-0.142, 0.142]) box(0.28, 0.023, 0.02, C.iron, 0, 0.14, z, 0.004);
        } else box(0.16, 0.05, 0.03, C.iron, 0, 0.64, 0);
        if (high)
          for (const x of [-0.17, 0.17]) box(0.023, 0.036, 0.34, C.ironLight, x, 0.082, 0, 0.005);
        break;
      case "prop.signpost":
        box(0.15, 1.69, 0.15, C.woodEdge, 0, 0.845, 0, 0.016);
        cyl(0.1, 0.1, 0.08, C.trim, 0, 1.68);
        shape(
          [
            [-0.59, -0.13],
            [0.43, -0.13],
            [0.58, 0],
            [0.43, 0.13],
            [-0.59, 0.13],
          ],
          C.woodLight,
          0.075,
          [-0.13, 1.36, -0.038],
        );
        shape(
          [
            [-0.58, 0],
            [-0.43, -0.13],
            [0.59, -0.13],
            [0.59, 0.13],
            [-0.43, 0.13],
          ],
          C.trim,
          0.075,
          [0.13, 1.04, -0.038],
        );
        if (detailed) {
          for (const x of [-0.5, 0.33])
            cyl(0.02, 0.02, 0.018, C.iron, x, 1.36, 0.047, [Math.PI / 2, 0, 0]);
          for (const x of [-0.33, 0.5])
            cyl(0.02, 0.02, 0.018, C.iron, x, 1.04, 0.047, [Math.PI / 2, 0, 0]);
        }
        break;
      case "prop.handcart": {
        box(1.1, 0.1, 1.25, C.woodEdge, 0, 0.45, -0.08, 0.015);
        for (const x of [-0.53, 0.53]) box(0.07, 0.38, 1.25, C.woodLight, x, 0.61, -0.08, 0.012);
        box(1.1, 0.38, 0.065, C.woodLight, 0, 0.61, -0.66, 0.012);
        if (detailed)
          for (let i = 0; i < 6; i++)
            box(
              0.16,
              0.025,
              1.19,
              i % 2 ? C.wood : C.woodLight,
              -0.42 + i * 0.168,
              0.508,
              -0.08,
              0.005,
            );
        rod([-0.47, 0.44, 0.5], [-0.44, 0.68, 1.04], 0.045, C.woodEdge);
        rod([0.47, 0.44, 0.5], [0.44, 0.68, 1.04], 0.045, C.woodEdge);
        rod([-0.44, 0.68, 1.04], [0.44, 0.68, 1.04], 0.048, C.woodEdge);
        const wheel = 0.345;
        rod([-0.7, 0.35, -0.1], [0.7, 0.35, -0.1], 0.045, C.iron);
        for (const x of [-0.64, 0.64]) {
          torus(wheel - 0.045, 0.048, C.woodEdge, x, 0.35, -0.1, [0, Math.PI / 2, 0]);
          torus(wheel - 0.015, 0.022, C.iron, x, 0.35, -0.1, [0, Math.PI / 2, 0]);
          cyl(0.095, 0.095, 0.105, C.ironLight, x, 0.35, -0.1, [0, 0, Math.PI / 2]);
          for (let i = 0; i < (high ? 8 : 6); i++) {
            const a = (i * 2 * Math.PI) / (high ? 8 : 6);
            rod(
              [x, 0.35, -0.1],
              [x, 0.35 + Math.sin(a) * (wheel - 0.07), -0.1 + Math.cos(a) * (wheel - 0.07)],
              0.022,
              C.woodLight,
            );
          }
        }
        // A contrasting worn notch on the right wheel is an intentionally authored clue.
        box(0.018, 0.065, 0.066, C.woodLight, 0.697, 0.65, -0.19, 0.004);
        if (high)
          for (const x of [-0.53, 0.53])
            for (const z of [-0.58, 0.44]) cyl(0.014, 0.014, 0.013, C.iron, x, 0.73, z, [0, 0, 0]);
        break;
      }
      case "prop.trophy":
        box(0.42, 0.09, 0.35, C.woodEdge, 0, 0.045, 0, 0.025);
        box(0.3, 0.05, 0.24, C.brassDark, 0, 0.11, 0, 0.01);
        cyl(0.055, 0.085, 0.18, C.brass, 0, 0.215);
        cyl(0.11, 0.065, 0.055, C.brassDark, 0, 0.325);
        ellipsoid(0.18, 0.145, 0.12, C.brass, 0, 0.485);
        ellipsoid(0.1, 0.07, 0.07, C.brass, 0, 0.46, 0.105);
        for (const x of [-0.038, 0.038]) ellipsoid(0.014, 0.02, 0.012, C.brassDark, x, 0.46, 0.17);
        for (const x of [-0.11, 0.11])
          shape(
            [
              [-0.05, 0],
              [0.04, 0],
              [0.02, 0.105],
            ],
            C.brass,
            0.045,
            [x, 0.58, -0.025],
            [0, 0, x > 0 ? -0.21 : 0.21],
          );
        if (detailed) for (const x of [-0.19, 0.19]) torus(0.065, 0.017, C.brass, x, 0.48, 0);
        if (high) box(0.15, 0.032, 0.006, C.brass, 0, 0.043, 0.179, 0.002);
        break;
      case "prop.evidence-tag":
        shape(
          [
            [-0.085, 0],
            [0.085, 0],
            [0.085, 0.15],
            [0.045, 0.2],
            [-0.045, 0.2],
            [-0.085, 0.15],
          ],
          C.paper,
          0.012,
          [0, 0, -0.006],
        );
        if (detailed) torus(0.019, 0.007, C.brassDark, 0, 0.186, 0.018);
        // Tulip stamp consists of solid silhouette; numeral is supplied separately by UI.
        box(0.012, 0.068, 0.008, C.greenDark, 0, 0.063, 0.012, 0.002);
        shape(
          [
            [-0.047, 0],
            [0.047, 0],
            [0.047, 0.048],
            [0.02, 0.028],
            [0, 0.055],
            [-0.02, 0.028],
            [-0.047, 0.048],
          ],
          C.red,
          0.005,
          [0, 0.09, 0.014],
        );
        if (high)
          shape(
            [
              [0, 0],
              [0.035, 0.035],
              [0.007, 0.038],
            ],
            C.greenDark,
            0.005,
            [0, 0.042, 0.016],
          );
        break;
      case "prop.apple":
        // Slight shoulder lobing, single continuous silhouette at all LOD.
        lathe(
          [
            [0, 0],
            [0.068, 0.012],
            [0.107, 0.046],
            [0.116, 0.095],
            [0.105, 0.154],
            [0.073, 0.187],
            [0.032, 0.182],
            [0, 0.17],
          ],
          C.apple,
        );
        rod([0, 0.164, 0], [0.018, 0.225, 0.015], 0.012, C.wood);
        shape(
          [
            [0, 0],
            [0.08, 0.018],
            [0.05, 0.045],
            [0.018, 0.037],
          ],
          C.leaf,
          0.008,
          [0.015, 0.207, 0.007],
          [-0.35, 0, 0.28],
        );
        break;
      case "prop.herring-tin":
        box(0.36, 0.085, 0.23, C.tin, 0, 0.043, 0, 0.018);
        box(0.323, 0.01, 0.2, C.iron, 0, 0.087, 0, 0.008);
        box(0.36, 0.025, 0.23, C.ironLight, 0, 0.097, 0, 0.014);
        // Open lid rises from rear edge; label material is original solid block.
        box(0.355, 0.018, 0.23, C.tin, 0, 0.17, -0.121, 0.012, [-1.28, 0, 0]);
        for (const x of [-0.09, 0.06]) {
          ellipsoid(0.034, 0.024, 0.081, C.fish, x, 0.117, 0.01, [0, 0.08, 0]);
          shape(
            [
              [-0.038, 0.052],
              [0.038, 0.052],
              [0, 0],
            ],
            C.ironLight,
            0.009,
            [x, 0.128, -0.06],
            [Math.PI / 2, 0, 0],
          );
          if (detailed) {
            ellipsoid(0.006, 0.006, 0.007, C.iron, x + 0.015, 0.14, 0.065);
            shape(
              [
                [0, 0],
                [0.028, 0.018],
                [0.006, 0.03],
              ],
              C.ironLight,
              0.006,
              [x + 0.023, 0.118, 0.008],
              [-Math.PI / 2, 0, 0],
            );
          }
        }
        if (high) box(0.2, 0.022, 0.015, C.gold, 0, 0.046, 0.121, 0.005);
        break;
      case "prop.blue-bag":
        box(0.44, 0.4, 0.19, C.blue, 0, 0.2, 0, 0.055);
        box(0.43, 0.15, 0.205, C.blueDark, 0, 0.33, 0.017, 0.03);
        for (const x of [-0.15, 0.15]) box(0.048, 0.36, 0.025, C.gold, x, 0.208, 0.111, 0.008);
        rod([-0.14, 0.39, 0], [-0.15, 0.47, 0], 0.024, C.woodEdge);
        rod([0.14, 0.39, 0], [0.15, 0.47, 0], 0.024, C.woodEdge);
        rod([-0.15, 0.47, 0], [0.15, 0.47, 0], 0.024, C.woodEdge);
        if (detailed) box(0.27, 0.12, 0.028, C.blueDark, 0, 0.17, 0.119, 0.022);
        if (high)
          for (const x of [-0.15, 0.15]) box(0.056, 0.05, 0.025, C.brass, x, 0.3, 0.13, 0.004);
        break;
      default:
        throw new Error("unknown asset " + id);
    }
    const root = new T.Group();
    root.name = id;
    const material = new T.MeshStandardMaterial({
      name: "palette",
      vertexColors: true,
      roughness: 0.8,
      metalness: 0,
    });
    for (const [i, array] of [parts, emissive].entries()) {
      if (!array.length) continue;
      const combined = mergeGeometries(array, false);
      for (const part of array) part.dispose();
      if (!combined) throw new Error("merge failed " + id);
      const g = mergeVertices(combined, 1e-5);
      combined.dispose();
      const mat =
        i === 0
          ? material
          : new T.MeshStandardMaterial({
              name: "lantern-glow",
              vertexColors: true,
              roughness: 1,
              emissive: C.gold,
              emissiveIntensity: 0.75,
            });
      const mesh = new T.Mesh(g, mat);
      mesh.name = i === 0 ? "body" : "glow";
      root.add(mesh);
    }
    return root;
  }
  return build;
}
function snap(n) {
  return Math.round(n * 1e6) / 1e6;
}
function sha(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}
await fs.mkdir(output, { recursive: true });
const manifest = {
  schemaVersion: 1,
  library: "pig-game-props",
  assetUnits: "nominal-m",
  entries: [],
};
for (const [id, conf] of Object.entries(configs)) {
  const slug = id.slice(5);
  const lodEntries = [];
  let localBounds;
  for (const lod of lods) {
    const root = meshBuilder(lod)(id);
    const b = new T.Box3().setFromObject(root);
    const min = b.min.toArray().map(snap),
      max = b.max.toArray().map(snap);
    if (!localBounds) localBounds = { min, max };
    if (min[1] < -0.015 || ![...min, ...max].every(Number.isFinite))
      throw new Error("invalid bounds " + id + " " + lod.level + " " + JSON.stringify(min));
    const triangles = root.children.reduce(
      (sum, m) => sum + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3,
      0,
    );
    const glb = Buffer.from(
      await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: false }),
    );
    const file = slug + "." + lod.level + ".glb";
    await fs.writeFile(path.join(output, file), glb);
    lodEntries.push({
      level: lod.level,
      source: file,
      sourceKind: "glb",
      triangleBudget: triangles,
      maxDrawCalls: root.children.length,
      maxDistance: lod.distance,
      sha256: sha(glb),
      bytes: glb.length,
      bounds: { min, max },
    });
    for (const mesh of root.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  manifest.entries.push({
    assetId: id,
    version: "1.0.0-prototype",
    label: conf.label,
    category: conf.sel,
    provenance: {
      kind: "original-procedural",
      source: "scripts/assets/build-props.mjs",
      license: "LicenseRef-ProjectOriginal",
      authorship: "Pig Game project (original generated model; no external textures)",
    },
    origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
    localBounds,
    colliderOwner: conf.collision ? "world" : "none",
    colliders: conf.collision
      ? [{ kind: "box", center: conf.collision.center, halfExtents: conf.collision.half }]
      : [],
    lods: lodEntries,
    materials: id === "prop.lantern" ? ["palette", "lantern-glow"] : ["palette"],
    repeatable: conf.repeat,
    placementNotes: conf.place,
  });
}
const prettier = req("prettier");
const formatOptions = await prettier.resolveConfig(
  path.join(project, "public/assets/models/props/manifest.json"),
);
const formatted = await prettier.format(JSON.stringify(manifest), {
  ...formatOptions,
  parser: "json",
});
await fs.writeFile(path.join(output, "manifest.json"), formatted);
console.log(
  manifest.entries
    .map(
      (e) =>
        e.assetId +
        " " +
        e.lods.map((v) => v.level + ": " + v.triangleBudget + "tri/" + v.bytes + "B").join(" "),
    )
    .join("\n"),
);
