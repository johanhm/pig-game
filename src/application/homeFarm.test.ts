import { expect, test } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { resolvePlannedInitialPose, selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { defaultGameState } from "./progression";
import { buildAnimalWorldPlan } from "./animalWorldView";
import { environmentAssets } from "../content/world/environmentAssets";
import { animalAssets } from "../content/world/animalAssets";
import { composeActivityWorld } from "./activityWorldView";
import { homeFarmMapSites } from "./homeFarm";
import { readyStandingSurface } from "../domain/world/facilitySurface";
import { placementColliderFootprints, boundsOverlap } from "../domain/world/spatial";
import { readFileSync } from "node:fs";
import type { AssetManifest } from "../domain/world/types";

const assets = [
  ...(JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest)
    .entries,
  ...environmentAssets,
  ...animalAssets.entries,
];

test.each([12345, 20894, 7])(
  "home pasture has actual livestock, shelters, safe gate and no shared road collision (seed %i)",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates),
      spawn = resolvePlannedInitialPose(bound.plan!);
    const view = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    const pasture = view.habitats.find((h) => h.id === "hub.apple-pasture")!;
    expect(pasture).toBeTruthy();
    const gate = homeFarmMapSites(view).find((s) => s.id === "map.site.apple-pasture")!.position;
    expect(readyStandingSurface(bound.authority.sampleBase, gate)).toBe(true);
    const care = view.activities.targets.find((target) => target.id === "animal-care");
    expect(care?.approach).toEqual(gate);
    expect(care?.reserved).toBeNull();
    const mushroom = view.activities.targets.find((target) => target.id === "mushroom-forage")!;
    expect(readyStandingSurface(bound.authority.sampleBase, mushroom.approach)).toBe(true);
    expect(mushroom.reserved).toBeNull();
    const forestView = selectPlannedOpenWorldView(defaultGameState, bound, mushroom.approach).view;
    const standing = {
      minX: mushroom.approach.x - 0.28,
      maxX: mushroom.approach.x + 0.28,
      minZ: mushroom.approach.z - 0.28,
      maxZ: mushroom.approach.z + 0.28,
    };
    for (const placement of forestView.placements) {
      const asset = assets.find((entry) => entry.assetId === placement.assetId);
      if (asset)
        for (const bounds of placementColliderFootprints(asset, placement))
          expect(boundsOverlap(bounds, standing), placement.entityId).toBe(false);
    }
    const seasonal = (season: import("../domain/season").Season) =>
      composeActivityWorld(view.view, view.view.worldScene, null, view.activities, season)
        .activities.targets;
    expect(seasonal("autumn").some((t) => t.id === "mushroom-forage")).toBe(true);
    expect(seasonal("spring").some((t) => t.id === "mushroom-forage")).toBe(false);
    const nearby = selectPlannedOpenWorldView(defaultGameState, bound, gate);
    const homes = buildAnimalWorldPlan(
      "apple-farm-test",
      nearby.view,
      assets,
      [],
      nearby.habitats,
    ).homes.filter((h) => h.habitatId === pasture.id);
    for (const species of ["highland-cow", "pig", "hen", "rabbit"])
      expect(
        homes.some((h) => h.species === species),
        species,
      ).toBe(true);
    expect(homes.every((h) => readyStandingSurface(bound.authority.sampleBase, h.position))).toBe(
      true,
    );
    const placements = nearby.view.placements.filter((p) =>
      p.entityId.startsWith(pasture.id + ".home-"),
    );
    expect(placements).toHaveLength(5);
    for (const placement of placements) {
      const asset = assets.find((a) => a.assetId === placement.assetId)!;
      for (const bounds of placementColliderFootprints(asset, placement)) {
        expect(
          boundsOverlap(bounds, {
            minX: gate.x - 0.28,
            maxX: gate.x + 0.28,
            minZ: gate.z - 0.28,
            maxZ: gate.z + 0.28,
          }),
        ).toBe(false);
        for (const road of nearby.view.plannedTerrain!.roadCells)
          expect(
            boundsOverlap(bounds, {
              minX: road.x,
              maxX: road.x + 1,
              minZ: road.z,
              maxZ: road.z + 1,
            }),
          ).toBe(false);
      }
    }
  },
  120000,
);
