import { ellipsoid, taper, type AnimalParts, type AnimalLod, type Vec } from "./animalPrimitives";

/** Original domestic animal geometry. All fur locks and horn sections merge into
 * the body node so the six-draw-call rig stays inexpensive at every LOD. */
export function highlandCow(lod: AnimalLod): AnimalParts {
  const rust = "#a85d36",
    dark = "#793b26",
    honey = "#c87740",
    muzzle = "#9c6a50";
  const body = [
    ellipsoid(lod, [0, 1.02, -0.02], [0.49, 0.53, 0.86], rust),
    ellipsoid(lod, [0, 1.13, 0.52], [0.46, 0.53, 0.39], rust),
    ellipsoid(lod, [0, 1.22, 0.8], [0.35, 0.36, 0.34], rust),
    ellipsoid(lod, [0, 1.03, 1.05], [0.3, 0.2, 0.21], muzzle),
  ];
  for (const s of [-1, 1]) {
    body.push(
      ellipsoid(lod, [s * 0.16, 1.07, 1.244], [0.046, 0.037, 0.021], "#3c2824"),
      ellipsoid(lod, [s * 0.28, 1.3, 0.98], [0.035, 0.032, 0.03], "#28201e"),
      ellipsoid(lod, [s * 0.39, 1.39, 0.68], [0.16, 0.07, 0.09], rust, [0, 0, s * 0.25]),
    );
    // Sweeping pale horns taper along a wide curve, with charcoal tips.
    const horn: Vec[] = [
      [s * 0.24, 1.48, 0.7],
      [s * 0.49, 1.48, 0.67],
      [s * 0.73, 1.53, 0.66],
      [s * 0.9, 1.69, 0.67],
      [s * 0.96, 1.84, 0.7],
    ];
    const radii = [0.082, 0.066, 0.046, 0.028, 0.005];
    for (let i = 0; i < horn.length - 1; i++)
      body.push(
        taper(lod, horn[i], horn[i + 1], radii[i], radii[i + 1], i === 3 ? "#54453c" : "#dfcda1"),
      );
    // The overlapping pointed locks give the body its characteristic shaggy skirt.
    for (let i = 0; i < 10; i++) {
      const z = -0.66 + i * 0.139;
      body.push(
        taper(
          lod,
          [s * 0.36, 1.23 + 0.06 * (i % 3), z],
          [s * 0.44, 0.52 + 0.035 * (i % 2), z + 0.06],
          0.14,
          0.008,
          i % 3 === 0 ? dark : i % 3 === 1 ? honey : rust,
        ),
      );
    }
    for (let i = 0; i < 4; i++) {
      const x = s * (0.055 + i * 0.079);
      body.push(
        taper(
          lod,
          [x, 1.52, 0.89],
          [x + s * 0.035, 1.12 + 0.045 * (i % 2), 1.035],
          0.067,
          0.008,
          i % 2 ? dark : honey,
        ),
      );
    }
  }
  return {
    body,
    nodes: [
      ...legs(lod, 0.3, 0.52, 0.89, 0.12, rust, "#3d3027"),
      {
        name: "tail",
        pivot: [0, 1.23, -0.78],
        stride: 0,
        parts: [
          taper(lod, [0, 1.23, -0.78], [0, 0.62, -1.02], 0.06, 0.027, dark),
          ellipsoid(lod, [0, 0.58, -1.05], [0.067, 0.15, 0.073], dark),
        ],
      },
    ],
  };
}
export function domesticPig(lod: AnimalLod): AnimalParts {
  const pink = "#e7a5a4",
    light = "#f4c3b9",
    inner = "#b96e76";
  const body = [
    ellipsoid(lod, [0, 0.49, -0.08], [0.35, 0.36, 0.63], pink),
    ellipsoid(lod, [0, 0.53, 0.44], [0.28, 0.29, 0.33], light),
    ellipsoid(lod, [0, 0.48, 0.73], [0.22, 0.145, 0.17], pink),
    ellipsoid(lod, [0, 0.49, 0.855], [0.17, 0.115, 0.05], "#ee9694"),
  ];
  for (const s of [-1, 1]) {
    body.push(
      ellipsoid(lod, [s * 0.066, 0.5, 0.901], [0.032, 0.039, 0.015], "#6e3d42"),
      ellipsoid(lod, [s * 0.218, 0.635, 0.6], [0.028, 0.03, 0.024], "#2e2529"),
      ellipsoid(lod, [s * 0.22, 0.78, 0.38], [0.09, 0.17, 0.065], pink, [-0.38, 0, -s * 0.55]),
      ellipsoid(lod, [s * 0.24, 0.79, 0.427], [0.048, 0.114, 0.026], inner, [-0.38, 0, -s * 0.55]),
    );
  }
  const base: Vec = [0, 0.63, -0.65];
  const curl: Vec[] = [base];
  for (let i = 0; i < 9; i++) {
    const a = (i * Math.PI) / 4;
    curl.push([0.075 * Math.sin(a), 0.73 - 0.075 * Math.cos(a), -0.77 - i * 0.012]);
  }
  return {
    body,
    nodes: [
      ...legs(lod, 0.205, 0.365, 0.38, 0.075, pink, "#875955"),
      {
        name: "tail",
        pivot: base,
        stride: 0,
        parts: curl
          .slice(1)
          .map((b, i) => taper(lod, curl[i], b, 0.025 - i * 0.0014, 0.024 - i * 0.0014, pink)),
      },
    ],
  };
}
function legs(
  lod: AnimalLod,
  x: number,
  z: number,
  y: number,
  foot: number,
  color: string,
  hoof: string,
): AnimalParts["nodes"] {
  const nodes: AnimalParts["nodes"] = [];
  for (const s of [-1, 1])
    for (const end of [-1, 1]) {
      const pivot: Vec = [s * x, y, end * z];
      const ankle: Vec = [s * x, foot, end * z];
      nodes.push({
        name: `${end === 1 ? "front" : "rear"}-${s === 1 ? "right" : "left"}`,
        pivot,
        stride: s * end,
        parts: [
          taper(lod, pivot, ankle, foot * 1.15, foot * 0.66, color),
          ellipsoid(
            lod,
            [ankle[0], foot * 0.5, ankle[2] + foot * 0.1],
            [foot * 0.78, foot * 0.5, foot],
            hoof,
          ),
        ],
      });
    }
  return nodes;
}

