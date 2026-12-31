import type { AssetManifestEntry } from "../../domain/world/types";
const source = "src/rendering/actors/farmVehicles/tractorModel.ts";
const wheelMaterials = (names: readonly string[]) =>
  names.flatMap((name) => [`${name}.tire`, `${name}.rim`, `${name}.hub`]);
const provenance = {
  kind: "original-procedural",
  source,
  license: "LicenseRef-ProjectOriginal",
  authorship: "Pig Game original procedural artwork",
} as const;
const origin = { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" } as const;
function lods(
  triangleBudget: readonly [number, number, number],
  maxDrawCalls: readonly [number, number, number],
): AssetManifestEntry["lods"] {
  return (["high", "medium", "low"] as const).map((level, i) => ({
    level,
    source,
    sourceKind: "generator",
    maxDistance: [24, 55, 100][i],
    triangleBudget: triangleBudget[i],
    maxDrawCalls: maxDrawCalls[i],
  }));
}
export const farmVehicleAssets: readonly AssetManifestEntry[] = [
  {
    assetId: "vehicle.sunfield-tractor",
    version: "1.0.0",
    label: "Gårdstraktorn",
    category: "farm-vehicle",
    repeatable: false,
    provenance,
    origin,
    localBounds: { min: [-1.401, -0.001, -2.096], max: [1.401, 3.011, 2.201] },
    colliderOwner: "simulation",
    colliders: [],
    lods: lods([21000, 14500, 4900], [20, 20, 20]),
    materials: [
      "tractor-paint",
      "cream",
      "graphite",
      "blue-glass",
      "silver",
      "seat",
      "light",
      "amber",
      ...wheelMaterials(["front-left", "front-right", "rear-left", "rear-right"]),
    ],
    rig: {
      nodes: [
        "tractor-body",
        "front-left",
        "front-right",
        "front-left-spin",
        "front-right-spin",
        "rear-left-spin",
        "rear-right-spin",
        "tractor-hitch",
        "driver-seat",
      ],
      sockets: { "tractor-hitch": [0, 0.58, -2.04], "driver-seat": [0, 1.42, -0.98] },
    },
  },
  {
    assetId: "vehicle.farm-trailer",
    version: "1.0.0",
    label: "Gårdssläpet",
    category: "farm-vehicle",
    repeatable: false,
    provenance,
    origin,
    localBounds: { min: [-1.476, -0.001, -1.726], max: [1.476, 1.626, 2.531] },
    colliderOwner: "simulation",
    colliders: [],
    lods: lods([12200, 9100, 3050], [11, 11, 11]),
    materials: [
      "trailer-red",
      "wood",
      "trailer-frame",
      "trailer-hardware",
      "trailer-lamp",
      ...wheelMaterials(["trailer-left", "trailer-right"]),
    ],
    rig: {
      nodes: [
        "trailer-bed",
        "trailer-hitch",
        "cargo-A",
        "cargo-B",
        "trailer-left-spin",
        "trailer-right-spin",
      ],
      sockets: {
        "trailer-hitch": [0, 0.58, 2.45],
        "cargo-A": [0, 0.965, -0.77],
        "cargo-B": [0, 0.965, 0.48],
      },
    },
  },
  {
    assetId: "prop.golden-hay-roll",
    version: "1.0.0",
    label: "Gyllene höbal",
    category: "farm-prop",
    repeatable: true,
    provenance,
    origin,
    localBounds: { min: [-0.473, -0.001, -0.623], max: [0.473, 1.245, 0.623] },
    colliderOwner: "none",
    colliders: [],
    lods: lods([2850, 1850, 350], [3, 3, 2]),
    materials: ["hay", "hay-thread", "hay-binding"],
  },
];
