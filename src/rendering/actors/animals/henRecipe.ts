import { ellipsoid, taper, type AnimalParts, type AnimalLod, type Vec } from "./animalPrimitives";

/** Original barnyard hen: upright tail fan, layered wings, red comb and wattles,
 * a pointed amber beak, and independent head and leg nodes. */
export function hen(lod: AnimalLod, rooster = false): AnimalParts {
  const cream = rooster ? "#a84f20" : "#e9c7a0",
    russet = rooster ? "#e6a438" : "#ae5d36",
    dark = rooster ? "#254d54" : "#82432f";
  const amber = "#de9d38",
    red = "#b52f38";
  const body = [
    ellipsoid(lod, [0, 0.32, 0], [0.19, 0.21, 0.29], cream),
    ellipsoid(lod, [0, 0.36, 0.18], [0.15, 0.18, 0.15], rooster ? "#f1bd42" : "#f4dbb7"),
    ...[-1, 0, 1].map((s) =>
      ellipsoid(
        lod,
        [s * 0.075, rooster ? 0.57 : 0.46, rooster ? -0.32 : -0.25],
        [0.058, rooster ? 0.31 : 0.19, 0.066],
        dark,
        [rooster ? -0.88 : -0.75, 0, -s * 0.25],
      ),
    ),
    ...(rooster
      ? [-1, 1].map((s) =>
          ellipsoid(lod, [s * 0.095, 0.56, -0.49], [0.042, 0.27, 0.05], "#18383d", [
            -1.03,
            0,
            s * 0.22,
          ]),
        )
      : []),
  ];
  const headPivot: Vec = [0, 0.36, 0.16];
  const nodes: AnimalParts["nodes"] = [
    {
      name: "head",
      pivot: headPivot,
      stride: 0,
      parts: [
        taper(lod, headPivot, [0, 0.59, 0.22], 0.11, 0.09, russet),
        ellipsoid(lod, [0, 0.61, 0.23], [0.105, 0.12, 0.105], russet),
        ...[0.18, 0.23, 0.28].map((z, i) =>
          ellipsoid(
            lod,
            [0, 0.73 + (i === 1 ? 0.03 : 0), z],
            [rooster ? 0.032 : 0.024, rooster ? 0.09 : 0.05, 0.03],
            red,
          ),
        ),
        taper(lod, [0, 0.59, 0.31], [0, 0.58, 0.405], 0.05, 0.005, amber),
        ...[-1, 1].flatMap((s) => [
          ellipsoid(lod, [s * 0.038, 0.54, 0.29], [0.024, rooster ? 0.08 : 0.055, 0.028], red),
          ellipsoid(lod, [s * 0.089, 0.64, 0.27], [0.019, 0.019, 0.019], "#29201c"),
        ]),
      ],
    },
  ];
  for (const s of [-1, 1]) {
    const hip: Vec = [s * 0.085, 0.19, 0.02];
    const ankle: Vec = [s * 0.085, 0.035, 0.035];
    nodes.push({
      name: `wing-${s === 1 ? "right" : "left"}`,
      pivot: [s * 0.14, 0.35, 0],
      stride: 0,
      parts: [
        ellipsoid(lod, [s * 0.17, 0.33, -0.045], [0.06, 0.135, 0.19], russet, [-0.25, 0, 0]),
        ellipsoid(lod, [s * 0.21, 0.3, -0.08], [0.022, 0.07, 0.135], dark, [-0.25, 0, 0]),
      ],
    });
    nodes.push({
      name: `leg-${s === 1 ? "right" : "left"}`,
      pivot: hip,
      stride: s,
      parts: [
        taper(lod, hip, ankle, 0.018, 0.014, amber),
        ...[-1, 0, 1].map((toe) =>
          ellipsoid(
            lod,
            [ankle[0] + toe * 0.026, 0.014, ankle[2] + 0.037],
            [0.013, 0.014, 0.055],
            amber,
            [0, toe * 0.36, 0],
          ),
        ),
      ],
    });
  }
  return { body, nodes };
}
