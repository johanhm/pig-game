import * as THREE from "three";
import { board, combine, painted, tone, type Part } from "./environmentMesh";

/** A bounded reusable rail run: a pair of solid rails, regularly spaced timber
 * posts with bevelled caps, and flush face bolts. Local +X is the run axis.
 * End positions remain unchanged; visual-only, never creates collision. */
export function createFenceRunGeometry(length: number, railColor: string, postColor: string) {
  if (!Number.isFinite(length) || length <= 0 || length > 1024)
    throw new RangeError("Invalid fence run length");
  const segments = Math.max(1, Math.ceil(length / 1.85));
  const step = length / segments;
  const parts: Part[] = [];
  for (let n = 0; n < segments; n++) {
    const x = -length * 0.5 + (n + 0.5) * step;
    for (const y of [0.46, 0.82]) {
      parts.push(
        board([step, 0.1, 0.09], tone(railColor, 0.025 * Math.sin(n * 2.2 + y)), [x, y, 0]),
      );
      // Small raised edge catches sunlight like painted split timber.
      parts.push(board([step, 0.026, 0.098], tone(railColor, -0.05), [x, y - 0.025, 0]));
    }
  }
  for (let n = 0; n <= segments; n++) {
    const x = -length * 0.5 + n * step;
    parts.push({ ...board([0.14, 0.94, 0.14], postColor, [x, 0.5, 0]), variation: 0.035 });
    parts.push(
      painted(
        new THREE.CylinderGeometry(0.062, 0.102, 0.11, 4),
        tone(postColor, 0.08),
        [x, 1.005, 0],
        [0, Math.PI * 0.25, 0],
      ),
    );
    for (const z of [-0.076, 0.076])
      for (const y of [0.46, 0.82])
        parts.push(
          painted(
            new THREE.CircleGeometry(0.022, 6),
            "#625a4c",
            [x, y, z],
            [0, z < 0 ? Math.PI : 0, 0],
          ),
        );
  }
  return combine(parts);
}

/** Existing animated farm motif and HTML label belong to the owning component.
 * This merged static body keeps the sign center, feet, card and top beam intact. */
export function createWelcomeSignGeometry(
  panelColor: string,
  postColor: string,
  trimColor: string,
) {
  const parts: Part[] = [];
  for (const x of [-0.84, 0.84]) {
    parts.push({ ...board([0.18, 1.64, 0.18], postColor, [x, 0.82, -0.02]), variation: 0.04 });
    parts.push(board([0.27, 0.14, 0.27], "#91877a", [x, 0.08, -0.02]));
    parts.push(board([0.235, 0.07, 0.23], tone(postColor, 0.1), [x, 0.22, -0.02]));
  }
  parts.push({ ...board([3.68, 1.54, 0.26], panelColor, [0, 1.62, 0]), variation: 0.025 });
  // Inset cream cartouche is still flat; never obscures the HTML sign label.
  parts.push(board([3.28, 1.14, 0.074], "#f7edd7", [0, 1.62, 0.12]));
  for (const x of [-1.69, 1.69])
    parts.push(board([0.095, 1.26, 0.035], trimColor, [x, 1.62, 0.135]));
  for (const y of [1.01, 2.23]) parts.push(board([3.37, 0.077, 0.035], trimColor, [0, y, 0.136]));
  // End-grain and iron nails, symmetric without covering the sign card.
  for (const x of [-1.73, 1.73])
    for (const y of [0.94, 2.3])
      parts.push(painted(new THREE.CircleGeometry(0.025, 8), "#6f6250", [x, y, 0.159]));
  for (const y of [1.24, 1.62, 2.0])
    parts.push(board([3.6, 0.028, 0.03], tone(panelColor, -0.07), [0, y, -0.138]));
  parts.push(board([3.84, 0.16, 0.22], postColor, [0, 2.42, 0.02]));
  parts.push(board([3.84, 0.06, 0.225], tone(postColor, 0.09), [0, 2.5, 0.02]));
  parts.push(board([2.44, 0.14, 0.94], "#cbb18a", [0, 0.18, -0.02]));
  parts.push(board([2.82, 0.08, 0.22], trimColor, [0, 0.22, 0.42]));
  for (const x of [-1.19, 1.19])
    parts.push(board([0.16, 0.11, 0.8], tone(postColor, 0.16), [x, 0.13, -0.02]));
  return combine(parts);
}
