import * as T from "three";
import {
  batchModel,
  box,
  curve,
  joint,
  material,
  part,
  sphere,
  type Vec3,
} from "../models/geometry";

export type MinerLod = "high" | "medium" | "low";
export const MINER_ROLLERS = ["left-front", "left-rear", "right-front", "right-rear"] as const;

/** Original storybook mining toy; geometry is purely decorative nominal game units.
 * The whimsical spinning crystal-candy nose is not an engineering model. */
export function createMinerModel(lod: MinerLod = "high") {
  const root = new T.Group();
  root.name = "CavernCrawler";
  const body = joint(root, "body");
  const ochre = material("sunflower", "#e4ad43", 0.62, 0.12);
  const teal = material("teal", "#245f64", 0.53, 0.2);
  const slate = material("slate", "#333b42", 0.78, 0.1);
  const rubber = material("rubber", "#252d33", 0.95);
  const silver = material("silver", "#b3c4c6", 0.45, 0.35);
  const glass = material("glass", "#6aabb0", 0.3, 0.15);
  const glow = material("glow", "#d8fbda", 0.3);
  const berry = material("berry", "#c96b58", 0.48, 0.04);
  const crystal = material("crystal", "#b8e3d8", 0.38, 0.06);
  glow.emissive.set("#9bffd7");
  glow.emissiveIntensity = 0.6;
  const smooth = lod === "high" ? 28 : lod === "medium" ? 18 : 12;
  const rounding = lod === "low" ? 0.035 : 0.09;
  const block = (x: number, y: number, z: number) => box(x, y, z, rounding);
  const roundedBall = sphere(smooth, lod === "high" ? 18 : 10);
  part(body, "lower hull", block(3.2, 0.72, 4.35), slate, [0, 0.86, -0.16]);
  part(body, "bulging shell", block(3.0, 1.1, 3.8), ochre, [0, 1.4, -0.23]);
  part(body, "backpack", block(2.82, 0.9, 1.24), teal, [0, 2.1, -1.31]);
  part(body, "backpack cover", block(2.58, 0.22, 1.0), ochre, [0, 2.64, -1.31]);
  part(body, "rear bumper", block(3.48, 0.35, 0.4), slate, [0, 0.84, -2.36]);
  part(body, "front bumper", block(3.45, 0.29, 0.4), teal, [0, 0.91, 1.95]);
  part(body, "cabin", block(2.45, 1.67, 1.48), teal, [0, 2.56, 0.14]);
  part(body, "big windscreen frame", block(2.26, 1.14, 0.16), ochre, [0, 2.64, 0.92]);
  part(body, "big windscreen", block(2.05, 0.94, 0.13), glass, [0, 2.65, 1.02]);
  part(body, "centre post", block(0.1, 0.98, 0.17), slate, [0, 2.65, 1.1]);
  for (const s of [-1, 1]) {
    part(body, "side window", block(0.18, 0.86, 1.12), glass, [s * 1.25, 2.68, 0.17]);
    part(body, "door handle", block(0.12, 0.1, 0.34), silver, [s * 1.29, 2.1, 0.22]);
    part(body, "fender", block(0.86, 0.27, 3.8), ochre, [s * 1.8, 1.51, -0.14]);
    part(body, "light housing", block(0.66, 0.62, 0.34), slate, [s * 1.29, 1.47, 1.78]);
    part(body, "headlight", roundedBall, glow, [s * 1.29, 1.47, 1.98], [0.29, 0.29, 0.13]);
    part(body, "rear dot", roundedBall, berry, [s * 1.23, 1.28, -2.15], [0.19, 0.18, 0.09]);
    part(body, "step", block(0.44, 0.16, 0.66), slate, [s * 1.65, 1.67, 0.24]);
    if (lod !== "low") {
      for (let i = 0; i < 4; i++)
        part(body, "decorative vent", block(0.04, 0.12, 0.52), slate, [
          s * 1.42,
          2.0 + i * 0.14,
          -1.31,
        ]);
      part(
        body,
        "window shine",
        block(0.035, 0.12, 0.57),
        silver,
        [s * 1.35, 2.88, 0.17],
        [1, 1, 1],
        [0, 0, 0.08],
      );
    }
  }
  part(body, "roof canopy", block(2.8, 0.24, 1.75), ochre, [0, 3.46, 0.1]);
  part(body, "scanner dome", roundedBall, glass, [-0.62, 3.69, -0.27], [0.56, 0.34, 0.56]);
  part(body, "scanner eye", roundedBall, glow, [-0.62, 3.82, -0.27], [0.24, 0.17, 0.24]);
  part(body, "flag", block(0.1, 0.7, 0.1), slate, [0.95, 3.69, -0.47]);
  part(body, "little pennant", block(0.47, 0.27, 0.12), berry, [1.15, 3.93, -0.47]);
  const rollerGeo = new T.CylinderGeometry(0.5, 0.5, 0.23, smooth);
  const hubGeo = new T.CylinderGeometry(0.28, 0.28, 0.26, smooth);
  for (const [side, s] of [
    ["left", -1],
    ["right", 1],
  ] as const) {
    const track = joint(root, `track-${side}`);
    part(track, "round crawler", block(0.91, 1.07, 4.4), rubber, [s * 1.77, 0.555, -0.2]);
    part(track, "inner stripe", block(0.12, 0.72, 3.8), slate, [s * 2.235, 0.57, -0.2]);
    if (lod !== "low") {
      const treadCount = lod === "high" ? 10 : 5;
      for (let j = 0; j < treadCount; j++) {
        const z = -2.03 + ((j + 0.5) * 3.66) / treadCount;
        part(track, "toy tread", block(0.11, 0.12, 0.21), silver, [s * 2.28, 0.17, z]);
      }
    }
    for (const [end, z] of [
      ["front", 1.3],
      ["rear", -1.65],
    ] as const) {
      const wheel = joint(track, `${side}-${end}`, [s * 2.25, 0.6, z]);
      part(wheel, "rolling disk", rollerGeo, teal, [0, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
      part(wheel, "hub", hubGeo, ochre, [s * 0.03, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
      part(wheel, "visible paint mark", block(0.13, 0.25, 0.13), silver, [s * 0.18, 0.19, 0]);
    }
  }
  // Oversized spinning fantasy crystal candy: colorful broad lobes, no sharp engineering details.
  part(body, "nose collar", roundedBall, teal, [0, 1.55, 2.28], [1.28, 1.25, 0.62]);
  const drill = joint(body, "drill", [0, 1.55, 2.58]);
  const coneArt = new T.LatheGeometry(
    [
      [0, 0],
      [0.85, 0.03],
      [0.96, 0.14],
      [0.83, 0.47],
      [0.66, 0.97],
      [0.48, 1.46],
      [0.29, 1.85],
      [0.12, 2.1],
      [0, 2.2],
    ].map(([r, z]) => new T.Vector2(r, z)),
    smooth,
  );
  part(drill, "rounded candy cone", coneArt, silver, [0, 0, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
  const ribbon: Vec3[] = [];
  const count = lod === "high" ? 48 : lod === "medium" ? 30 : 18;
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const angle = t * Math.PI * 5.8;
    const z = 0.14 + t * 1.78;
    const r = 0.97 * (1 - t) + 0.25 * t;
    ribbon.push([Math.cos(angle) * r, Math.sin(angle) * r, z]);
  }
  part(drill, "decorative candy ribbon", curve(ribbon, lod === "low" ? 0.14 : 0.17, count), berry);
  part(drill, "mint candy tip", roundedBall, crystal, [0, 0, 2.02], [0.2, 0.2, 0.18]);
  // Screen lights and scanner are game visuals only, no sensing or drilling mechanics.
  return batchModel(root);
}
