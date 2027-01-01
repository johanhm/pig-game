import { board, combine, type Part, type Vec3 } from "./environmentMesh";
/** Original little red timber coop, wooden ramp, and open wire-run on one level. */
export function createChickenYardGeometry() {
  const parts: Part[] = [];
  const add = (size: Vec3, color: string, position: Vec3, rotation?: Vec3) =>
    parts.push(board(size, color, position, rotation));
  const wood = "#967145",
    red = "#ab4735",
    cream = "#f9dfad",
    roof = "#34454b",
    wire = "#6e7775";
  // Coop at the back, raised wooden floor, overlapping slats and pitched shingle panels.
  for (const x of [-1.22, 1.22])
    for (const z of [-2.3, -0.9]) add([0.16, 0.45, 0.16], wood, [x, 0.225, z]);
  add([2.8, 1.32, 1.9], red, [0, 1.01, -1.6]);
  for (let x = -1.27; x <= 1.28; x += 0.19) add([0.025, 1.3, 0.04], "#7d3228", [x, 1.01, -0.63]);
  for (const x of [-1.4, 1.4]) add([0.075, 1.36, 0.1], cream, [x, 1.01, -0.61]);
  add([3.11, 0.15, 1.13], roof, [0, 1.79, -2.08], [-0.38, 0, 0]);
  add([3.11, 0.15, 1.13], roof, [0, 1.79, -1.12], [0.38, 0, 0]);
  add([0.64, 0.77, 0.045], cream, [0, 0.82, -0.62]);
  add([0.48, 0.61, 0.06], "#392923", [0, 0.82, -0.585]);
  add([0.65, 0.08, 1.26], wood, [0, 0.225, 0.02], [0.33, 0, 0]);
  for (let i = 0; i < 6; i++)
    add([0.64, 0.06, 0.055], "#775338", [0, 0.075 + i * 0.065, 0.56 - i * 0.18]);
  // Window with cream trim and four dark glazing panes.
  add([0.57, 0.52, 0.048], cream, [-0.93, 1.19, -0.62]);
  add([0.42, 0.37, 0.06], "#354f58", [-0.93, 1.19, -0.59]);
  add([0.035, 0.39, 0.07], cream, [-0.93, 1.19, -0.55]);
  add([0.44, 0.035, 0.07], cream, [-0.93, 1.19, -0.55]);
  const posts = new Set<string>();
  function panel(a: readonly [number, number], b: readonly [number, number]) {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz),
      yaw = Math.atan2(-dz, dx);
    const center: Vec3 = [(a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2];
    for (const y of [0.12, 1.13])
      add([length, 0.09, 0.085], wood, [center[0], y, center[2]], [0, yaw, 0]);
    for (let i = 1; i < Math.ceil(length / 0.55); i++) {
      const t = i / Math.ceil(length / 0.55);
      add([0.025, 1, 0.025], wire, [a[0] + dx * t, 0.63, a[1] + dz * t]);
    }
    for (const y of [0.34, 0.57, 0.8])
      add([length, 0.021, 0.021], wire, [center[0], y, center[2]], [0, yaw, 0]);
    for (const p of [a, b]) {
      const key = p.join(":");
      if (!posts.has(key)) {
        posts.add(key);
        add([0.125, 1.29, 0.125], wood, [p[0], 0.645, p[1]]);
      }
    }
  }
  panel([-3.8, -2.8], [3.8, -2.8]);
  panel([-3.8, -2.8], [-3.8, 3]);
  panel([3.8, -2.8], [3.8, 3]);
  panel([-3.8, 3], [-1.0, 3]);
  panel([1.0, 3], [3.8, 3]); // wide open gate for visitors
  // A low feeder and water trough in the run.
  add([0.72, 0.19, 0.38], "#d4b77c", [2.2, 0.11, 0.5]);
  add([0.6, 0.035, 0.28], "#b58b45", [2.2, 0.205, 0.5]);
  add([0.63, 0.18, 0.38], "#576f79", [-2.2, 0.1, 0.7]);
  add([0.53, 0.022, 0.28], "#77b6c8", [-2.2, 0.19, 0.7]);
  return combine(parts);
}
