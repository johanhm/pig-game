import { board, combine, type Part, type Vec3 } from "./environmentMesh";

type HomeKind =
  | "cattle"
  | "stable"
  | "sheep"
  | "pig"
  | "rabbit"
  | "kennel"
  | "cat"
  | "waterfowl"
  | "hen"
  | "paddock";
const styles: Readonly<
  Record<Exclude<HomeKind, "paddock">, readonly [number, number, number, string, string]>
> = {
  cattle: [4.4, 2.6, 2.65, "#a34937", "#3f5154"],
  stable: [3.8, 2.6, 2.8, "#91412f", "#52645d"],
  sheep: [3.1, 2.2, 2.1, "#a47b4e", "#506154"],
  pig: [3.2, 2.25, 1.75, "#ba7656", "#67584e"],
  rabbit: [2.15, 1.25, 1.5, "#b58d57", "#5a746a"],
  kennel: [1.4, 1.45, 1.3, "#a34736", "#39484c"],
  cat: [1.1, 1.0, 1.1, "#b99364", "#647b79"],
  waterfowl: [2.0, 1.5, 1.35, "#748b92", "#536361"],
  hen: [2.3, 1.5, 1.65, "#ab4735", "#34454b"],
};
export function createAnimalHomeGeometry(kind: HomeKind) {
  const parts: Part[] = [];
  const add = (size: Vec3, color: string, position: Vec3, rotation?: Vec3) =>
    parts.push(board(size, color, position, rotation));
  const cream = "#e9d8b8",
    wood = "#927049",
    dark = "#694c38";
  if (kind === "paddock") {
    const panels: readonly (readonly [number, number, number, number])[] = [
      [-6, -6, 6, -6],
      [-6, -6, -6, 6],
      [6, -6, 6, 6],
      [-6, 6, -2, 6],
      [2, 6, 6, 6],
    ];
    const posts = new Set<string>();
    for (const [x1, z1, x2, z2] of panels) {
      const dx = x2 - x1,
        dz = z2 - z1,
        len = Math.hypot(dx, dz),
        yaw = Math.atan2(-dz, dx);
      for (const y of [0.4, 0.82, 1.09])
        add([len, 0.1, 0.1], wood, [(x1 + x2) / 2, y, (z1 + z2) / 2], [0, yaw, 0]);
      const n = Math.ceil(len / 2.5);
      for (let i = 0; i <= n; i++) {
        const x = x1 + (dx * i) / n,
          z = z1 + (dz * i) / n,
          key = x + ":" + z;
        if (!posts.has(key)) {
          posts.add(key);
          add([0.15, 1.23, 0.15], dark, [x, 0.615, z]);
        }
      }
    }
    // Bright end gate-post caps identify the wide, unobstructed entrance.
    for (const x of [-2, 2]) add([0.19, 0.08, 0.19], cream, [x, 1.255, 6]);
    return combine(parts);
  }
  const [w, d, h, paint, roof] = styles[kind],
    hw = w / 2,
    hd = d / 2,
    wallHeight = h - 0.35;
  const raised = kind === "rabbit" ? 0.3 : kind === "hen" ? 0.23 : 0;
  // Open front, timber slat side and back walls; generous usable shelter inside.
  add([w, wallHeight, 0.11], paint, [0, wallHeight / 2, -hd + 0.055]);
  for (const s of [-1, 1]) add([0.11, wallHeight, d], paint, [s * (hw - 0.055), wallHeight / 2, 0]);
  for (const x of [-hw + 0.07, hw - 0.07])
    for (const z of [-hd + 0.06, hd - 0.06])
      add([0.14, wallHeight + 0.06, 0.13], cream, [x, (wallHeight + 0.06) / 2, z]);
  const slats = Math.min(13, Math.floor(w / 0.23));
  for (let i = 1; i < slats; i++)
    add([0.032, wallHeight - 0.06, 0.032], dark, [
      -hw + (w * i) / slats,
      wallHeight / 2,
      -hd - 0.014,
    ]);
  for (const s of [-1, 1])
    for (let i = 1; i < Math.floor(d / 0.25); i++)
      add([0.025, wallHeight - 0.06, 0.025], dark, [
        s * (hw + 0.012),
        wallHeight / 2,
        -hd + 0.25 * i,
      ]);
  if (raised > 0) add([w - 0.15, 0.08, d - 0.12], wood, [0, raised, 0]);
  else add([w - 0.18, 0.04, d - 0.14], "#c6af7c", [0, 0.02, 0]);
  // Two low-pitched overlapping roof boards in a durable rural silhouette.
  const length = (d + 0.24) / 2;
  for (const s of [-1, 1])
    add(
      [w + 0.28, 0.11, length / Math.cos(0.25)],
      roof,
      [0, wallHeight + 0.18, s * length * 0.48],
      [s * 0.25, 0, 0],
    );
  add([w + 0.3, 0.09, 0.11], roof, [0, wallHeight + 0.31, 0]);
  add([w, 0.13, 0.12], cream, [0, wallHeight - 0.04, hd - 0.038]);
  // Each type gets a recognizable functional detail rather than color-only recolors.
  if (kind === "cattle" || kind === "stable") {
    if (kind === "stable") {
      for (const x of [-w * 0.25, w * 0.25]) {
        add([w * 0.36, 0.53, 0.08], wood, [x, 0.32, hd - 0.04]);
        add([w * 0.36, 0.08, 0.09], cream, [x, 0.61, hd - 0.04]);
        add([0.08, wallHeight, 0.1], cream, [0, wallHeight / 2, hd - 0.05]);
      }
    }
    add([w * 0.52, 0.31, 0.39], dark, [0, 0.17, -hd + 0.4]);
    add([w * 0.46, 0.035, 0.28], "#749ba5", [0, 0.345, -hd + 0.4]);
  } else if (kind === "pig" || kind === "sheep" || kind === "waterfowl") {
    const x = hw * 0.52;
    add([w * 0.38, 0.22, 0.33], wood, [x, 0.11, hd + 0.24]);
    add([w * 0.32, 0.025, 0.27], kind === "sheep" ? "#ccb173" : "#80b3bf", [x, 0.234, hd + 0.24]);
    if (kind === "pig") {
      for (const s of [-1, 1]) {
        add([0.1, 0.65, 0.56], wood, [s * (hw - 0.1), 0.34, hd + 0.28]);
        add([0.11, 0.75, 0.11], dark, [s * (hw - 0.1), 0.39, hd + 0.53]);
      }
    }
  } else if (kind === "rabbit" || kind === "hen") {
    // Raised little ramp and a low open-mesh exercise run with a gate.
    add([w * 0.32, 0.06, kind === "rabbit" ? 0.9 : 0.7], wood, [0, 0.18, hd + 0.23], [0.32, 0, 0]);
    if (kind === "rabbit") {
      for (const s of [-1, 1]) {
        for (const y of [0.09, 0.57])
          add([0.07, 0.07, 1.25], wood, [s * (hw - 0.04), y, hd + 0.63]);
        for (let z = hd + 0.12; z < hd + 1.24; z += 0.18)
          add([0.025, 0.49, 0.025], "#7c8079", [s * (hw - 0.04), 0.32, z]);
        add([0.075, 0.65, 0.075], dark, [s * (hw - 0.04), 0.33, hd + 1.22]);
      }
    } else {
      add([0.42, 0.35, 0.035], cream, [-hw * 0.52, wallHeight * 0.72, hd]);
      add([0.31, 0.24, 0.055], "#53696e", [-hw * 0.52, wallHeight * 0.72, hd + 0.012]);
    }
  } else if (kind === "kennel" || kind === "cat") {
    add([w * 0.5, 0.06, d * 0.45], "#c4a577", [0, 0.06, 0]);
    if (kind === "cat") add([w * 0.43, 0.08, d * 0.38], wood, [hw * 0.24, 0.34, -hd * 0.37]);
    else add([w * 0.27, 0.15, 0.25], "#748f96", [hw * 0.55, 0.08, hd + 0.16]);
  }
  return combine(parts);
}
export const animalHomeKind = (assetId: string): HomeKind | undefined => {
  const id = assetId.replace(/^building\.animal-home-/, "");
  return id === "paddock" || Object.prototype.hasOwnProperty.call(styles, id)
    ? (id as HomeKind)
    : undefined;
};