/** Round farm bunny, distinct from the slender brown wild hare. */
export function domesticRabbit(lod: AnimalLod): AnimalParts {
  const cream = "#e7d8c6",
    patch = "#99816b",
    pink = "#dcaeae";
  const body = [
    ellipsoid(lod, [0, 0.23, -0.035], [0.19, 0.215, 0.285], cream),
    ellipsoid(lod, [0, 0.32, 0.205], [0.145, 0.15, 0.15], patch),
    ellipsoid(lod, [0, 0.26, 0.31], [0.11, 0.085, 0.08], cream),
    ellipsoid(lod, [0, 0.293, 0.38], [0.032, 0.023, 0.018], "#a96f77"),
  ];
  for (const s of [-1, 1]) {
    body.push(
      ellipsoid(lod, [s * 0.145, 0.17, -0.17], [0.076, 0.145, 0.145], patch),
      ellipsoid(lod, [s * 0.114, 0.35, 0.284], [0.027, 0.029, 0.024], "#312925"),
      ellipsoid(lod, [s * 0.093, 0.55, 0.185], [0.061, 0.2, 0.05], cream, [-0.13, 0, -s * 0.23]),
      ellipsoid(lod, [s * 0.098, 0.56, 0.226], [0.037, 0.155, 0.023], pink, [-0.13, 0, -s * 0.23]),
    );
  }
  return {
    body,
    nodes: [
      ...legs(lod, 0.115, 0.17, 0.16, 0.044, cream, patch),
      {
        name: "tail",
        pivot: [0, 0.23, -0.27],
        stride: 0,
        parts: [ellipsoid(lod, [0, 0.24, -0.303], [0.095, 0.094, 0.092], "#f6ede1")],
      },
    ],
  };
}
