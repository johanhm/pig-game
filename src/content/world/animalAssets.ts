import type { AssetManifest, CoordinateTuple } from "../../domain/world/types";
type AnimalSpec = readonly [
  id: string,
  label: string,
  range: readonly [min: CoordinateTuple, max: CoordinateTuple],
  triangles: readonly [number, number, number],
  bird?: boolean | "hen",
];
// Generous geometry bounds include simple idle/walk limb excursions; rest geometry is tested against them.
const specs: readonly AnimalSpec[] = [
  [
    "cow",
    "Ko",
    [
      [-0.7, -0.05, -1.65],
      [0.7, 1.9, 1.45],
    ],
    [4296, 2128, 1020],
  ],
  [
    "horse",
    "Häst",
    [
      [-0.55, -0.05, -1.9],
      [0.55, 2.2, 1.45],
    ],
    [4152, 2032, 956],
  ],
  [
    "sheep",
    "Får",
    [
      [-0.5, -0.05, -0.8],
      [0.5, 1.15, 0.85],
    ],
    [4656, 2272, 1064],
  ],
  [
    "goat",
    "Get",
    [
      [-0.45, -0.05, -0.8],
      [0.45, 1.25, 0.85],
    ],
    [3156, 1592, 784],
  ],
  [
    "dog",
    "Hund",
    [
      [-0.35, -0.05, -0.85],
      [0.35, 0.95, 0.85],
    ],
    [3144, 1552, 740],
  ],
  [
    "cat",
    "Katt",
    [
      [-0.28, -0.05, -0.7],
      [0.28, 0.65, 0.55],
    ],
    [3144, 1552, 740],
  ],
  [
    "duck",
    "And",
    [
      [-0.28, -0.05, -0.52],
      [0.28, 0.8, 0.58],
    ],
    [1860, 920, 440],
    true,
  ],
  [
    "goose",
    "Gås",
    [
      [-0.4, -0.05, -0.8],
      [0.4, 1.5, 0.9],
    ],
    [1860, 920, 440],
    true,
  ],
  [
    "hare",
    "Hare",
    [
      [-0.28, -0.05, -0.45],
      [0.28, 0.72, 0.48],
    ],
    [3144, 1552, 740],
  ],
  [
    "deer",
    "Rådjur",
    [
      [-0.48, -0.05, -0.9],
      [0.48, 1.6, 1.0],
    ],
    [3192, 1616, 800],
  ],
  [
    "fox",
    "Räv",
    [
      [-0.32, -0.05, -1.1],
      [0.32, 0.93, 0.8],
    ],
    [3480, 1712, 812],
  ],
  [
    "moose",
    "Älg",
    [
      [-0.9, -0.05, -1.4],
      [0.95, 3.18, 1.75],
    ],
    [3744, 1920, 968],
  ],
  [
    "squirrel",
    "Ekorre",
    [
      [-0.2, -0.05, -0.6],
      [0.2, 0.65, 0.38],
    ],
    [3312, 1632, 776],
  ],
  [
    "magpie",
    "Skata",
    [
      [-0.17, -0.05, -0.45],
      [0.17, 0.46, 0.34],
    ],
    [1860, 920, 440],
    true,
  ],
  [
    "wild-boar",
    "Vildsvin",
    [
      [-0.45, -0.05, -0.9],
      [0.45, 1.2, 1.15],
    ],
    [4056, 2000, 952],
  ],
  [
    "hen",
    "Höna",
    [
      [-0.27, -0.05, -0.49],
      [0.27, 0.91, 0.66],
    ],
    [4008, 1936, 892],
    "hen",
  ],
  [
    "rooster",
    "Tupp",
    [
      [-0.3, -0.05, -0.81],
      [0.3, 1.02, 0.78],
    ],
    [4344, 2096, 964],
    "hen",
  ],
  [
    "highland-cow",
    "Highlandko",
    [
      [-1.0, -0.05, -1.2],
      [1.0, 1.95, 1.3],
    ],
    [3996, 2184, 1196],
  ],
  [
    "pig",
    "Tamgris",
    [
      [-0.45, -0.05, -0.92],
      [0.45, 1.05, 0.94],
    ],
    [3156, 1592, 784],
  ],
  [
    "rabbit",
    "Kanin",
    [
      [-0.25, -0.05, -0.4],
      [0.25, 0.81, 0.41],
    ],
    [3000, 1456, 676],
  ],
];
const source = "src/rendering/actors/animals/animalGeometry.ts";
export const animalAssets: AssetManifest = {
  schemaVersion: 1,
  library: "Nordic animal visual library",
  assetUnits: "nominal-m",
  entries: specs.map(([id, label, [min, max], triangles, bird]) => ({
    assetId: `actor.${id}`,
    version: "1.0.0",
    label,
    category: "animal",
    repeatable: true,
    placementNotes:
      "Visual actor; movement, collision and population belong to simulation and world authoring. No interaction or AI supplied by the mesh.",
    provenance: {
      kind: "original-procedural",
      source,
      license: "Original project asset",
      authorship: "Pig Game procedural art",
    },
    origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
    localBounds: { min, max },
    colliderOwner: "simulation",
    colliders: [],
    materials: ["body"],
    lods: (["high", "medium", "low"] as const).map((level, i) => ({
      level,
      sourceKind: "generator",
      source,
      maxDistance: [18, 42, 90][i],
      triangleBudget: triangles[i],
      maxDrawCalls: bird === true ? 5 : 6,
    })),
    rig: {
      nodes:
        bird === "hen"
          ? ["body", "head", "wing-left", "leg-left", "wing-right", "leg-right"]
          : bird
            ? ["body", "wing-left", "leg-left", "wing-right", "leg-right"]
            : ["body", "rear-left", "front-left", "rear-right", "front-right", "tail"],
    },
  })),
};
