import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createNewComposedTerrain } from "../../../domain/world/terrainAuthority";
import { TerrainMaterial } from "../../../domain/terrain";
import type { AssetManifest, CoordinateTuple } from "../../../domain/world/types";
import { mountainStarterSiteTemplates } from "../../../content/world/mountainSiteTemplates";
import { environmentAssets } from "../../../content/world/environmentAssets";
import { defaultGameState } from "../../../application/progression";
import {
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
} from "../../../application/plannedOpenWorldView";
import { campaign } from "../../../content/story/campaign";
import {
  landmarkGrounded,
  placementGrounded,
  regionGrounded,
  surfaceCellGrounded,
  noCoverageSubscription,
  noCoverageSnapshot,
} from "./visualSceneryGround";
import type { TerrainVisualCoverage } from "./visualTerrainCoverage";

const assets = [
  ...(JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest)
    .entries,
  ...environmentAssets,
];

it.each([12345, 20894])(
  "seed %s: all actual authored detailed regions and evidence retain their real support when ready",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates),
      spawn = resolvePlannedInitialPose(bound.plan!);
    const coverage: TerrainVisualCoverage = {
      subscribe: noCoverageSubscription,
      getSnapshot: noCoverageSnapshot,
      supports: ([x, y, z]) => {
        const ix = Math.floor(x),
          iz = Math.floor(z),
          iy = Math.round(y);
        return (
          Math.abs(y - iy) < 1e-4 &&
          bound.authority.sampleBase([ix, iy - 1, iz]) !== TerrainMaterial.Air &&
          bound.authority.sampleBase([ix, iy, iz]) === TerrainMaterial.Air
        );
      },
    };
    for (const stage of campaign.stages) {
      const world = selectPlannedOpenWorldView(
        defaultGameState,
        bound,
        spawn.position,
        null,
        stage.id,
      ).view;
      for (const region of world.regions) {
        expect(regionGrounded(coverage, region), region.id).toBe(true);
        for (const landmark of region.landmarks)
          expect(landmarkGrounded(coverage, region, landmark), `${region.id}/${landmark.id}`).toBe(
            true,
          );
      }
      for (const p of world.placements) {
        if (p.renderOwnership === "legacy-bridge") continue;
        const a = assets.find((x) => x.assetId === p.assetId);
        expect(a, p.entityId).toBeDefined();
        expect(placementGrounded(coverage, world, p, a!), p.entityId).toBe(true);
      }
      const calls: CoordinateTuple[] = [];
      const missing: TerrainVisualCoverage = {
        ...coverage,
        supports: (p) => {
          calls.push(p);
          return false;
        },
      };
      expect(regionGrounded(missing, world.regions[0])).toBe(false);
      expect(landmarkGrounded(missing, world.regions[0], world.regions[0].landmarks[0])).toBe(
        false,
      );
      expect(calls.length).toBeGreaterThan(0);
    }
  },
  // Deterministic check constructs all authored terrain for each seed; allow
  // slower shared CI CPUs without reducing the actual coverage.
  15_000,
);

it("does not lay a flat road quad over a coarse slope with only center support", () => {
  const centerOnly: TerrainVisualCoverage = {
    subscribe: noCoverageSubscription,
    getSnapshot: noCoverageSnapshot,
    supports: ([x, , z]) => x === 2.5 && z === 3.5,
  };
  expect(surfaceCellGrounded(centerOnly, 2, 1, 3)).toBe(false);
  expect(surfaceCellGrounded({ ...centerOnly, supports: () => true }, 2, 1, 3)).toBe(true);
});
