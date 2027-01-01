import type { AnimalHabitat } from "../../domain/world/animals";
import type { AssetManifestEntry, WorldPlacement } from "../../domain/world/types";
const source = "src/rendering/scenery/chickenYardGeometry.ts#createChickenYardGeometry";
export const chickenYardAsset: AssetManifestEntry = {
  assetId: "building.chicken-yard",
  version: "1.0.0",
  label: "Hönshus och hönsgård",
  category: "building",
  provenance: { kind: "original-procedural", source, license: "LicenseRef-ProjectOriginal" },
  origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
  localBounds: { min: [-3.88, -0.02, -2.88], max: [3.88, 2.1, 3.08] },
  colliderOwner: "world",
  colliders: [
    { kind: "box", center: [0, 0.95, -1.6], halfExtents: [1.42, 0.95, 0.97] },
    { kind: "box", center: [0, 0.62, -2.8], halfExtents: [3.8, 0.62, 0.08] },
    { kind: "box", center: [-3.8, 0.62, 0.1], halfExtents: [0.08, 0.62, 2.9] },
    { kind: "box", center: [3.8, 0.62, 0.1], halfExtents: [0.08, 0.62, 2.9] },
    { kind: "box", center: [-2.4, 0.62, 3], halfExtents: [1.4, 0.62, 0.08] },
    { kind: "box", center: [2.4, 0.62, 3], halfExtents: [1.4, 0.62, 0.08] },
  ],
  lods: (["high", "medium", "low"] as const).map((level, i) => ({
    level,
    source,
    sourceKind: "generator",
    maxDistance: [18, 45, 120][i],
    triangleBudget: 2500,
    maxDrawCalls: 1,
  })),
  materials: ["body"],
};
/** Added to the runtime view only: no changes to canonical site digest or graded footprint. */
export function chickenYardPlacement(habitats: readonly AnimalHabitat[]): WorldPlacement[] {
  const habitat = habitats.find((h) => h.id === "kva.south-fowl");
  if (!habitat) return [];
  return [
    {
      entityId: "kva.chicken-yard",
      assetId: chickenYardAsset.assetId,
      pose: {
        position: [
          habitat.bounds.minX + 4.65,
          habitat.groundY,
          (habitat.bounds.minZ + habitat.bounds.maxZ) / 2,
        ],
        yaw: 0,
        scale: [1, 1, 1],
      },
      displayLabel: "Hönshus och hönsgård",
    },
  ];
}

/** The chickens live inside the actual run; other original species remain in
 * the adjacent half of the same pre-graded habitat. Runtime ecology is ephemeral. */
export function chickenYardHabitats(habitat: AnimalHabitat): AnimalHabitat[] {
  if (habitat.id !== "kva.south-fowl") return [habitat];
  const placement = chickenYardPlacement([habitat])[0]!;
  const [x, , z] = placement.pose.position;
  return [
    {
      ...habitat,
      bounds: { minX: x - 3.85, maxX: x + 3.85, minZ: z - 2.85, maxZ: z + 3.05 },
      groups: [
        ...habitat.groups.filter((g) => g.species === "hen"),
        { species: "rooster", count: 1 },
      ],
    },
    {
      ...habitat,
      id: "kva.fowl-outer",
      bounds: { ...habitat.bounds, minX: x + 4.0 },
      groups: habitat.groups.filter((g) => g.species !== "hen"),
    },
  ];
}
