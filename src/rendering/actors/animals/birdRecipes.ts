import { ellipsoid, taper, type AnimalParts, type AnimalLod, type Vec } from "./animalPrimitives";
export type BirdId = "duck" | "goose" | "magpie";
export function bird(lod: AnimalLod, id: BirdId): AnimalParts {
  const goose = id === "goose",
    magpie = id === "magpie";
  const scale = goose ? 1.5 : magpie ? 0.54 : 1;
  const neck = goose ? 0.6 : magpie ? 0.1 : 0.17;
  const y = 0.27 * scale,
    w = 0.16 * scale,
    l = 0.27 * scale,
    h = 0.16 * scale;
  const headY = y + h + neck,
    headZ = l * 0.79;
  const color = goose ? "#e9e3ce" : magpie ? "#eae6df" : "#958879";
  const head = goose ? color : magpie ? "#28343b" : "#315e43";
  const bill = magpie ? "#292d31" : "#dc9a3e";
  const body = [
    ellipsoid(lod, [0, y, 0], [w, h, l], color),
    taper(lod, [0, y, l * 0.48], [0, headY, headZ], w * 0.68, w * 0.4, head),
    ellipsoid(lod, [0, headY, headZ], [w * 0.67, w * 0.72, w * 0.85], head),
    taper(
      lod,
      [0, headY - 0.018 * scale, headZ + w * 0.67],
      [0, headY - 0.03 * scale, headZ + w * 1.72],
      w * 0.35,
      w * 0.16,
      bill,
    ),
  ];
  const nodes: AnimalParts["nodes"] = [];
  for (const s of [-1, 1]) {
    body.push(
      ellipsoid(
        lod,
        [s * w * 0.49, headY + w * 0.16, headZ + w * 0.35],
        [0.018 * scale, 0.018 * scale, 0.016 * scale],
        "#1b201d",
      ),
    );
    const pivot: Vec = [s * w * 0.7, y + h * 0.27, 0];
    const wingColor = goose ? "#d0cbba" : magpie ? "#263d46" : "#5b635b";
    nodes.push({
      name: `wing-${s === 1 ? "right" : "left"}`,
      pivot,
      stride: 0,
      parts: [
        ellipsoid(
          lod,
          [s * w * 0.88, y + h * 0.22, -l * 0.07],
          [w * 0.35, h * 0.62, l * 0.88],
          wingColor,
        ),
        ellipsoid(
          lod,
          [s * w * 0.99, y, -l * 0.15],
          [w * 0.18, h * 0.19, l * 0.55],
          magpie ? "#eae6df" : "#87938a",
        ),
      ],
    });
    const ankle: Vec = [s * w * 0.57, 0.035 * scale, l * 0.08],
      hip: Vec = [ankle[0], y - h * 0.53, ankle[2]];
    nodes.push({
      name: `leg-${s === 1 ? "right" : "left"}`,
      pivot: hip,
      stride: s,
      parts: [
        taper(lod, hip, ankle, 0.018 * scale, 0.012 * scale, bill),
        ellipsoid(
          lod,
          [ankle[0], 0.025 * scale, ankle[2] + 0.025 * scale],
          [0.047 * scale, 0.025 * scale, 0.064 * scale],
          bill,
        ),
      ],
    });
  }
  body.push(
    taper(
      lod,
      [0, y + h * 0.3, -l * 0.64],
      [0, y + h * 0.64, -l * (magpie ? 2.45 : 1.55)],
      w * 0.53,
      0.005,
      magpie ? "#263d46" : color,
    ),
  );
  return { body, nodes };
}
