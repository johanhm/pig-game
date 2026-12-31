import { ToyBuilder } from "./toyGeometry";
const H = Math.PI / 2;
const fenceWood = "#b29268",
  white = "#eee7d4";
export function playgroundField(half: number) {
  const b = new ToyBuilder();
  b.box([half * 2 + 0.3, 0.18, half * 2 + 0.3], "#839d65", [0, -0.09, 0]);
  // A sandy lane guides the player toward the gate; soft fence marks the local arena.
  b.box([2.6, 0.02, 3.8], "#d3c3a1", [0, 0.01, half - 1.6]);
  for (const side of [-1, 1]) {
    for (let p = -half; p <= half; p += 1.8) {
      if (side !== 1 || Math.abs(p) > 1.45)
        b.box([0.14, 0.86, 0.14], fenceWood, [p, 0.43, side * half]);
      b.box([0.14, 0.86, 0.14], fenceWood, [side * half, 0.43, p]);
    }
    for (const height of [0.25, 0.62]) {
      b.box([0.11, 0.12, half * 2], white, [side * half, height, 0]);
      if (side === -1) b.box([half * 2, 0.12, 0.11], white, [0, height, -half]);
      else {
        const width = half - 1.4;
        b.box([width, 0.12, 0.11], white, [-(half + 1.4) / 2, height, half]).box(
          [width, 0.12, 0.11],
          white,
          [(half + 1.4) / 2, height, half],
        );
      }
    }
  }
  b.box([0.17, 1.65, 0.17], "#b56b52", [-1.42, 0.825, half])
    .box([0.17, 1.65, 0.17], "#b56b52", [1.42, 0.825, half])
    .box([3.05, 0.26, 0.23], "#ddb75d", [0, 1.58, half]);
  for (const x of [-0.9, 0, 0.9]) b.ring(0.23, 0.075, "#657d9c", [x, 1.65, half + 0.15]);
  return b.finish();
}
export function hayStack() {
  const b = new ToyBuilder();
  for (let i = 0; i < 3; i++) {
    const size = 1.3 - i * 0.16,
      y = 0.28 + i * 0.5;
    const pos: [number, number, number] = [i % 2 ? 0.075 : -0.07, y, 0];
    b.box([size, 0.51, size * 0.76], "#c6a657", pos, [0, i * 0.16, 0]);
    for (const x of [-0.27, 0.27])
      b.box([0.045, 0.53, size * 0.78], "#876d40", [x + pos[0], y, 0], [0, i * 0.16, 0]);
    for (let k = 0; k < 8; k++)
      b.box([size * 0.84, 0.022, 0.025], k % 2 ? "#d8bc70" : "#aa8d48", [
        pos[0],
        y - 0.22 + k * 0.057,
        size * 0.39,
      ]);
  }
  return b.finish();
}
export function bucketStack() {
  const b = new ToyBuilder();
  for (let i = 0; i < 4; i++) {
    const y = 0.24 + i * 0.33;
    const radius = 0.48 - i * 0.025;
    const color = ["#64999e", "#d6a64c", "#ca795e", "#83a375"][i];
    b.cylinder(radius, radius * 0.74, 0.43, color, [i % 2 ? 0.04 : -0.04, y, 0]).ring(
      radius,
      0.035,
      white,
      [0, y + 0.2, 0],
      [H, 0, 0],
    );
  }
  b.ring(0.32, 0.04, "#646362", [0, 1.44, 0]);
  return b.finish();
}
export function bouncePad(radius: number) {
  const b = new ToyBuilder();
  b.cylinder(radius, radius, 0.16, "#547b90", [0, 0.16, 0])
    .cylinder(radius * 0.86, radius * 0.86, 0.08, "#3e677d", [0, 0.24, 0])
    .ring(radius * 0.92, 0.11, "#d28c55", [0, 0.26, 0], [H, 0, 0]);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    b.cylinder(0.065, 0.065, 0.3, "#8d9297", [
      Math.cos(a) * radius * 0.84,
      0.15,
      Math.sin(a) * radius * 0.84,
    ]);
  }
  for (const angle of [0, H])
    b.box([radius * 0.9, 0.02, 0.055], white, [0, 0.29, 0], [0, angle, 0]);
  return b.finish();
}
export function friendlySheepBody() {
  const b = new ToyBuilder();
  for (const x of [-0.26, 0.26])
    for (const z of [-0.25, 0.25]) b.cylinder(0.075, 0.085, 0.38, "#776351", [x, 0.19, z]);
  b.ellipsoid([0.43, 0.34, 0.5], "#e8debe", [0, 0.58, 0]);
  for (let i = 0; i < 7; i++) {
    const a = i * 2.399963;
    b.ellipsoid([0.24, 0.23, 0.26], i % 2 ? "#e8debe" : "#ded0a9", [
      Math.cos(a) * 0.29,
      0.62 + Math.sin(a) * 0.2,
      ((i % 3) - 1) * 0.21,
    ]);
  }
  b.ellipsoid([0.13, 0.14, 0.15], "#e5d7b8", [0, 0.62, -0.52]);
  return b.finish();
}
export function friendlySheepHead() {
  const b = new ToyBuilder();
  b.ellipsoid([0.23, 0.25, 0.23], "#83725f", [0, 0, 0]).ellipsoid(
    [0.18, 0.13, 0.17],
    "#9c8872",
    [0, -0.09, 0.17],
  );
  for (const x of [-1, 1]) {
    b.ellipsoid([0.15, 0.095, 0.07], "#88755f", [x * 0.22, 0.08, -0.03], [0, 0, x * 0.3]);
    b.ellipsoid([0.05, 0.055, 0.05], "#292d29", [x * 0.14, 0.065, 0.16]);
  }
  return b.finish();
}
