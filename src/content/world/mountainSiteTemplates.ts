import type { WorldBounds } from "../../domain/model";
import type { AnimalHabitat } from "../../domain/world/animals";
import { versionedSiteDigest, type SiteTemplate } from "../../domain/world/sitePlanGeometry";
import {
  activityReservations,
  activityWalkway,
  villageActivityTargets,
  villagePlayground,
} from "../activities/worldLocations";
import { starterAnimalHabitats, v4TerrainAnimalHabitats } from "./animalHabitats";
import { homePastureHabitat } from "./homeFarm";
import { farmVehicleReservation, farmVehicleSite } from "./farmVehicleSite";
import { rocketDock, rocketDockYaw } from "./rocketAsset";
import { starterSiteTemplates } from "./siteTemplates";
import { miningFacilityContent } from "./miningFacilities";

export type StarterFacilityRole =
  "hub" | "solglantan" | "kvallsviken" | "granbacka" | "tulpanfarmen";
const habitatRoles: Readonly<Record<string, StarterFacilityRole>> = {
  hub: "hub",
  sol: "solglantan",
  kva: "kvallsviken",
  gra: "granbacka",
};
/** Optional play cleared the old northwest meadow. Canonical generated habitat
 * is east of the hub regardless of whether a caller still uses the older flat
 * catalogue; this is pinned here as actual new-world content, not a relocation
 * after terrain generation. */
function mountainHabitats(habitats: readonly AnimalHabitat[]): readonly AnimalHabitat[] {
  return habitats.map((h) =>
    h.id === "hub.north-meadow" ? { ...h, bounds: { minX: 4, maxX: 22, minZ: -22, maxZ: -4 } } : h,
  );
}
// Keep the full north meadow grade in the frozen V4 catalogue. At runtime,
// its northern part remains wildlife meadow and the south contains the farm's
// owned pasture, with a clear strip next to the hub roads.
export const mountainAnimalHabitats = [
  ...mountainHabitats(starterAnimalHabitats).map((habitat) =>
    habitat.id === "hub.north-meadow"
      ? { ...habitat, bounds: { ...habitat.bounds, maxZ: homePastureHabitat.bounds.minZ } }
      : habitat,
  ),
  homePastureHabitat,
];
/** V4 fingerprint input is frozen to the released site topology and original populations.
 * Runtime animal additions do not alter graded footprints or invalidate old resource claims. */
const v4MountainTerrainHabitats = mountainHabitats(v4TerrainAnimalHabitats);
export function habitatSiteRole(habitat: AnimalHabitat): StarterFacilityRole {
  const role = habitatRoles[habitat.id.split(".")[0]];
  if (!role) throw Error(`Unknown habitat owner ${habitat.id}`);
  return role;
}
export function legacyLocalBounds(template: SiteTemplate, bounds: WorldBounds): WorldBounds {
  return {
    minX: bounds.minX - template.legacyPosition[0],
    maxX: bounds.maxX - template.legacyPosition[0],
    minZ: bounds.minZ - template.legacyPosition[2],
    maxZ: bounds.maxZ - template.legacyPosition[2],
  };
}
/** Explicit maintained access to the tractor field, from outside the Solgläntan
 * south gate. Old world-grid coordinates are never used as a generated anchor. */
export const tractorPathLocal = [
  { id: "sol-field.outside-gate", position: [0, 0, 21.5] as const, anchorId: "solglantan.gate" },
  {
    id: "sol-field.south-path",
    position: [27, 0, 21.5] as const,
    anchorId: "sol-field.outside-gate",
  },
  { id: "sol-field.west-path", position: [27, 0, 4.5] as const, anchorId: "sol-field.south-path" },
  { id: "sol-field.entry", position: [30, 0, 4.5] as const, anchorId: "sol-field.west-path" },
] as const;

const hubPads: readonly WorldBounds[] = [
  miningFacilityContent.drill.bounds,
  miningFacilityContent.construction.bounds,
  ...miningFacilityContent.connectorPads,
  ...activityReservations, // authored station and giant toy clearing
  { minX: 12, maxX: 22, minZ: 9, maxZ: 22 }, // connected east village walkways
  { minX: -12.5, maxX: -4, minZ: 10.5, maxZ: 15.5 }, // rocket + exit
];
const tractorPads: readonly WorldBounds[] = [
  { minX: -2, maxX: 29, minZ: 20, maxZ: 23 },
  { minX: 25.5, maxX: 31.5, minZ: 3, maxZ: 23 },
];

/** New raw V3/composed V4 worlds use the complete playable starter catalogue.
 * All life facilities carry actual graded footprints and semantic content pins. */
export const mountainStarterSiteTemplates: readonly SiteTemplate[] = starterSiteTemplates.map(
  (template) => {
    const role = template.roleId;
    const facilities =
      role === "hub"
        ? hubPads.map((b) => legacyLocalBounds(template, b))
        : role === "solglantan"
          ? [legacyLocalBounds(template, farmVehicleReservation), ...tractorPads]
          : [];
    const habitats = v4MountainTerrainHabitats.filter((h) => habitatSiteRole(h) === role);
    const localFootprints = [
      ...template.localFootprints,
      ...facilities,
      ...habitats.map((h) => legacyLocalBounds(template, h.bounds)),
    ];
    const contentRevision = versionedSiteDigest(
      "sitecontent.v2",
      JSON.stringify([
        template.contentRevision,
        localFootprints,
        role === "hub"
          ? [
              villageActivityTargets,
              activityWalkway,
              villagePlayground,
              rocketDock,
              rocketDockYaw,
              miningFacilityContent,
            ]
          : null,
        role === "solglantan" ? [farmVehicleSite, farmVehicleReservation, tractorPathLocal] : null,
        habitats,
      ]),
    );
    return {
      ...template,
      templateId: template.templateId.replace(/\.v1$/, ".v2"),
      contentRevision,
      localFootprints,
    };
  },
);
