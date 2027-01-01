import type { AnimalHabitat, AnimalHabitatKind, AnimalSpecies } from "../../domain/world/animals";

function pasture(
  id: string,
  kind: AnimalHabitatKind,
  extents: readonly [minX: number, maxX: number, minZ: number, maxZ: number],
  groups: readonly (readonly [AnimalSpecies, number])[],
): AnimalHabitat {
  const [minX, maxX, minZ, maxZ] = extents;
  return {
    id,
    kind,
    bounds: { minX, maxX, minZ, maxZ },
    groundY: 0,
    groups: groups.map(([species, count]) => ({ species, count })),
  };
}

/** Hand-placed starter grazing/woodland patches in the common world coordinate
 * system. The original farm fences and crime scenes are reserved intact. These
 * are flat-land ecological areas, not new physical fences or water geometry.
 * The application validates against the actual loaded road/prop layout. */
// These exact groups were included in the released V4 terrain digest. Retain
// them only as that identity's authored baseline; runtime animal populations
// may expand without changing the saved terrain or resource-claim namespace.
export const v4TerrainAnimalHabitats: readonly AnimalHabitat[] = [
  pasture(
    "sol.east-pasture",
    "pasture",
    [30.5, 47.5, -100, -82.5],
    [
      ["cow", 3],
      ["horse", 2],
    ],
  ),
  pasture(
    "sol.west-pasture",
    "pasture",
    [-47.5, -30.5, -100, -82.5],
    [
      ["sheep", 4],
      ["dog", 1],
    ],
  ),
  pasture(
    "kva.north-grazing",
    "pasture",
    [-100, -82.5, -47.5, -30.5],
    [
      ["goat", 3],
      ["goose", 2],
    ],
  ),
  pasture(
    "kva.south-fowl",
    "farmyard",
    [-74, -56, 30.5, 47.5],
    [
      ["duck", 3],
      ["cat", 1],
    ],
  ),
  pasture(
    "gra.east-grazing",
    "pasture",
    [108, 126, -22, -4],
    [
      ["cow", 2],
      ["horse", 1],
      ["dog", 1],
    ],
  ),
  pasture(
    "gra.south-grazing",
    "pasture",
    [56, 74, 30.5, 47.5],
    [
      ["sheep", 3],
      ["goat", 2],
      ["cat", 1],
    ],
  ),
  pasture(
    "hub.north-meadow",
    "meadow",
    // The northwest clearing now hosts the toy playground; keep the same
    // ephemeral hare population on the opposite meadow, out of its bounds.
    [4, 22, -22, -4],
    [
      ["hare", 2],
      ["magpie", 2],
    ],
  ),
  pasture(
    "hub.west-woodland-edge",
    "woodland",
    [-47.5, -30.5, 4, 22],
    [
      ["squirrel", 2],
      ["fox", 1],
    ],
  ),
  pasture(
    "hub.northeast-woodland-edge",
    "woodland",
    [30.5, 47.5, -47.5, -30.5],
    [
      ["deer", 2],
      ["magpie", 1],
    ],
  ),
  pasture(
    "gra.northeast-woodland-edge",
    "woodland",
    [108, 126, -47.5, -30.5],
    [
      ["moose", 1],
      ["deer", 2],
    ],
  ),
  pasture(
    "kva.northwest-woodland-edge",
    "woodland",
    [-126, -108, -47.5, -30.5],
    [
      ["wild-boar", 2],
      ["fox", 1],
    ],
  ),
];

const additionalFarmGroups: Readonly<Record<string, AnimalHabitat["groups"]>> = {
  "sol.east-pasture": [{ species: "highland-cow", count: 3 }],
  "sol.west-pasture": [
    { species: "pig", count: 5 },
    { species: "rabbit", count: 4 },
  ],
  "kva.south-fowl": [
    { species: "hen", count: 4 },
    { species: "pig", count: 3 },
  ],
  "gra.east-grazing": [{ species: "highland-cow", count: 2 }],
  "gra.south-grazing": [
    { species: "hen", count: 3 },
    { species: "rabbit", count: 3 },
  ],
};
export const starterAnimalHabitats: readonly AnimalHabitat[] = v4TerrainAnimalHabitats.map(
  (habitat) => ({
    ...habitat,
    groups: [...habitat.groups, ...(additionalFarmGroups[habitat.id] ?? [])],
  }),
);
