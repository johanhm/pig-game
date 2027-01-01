import type { AnimalHabitat, AnimalSpecies } from "../../domain/world/animals";
import type { AssetManifestEntry, WorldPlacement, CoordinateTuple } from "../../domain/world/types";
import { chickenYardHabitats } from "./chickenYard";

type HomeKind =
  | "cattle"
  | "stable"
  | "sheep"
  | "pig"
  | "rabbit"
  | "kennel"
  | "cat"
  | "waterfowl"
  | "hen"
  | "paddock";
interface HomeSpec {
  kind: HomeKind;
  label: string;
  width: number;
  depth: number;
  height: number;
  species: readonly AnimalSpecies[];
}
const specs: readonly HomeSpec[] = [
  {
    kind: "cattle",
    label: "Ligghall för kor",
    width: 4.4,
    depth: 2.6,
    height: 2.65,
    species: ["cow", "highland-cow"],
  },
  { kind: "stable", label: "Häststall", width: 3.8, depth: 2.6, height: 2.8, species: ["horse"] },
  {
    kind: "sheep",
    label: "Får- och getskjul",
    width: 3.1,
    depth: 2.2,
    height: 2.1,
    species: ["sheep", "goat"],
  },
  {
    kind: "pig",
    label: "Grisarnas hus och hage",
    width: 3.2,
    depth: 2.25,
    height: 1.75,
    species: ["pig"],
  },
  {
    kind: "rabbit",
    label: "Kaninbur med rastgård",
    width: 2.15,
    depth: 1.25,
    height: 1.5,
    species: ["rabbit"],
  },
  { kind: "kennel", label: "Hundkoja", width: 1.4, depth: 1.45, height: 1.3, species: ["dog"] },
  { kind: "cat", label: "Kattens krypin", width: 1.1, depth: 1.0, height: 1.1, species: ["cat"] },
  {
    kind: "waterfowl",
    label: "Ank- och gåshus",
    width: 2.0,
    depth: 1.5,
    height: 1.35,
    species: ["duck", "goose"],
  },
  {
    kind: "hen",
    label: "Litet hönshus",
    width: 2.3,
    depth: 1.5,
    height: 1.65,
    species: ["hen", "rooster"],
  },
  {
    kind: "paddock",
    label: "Djurhage med öppen grind",
    width: 12.0,
    depth: 12.0,
    height: 1.22,
    species: [],
  },
];
const src = "src/rendering/scenery/animalHomeGeometry.ts#createAnimalHomeGeometry";
function wall(
  center: CoordinateTuple,
  halfExtents: CoordinateTuple,
): NonNullable<AssetManifestEntry["colliders"]>[number] {
  return { kind: "box", center, halfExtents };
}
export const animalHomeAssets: readonly AssetManifestEntry[] = specs.map(
  ({ kind, label, width, depth, height }) => {
    const paddock = kind === "paddock";
    const halfWidth = width / 2,
      halfDepth = depth / 2;
    const wallHeight = height - 0.35;
    // Three low perimeter sections and two short front sections create an open gate.
    // Shelters collide with actual wooden back/side walls, not the empty entrance.
    const colliders = paddock
      ? [
          wall([0, 0.6, -6], [6, 0.6, 0.07]),
          wall([-6, 0.6, 0], [0.07, 0.6, 6]),
          wall([6, 0.6, 0], [0.07, 0.6, 6]),
          wall([-4, 0.6, 6], [2, 0.6, 0.07]),
          wall([4, 0.6, 6], [2, 0.6, 0.07]),
        ]
      : [
          wall([0, wallHeight / 2, -halfDepth + 0.055], [halfWidth, wallHeight / 2, 0.055]),
          wall([-halfWidth + 0.055, wallHeight / 2, 0], [0.055, wallHeight / 2, halfDepth]),
          wall([halfWidth - 0.055, wallHeight / 2, 0], [0.055, wallHeight / 2, halfDepth]),
        ];
    // Small-scale hutches and open-front shelters remain walkable inside. Compact
    // rails/feeding details are decorative; substantial walls and paddock rails
    // retain matching terrain collision volumes.
    return {
      assetId: `building.animal-home-${kind}` as const,
      version: "1.0.0",
      label,
      category: "building",
      provenance: {
        kind: "original-procedural",
        source: src,
        license: "LicenseRef-ProjectOriginal",
      },
      origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
      localBounds: paddock
        ? { min: [-6.1, 0, -6.1], max: [6.1, 1.3, 6.1] }
        : {
            min: [-halfWidth - 0.22, 0, -halfDepth - 0.24],
            max: [halfWidth + 0.22, height + 0.16, halfDepth + (kind === "rabbit" ? 1.5 : 0.7)],
          },
      colliderOwner: "world",
      colliders,
      lods: (["high", "medium", "low"] as const).map((level, i) => ({
        level,
        source: src,
        sourceKind: "generator",
        maxDistance: [18, 45, 120][i],
        triangleBudget: 1200,
        maxDrawCalls: 1,
      })),
      materials: ["body"],
    };
  },
);
/** Runtime only: never included in the terrain site fingerprint. Homes are
 * attached to already graded domestic habitats, preserving legacy world identity. */
