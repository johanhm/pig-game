import { ToyBuilder } from "./toyGeometry";

/** A wall-mounted cream rotary telephone. All geometry is in the existing
 * wall/counter envelope, so no additional ground collision is necessary. */
export function homePhone(b: ToyBuilder) {
  const x = 1.02,
    y = 1.57,
    z = -1.285;
  const ivory = "#ede0bf",
    dark = "#695749",
    brass = "#bd9264",
    cream = "#fff3d4";
  // Rounded cabinet, handset rest, dial and circular finger holes.
  b.box([0.32, 0.39, 0.105], dark, [x, y, z]);
  b.ellipsoid([0.147, 0.183, 0.071], ivory, [x, y, z + 0.06]);
  b.cylinder(0.1, 0.1, 0.015, dark, [x + 0.028, y - 0.05, z + 0.139], [Math.PI / 2, 0, 0]);
  b.cylinder(0.085, 0.085, 0.016, brass, [x + 0.028, y - 0.05, z + 0.15], [Math.PI / 2, 0, 0]);
  b.cylinder(0.036, 0.036, 0.018, cream, [x + 0.028, y - 0.05, z + 0.162], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    b.cylinder(
      0.012,
      0.012,
      0.009,
      dark,
      [x + 0.028 + 0.062 * Math.cos(a), y - 0.05 + 0.062 * Math.sin(a), z + 0.164],
      [Math.PI / 2, 0, 0],
    );
  }
  // Vertical curved handset, separate from body, with visible speaker ends.
  b.ellipsoid([0.046, 0.127, 0.04], ivory, [x - 0.14, y + 0.015, z + 0.117], [0, 0, -0.07]);
  for (const sign of [-1, 1]) {
    b.ellipsoid([0.063, 0.052, 0.059], cream, [x - 0.15, y + sign * 0.137, z + 0.12]);
    b.ellipsoid([0.04, 0.033, 0.008], dark, [x - 0.15, y + sign * 0.137, z + 0.175]);
  }
  // Coiled cable hanging safely along wall above worktop.
  for (let i = 0; i < 8; i++) {
    b.ring(
      0.02,
      0.006,
      dark,
      [x - 0.15 + i * 0.013, y - 0.215 - Math.sin((i / 7) * Math.PI) * 0.04, z + 0.075],
      [Math.PI / 2, 0, 0],
    );
  }
}
