import * as T from "three";
import { batchModel, joint, material, part, sphere, box } from "../models/geometry";

/** Original toy-spacecraft art: rounded candy colors, stardust, and decorative petals.
 * No real propulsion, engineering, or external game assets. */
export function createRocketModel() {
  const root = new T.Group();
  root.name = "StarberryRocket";
  const shell = joint(root, "shell");
  const ivory = material("ivory", "#f9f1dc", 0.43, 0.08);
  const berry = material("berry", "#c83c58", 0.4, 0.15);
  const teal = material("teal", "#387d85", 0.48, 0.13);
  const gold = material("gold", "#efb844", 0.4, 0.16);
  const window = material("window", "#1f526c", 0.2, 0.3);
  window.emissive.set("#448eab");
  window.emissiveIntensity = 0.24;
  const light = material("window-glint", "#a6eafa", 0.24, 0.15);
  light.emissive.set("#a6eafa");
  light.emissiveIntensity = 0.5;
  part(shell, "body", sphere(32, 24), ivory, [0, 3.0, 0], [1.18, 2.52, 1.18]);
  part(shell, "cap", sphere(28, 20), berry, [0, 4.76, 0], [0.75, 0.91, 0.75]);
  part(shell, "tip", sphere(), gold, [0, 5.63, 0], [0.18, 0.18, 0.18]);
  part(
    shell,
    "berry-ring",
    new T.TorusGeometry(1.05, 0.14, 10, 40),
    berry,
    [0, 1.79, 0],
    [1, 1, 1],
    [Math.PI / 2, 0, 0],
  );
  // Oversized round cartoon cockpit faces +Z; expressive little side windows.
  part(shell, "cockpit rim", sphere(28, 20), gold, [0, 3.54, 0.99], [0.7, 0.69, 0.32]);
  part(shell, "cockpit glass", sphere(28, 20), window, [0, 3.54, 1.15], [0.59, 0.58, 0.29]);
  part(
    shell,
    "cockpit shine",
    sphere(),
    light,
    [-0.19, 3.77, 1.39],
    [0.15, 0.095, 0.028],
    [0, 0, -0.35],
  );
  for (const s of [-1, 1]) {
    const angle = (s * Math.PI) / 2;
    part(shell, "side rim", sphere(), gold, [s * 1.1, 3.17, 0], [0.19, 0.28, 0.28], [0, angle, 0]);
    part(shell, "side glass", sphere(), window, [s * 1.19, 3.17, 0], [0.13, 0.22, 0.22]);
    part(shell, "cheek", sphere(), berry, [s * 0.81, 2.66, 0.82], [0.14, 0.085, 0.065]);
    // Broad playful petals and rounded feet, not manufactured hardware.
    part(
      shell,
      "petal",
      sphere(20, 16),
      berry,
      [s * 1.09, 1.24, 0],
      [0.58, 1.08, 0.32],
      [0, 0, s * 0.47],
    );
    part(shell, "foot", box(0.94, 0.27, 0.68, 0.13), teal, [s * 1.38, 0.14, 0]);
  }
  part(
    shell,
    "rear petal",
    sphere(20, 16),
    berry,
    [0, 1.24, -1.03],
    [0.32, 1.08, 0.58],
    [0.45, 0, 0],
  );
  part(shell, "rear foot", box(0.68, 0.27, 0.88, 0.13), teal, [0, 0.14, -1.39]);
  part(shell, "bottom charm", sphere(), gold, [0, 0.57, 0], [0.67, 0.31, 0.67]);
  const sparkle = joint(root, "stardust", [0, 0.43, 0]);
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5;
    const star = joint(sparkle, `star-${i}`, [Math.cos(a) * 0.5, -i * 0.25, Math.sin(a) * 0.5]);
    const starMaterial = i % 2 === 0 ? gold : light;
    part(star, "cross", box(0.19, 0.62, 0.11, 0.045), starMaterial);
    part(star, "cross", box(0.57, 0.18, 0.11, 0.045), starMaterial, [0, 0, 0]);
  }
  sparkle.visible = false;
  return batchModel(root);
}