export function animalHomesPlacement(habitats: readonly AnimalHabitat[]): WorldPlacement[] {
  const result: WorldPlacement[] = [];
  for (const habitat of habitats.flatMap(chickenYardHabitats)) {
    if (habitat.kind !== "pasture" && habitat.kind !== "farmyard") continue;
    // Keep the existing fenced chicken run exactly as authored; the outer
    // mixed flock receives its own domestic shelters.
    if (habitat.id === "kva.south-fowl") continue;
    const b = habitat.bounds,
      w = b.maxX - b.minX,
      d = b.maxZ - b.minZ;
    const centerX = (b.minX + b.maxX) / 2,
      centerZ = (b.minZ + b.maxZ) / 2;
    const kinds = specs.filter((spec) =>
      spec.species.some((species) => habitat.groups.some((g) => g.species === species)),
    );
    const home = (
      kind: HomeKind,
      x: number,
      z: number,
      scale: CoordinateTuple = [1, 1, 1],
      yaw = 0,
    ): WorldPlacement => ({
      entityId: habitat.id + ".home-" + kind,
      assetId: `building.animal-home-${kind}` as const,
      pose: { position: [x, habitat.groundY, z], yaw, scale },
      displayLabel: specs.find((spec) => spec.kind === kind)!.label,
    });
    // The greater paddock still includes the existing ecological patch; open
    // front gate and side-margin keep the player and animals from being trapped.
    result.push(home("paddock", centerX, centerZ, [(w - 0.6) / 12.2, 1, (d - 0.6) / 12.2]));
    // Place shelters along the far edges in a deterministic two-row layout.
    // Wide pens contain 3 shelters per row, while narrow outer chicken-yard
    // strip fits two per row. The open centre remains free for roaming.
    const columns = w < 12 ? 2 : 3;
    const slotWidth = (w - 2) / columns;
    for (const [i, spec] of kinds.entries()) {
      const row = Math.floor(i / columns),
        column = i % columns;
      const x = b.minX + 1 + slotWidth * (column + 0.5);
      const edge = spec.kind === "rabbit" ? 2.6 : spec.width > 3.5 ? 2.45 : 2.1;
      const z = row === 0 ? b.minZ + edge : b.maxZ - edge;
      const scale = Math.min(1, (slotWidth - 0.3) / (spec.width + 0.5));
      result.push(home(spec.kind, x, z, [scale, 1, scale], row === 0 ? 0 : Math.PI));
    }
  }
  return result;
}

/** The legacy flat-map procedural farm access road skirts the south grazing
 * patch on its east edge. Keep its paddock and shelters clear of that existing
 * road without altering the animal habitat or any saved topology. */
export function legacyAnimalHomesPlacement(habitats: readonly AnimalHabitat[]): WorldPlacement[] {
  return animalHomesPlacement(
    habitats.map((habitat) =>
      habitat.id === "gra.south-grazing"
        ? { ...habitat, bounds: { ...habitat.bounds, maxX: habitat.bounds.maxX - 1.8 } }
        : habitat,
    ),
  );
}
