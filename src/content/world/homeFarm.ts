import type { WorldBounds } from "../../domain/model";
import type { AnimalHabitat } from "../../domain/world/animals";

/** Jennie and Johan's home uses the existing hub grade pads. These are runtime
 * names/ownership only; none of them participate in V4 terrain identity. */
export const homeFarmName = "Äppelgläntans gård";
export const homeFarmMapId = "map.site.apple-farm";
export const homePastureName = "Äppelgläntans djurhage";
export const homePastureMapId = "map.site.apple-pasture";
// Open village walkway, west of the farmhouse doorway, already graded.
export const homeFarmStart = { x: 17, y: 0, z: 12.6 } as const;
export const homeFarmBounds: WorldBounds = { minX: 12, maxX: 22, minZ: 9, maxZ: 22 };
export const homePastureHabitat: AnimalHabitat = {
  id: "hub.apple-pasture",
  kind: "pasture",
  bounds: { minX: 7, maxX: 22, minZ: -15, maxZ: -6 },
  groundY: 0,
  groups: [
    { species: "highland-cow", count: 1 },
    { species: "pig", count: 2 },
    { species: "rabbit", count: 2 },
    { species: "hen", count: 2 },
  ],
};
