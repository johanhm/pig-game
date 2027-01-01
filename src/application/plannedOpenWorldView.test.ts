import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { createNewComposedTerrain, bindTerrainHeader } from "../domain/world/terrainAuthority";
import { TerrainMaterial, emptyJournal } from "../domain/terrain";
import { reachableNavigationIds, validateWorldNavigation } from "../domain/world/navigation";
import { defaultGameState } from "./progression";
import { campaign } from "../content/story/campaign";
import { evidenceInteractionId } from "../content/world/placements";
import { composeActivityWorld } from "./activityWorldView";
import { composeFarmVehicleWorld } from "./farmVehicleWorld";
import { buildAnimalWorldPlan } from "./animalWorldView";
import {
  initialFarmVehicleSession,
  boardFarmVehicle,
  farmBoardStandoff,
} from "../domain/farmActivity/worldSession";
import {
  readyStandingSurface,
  readyFarmVehicleSurface,
  flatTerrainFootprintSupported,
} from "../domain/world/facilitySurface";
import { environmentAssets } from "../content/world/environmentAssets";
import { animalAssets } from "../content/world/animalAssets";
import type { AssetManifest } from "../domain/world/types";
import { animalSpecies } from "../domain/world/animals";
import {
  canReachPlannedInteraction,
  resolvePlannedInitialPose,
  resolvePlannedWorldLocation,
  resolvePlannedInteractionTarget,
  selectPlannedOpenWorldView,
} from "./plannedOpenWorldView";
import { worldToLocal } from "../rendering/scenery/worldStreaming";
import {
  createFarmLocalVehicle,
  stepFarmWorldVehicle,
} from "../rendering/simulation/farmWorldVehicle";

const assets = [
  ...(JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest)
    .entries,
  ...environmentAssets,
  ...animalAssets.entries,
];

describe("actual V4 generated-world canonical composition", () => {
  it("binds saved complete site records, publishes rotated story and all life facilities on real ground", () => {
    const bound = createNewComposedTerrain(20894, mountainStarterSiteTemplates);
    expect(bound.authority.identity.generatorVersion).toBe(4);
    const plan = bound.plan!,
      spawn = resolvePlannedInitialPose(plan);
    const restored = bindTerrainHeader(
      {
        schemaVersion: 1,
        worldId: "generated-fixture",
        spec: bound.authority.identity,
        revision: 0,
        terrainRevision: 0,
        sites: plan.savedSites,
      },
      mountainStarterSiteTemplates,
    );
    expect(restored.plan?.fingerprint).toBe(plan.fingerprint);
    const read = bound.authority.sampleBase;
    const generated = selectPlannedOpenWorldView(
      defaultGameState,
      bound,
      spawn.position,
      null,
      campaign.stages[0].id,
    );
    expect(generated.scene.spawnPosition).toEqual(spawn.position);
    expect(generated.initialVolvo).toEqual(spawn.volvo);
    expect(generated.scene.vehicleActors?.map((vehicle) => vehicle.id)).toEqual([
      "ow-volvo",
      "ow-volvo-amazon",
      "ow-cadillac-eldorado",
      "ow-scania-v8",
    ]);
    expect(generated.scene.vehicleActors?.[0].position).toEqual(spawn.volvo.position);
    expect(generated.view.regions.some((r) => r.yaw !== 0)).toBe(true);
    for (const region of generated.view.regions) {
      const record = plan.savedSites.find((s) => s.roleId === region.id)!;
      expect(region.origin).toEqual({
        x: record.position[0],
        y: record.position[1],
        z: record.position[2],
      });
      expect(worldToLocal(region.origin, region.origin, region.yaw)).toEqual({ x: 0, y: 0, z: 0 });
    }
    expect(readyStandingSurface(read, spawn.position)).toBe(true);
    const farm = generated.farmVehicle,
      session = initialFarmVehicleSession(farm.site);
    expect(readyFarmVehicleSurface(read, farm.site, session.tractor, session.delivery)).toBe(true);
    const withFarm = composeFarmVehicleWorld(generated.view, session, farm);
    const withActivities = composeActivityWorld(
      withFarm,
      withFarm.worldScene,
      null,
      generated.activities,
    );
    expect(withActivities.activities.targets.map((t) => t.id).sort()).toEqual([
      "animal-care",
      "balance-scale",
      "farm-shop",
      "fika",
      "giant-collection-ball",
      "preserve-kitchen",
      "rest",
      "root-cellar",
      "squeaky-drawer",
      "toy-ball-target",
      "toy-gate",
      "woodshop",
    ]);
    const reached = reachableNavigationIds(withActivities.scene.navigationNodes, "ow-start");
    expect(validateWorldNavigation(withActivities.scene.navigationNodes)).toEqual([]);
    for (const t of withActivities.activities.targets) {
      expect(reached.has(t.nodeId)).toBe(true);
      expect(readyStandingSurface(read, t.approach)).toBe(true);
    }
    expect(reached.has("sol-field.board")).toBe(true);
    expect(reached.has("hub.mining-board")).toBe(true);
    expect(reached.has("hub.construction-board")).toBe(true);
    expect(readyStandingSurface(read, generated.mining.drill.standoff)).toBe(true);
    expect(readyStandingSurface(read, generated.rocketDock.dock.exitPosition)).toBe(true);
    for (const h of generated.habitats)
      expect(flatTerrainFootprintSupported(read, h.bounds, h.groundY)).toBe(true);
    for (const c of generated.view.plannedTerrain!.roadCells) {
      expect(read([c.x, c.y - 1, c.z])).not.toBe(TerrainMaterial.Air);
      expect(read([c.x, c.y, c.z])).toBe(TerrainMaterial.Air);
    }
    expect(generated.view.plannedTerrain!.roadCells.length).toBeGreaterThan(0);
    expect(() => composeActivityWorld(generated.view, generated.scene, null)).toThrow(/Generated/);
    expect(() => composeFarmVehicleWorld(generated.view, session)).toThrow(/Generated/);
    expect(() => buildAnimalWorldPlan("missing-layout", generated.view, assets)).toThrow(
      /Generated/,
    );
    // Actual transformed site y and footprint drive tractor acceptance, not y=0.
    const boarding = farmBoardStandoff(farm.site, session)!;
    const occupied = boardFarmVehicle(farm.site, session, boarding, true);
    expect(occupied.occupied).toBe(true);
    const vehicle = createFarmLocalVehicle(occupied);
    const controls = { up: true, down: false, left: false, right: false, handbrake: false };
    const moved = stepFarmWorldVehicle(farm.site, vehicle, occupied, controls, 0.05, (p, d) =>
      readyFarmVehicleSurface(read, farm.site, p, d),
    );
    expect(moved.observation.pose.position.y).toBe(farm.site.home.position.y);
    const rejected = stepFarmWorldVehicle(
      farm.site,
      vehicle,
      occupied,
      controls,
      0.05,
      () => false,
    );
    expect(rejected.observation.speed).toBe(0);
  }, 120000);
  it("preserves every active-stage evidence ID and 3D rule proximity, including refusal from below or unknown", () => {
    const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates),
      plan = bound.plan!,
      spawn = resolvePlannedInitialPose(plan);
    const read = bound.authority.sampleBase;
    const seen = new Set<string>(),
      species = new Set<string>();
    for (const stage of campaign.stages) {
      const generated = selectPlannedOpenWorldView(
        defaultGameState,
        bound,
        spawn.position,
        null,
        stage.id,
      );
      for (const target of generated.view.evidenceTargets.filter((t) => t.stageId === stage.id)) {
        const item = generated.view.worldScene.interactables.find(
          (i) => i.id === evidenceInteractionId(target.targetId),
        )!;
        expect(item).toBeDefined();
        const canonical = resolvePlannedInteractionTarget(
          plan,
          target.legacySceneId,
          target.targetId,
          item.id,
        )!;
        expect(canonical.position).toEqual(item.position);
        const standing = { x: target.standoff[0], y: target.standoff[1], z: target.standoff[2] };
        expect(readyStandingSurface(read, standing)).toBe(true);
        expect(canReachPlannedInteraction(read, standing, canonical)).toBe(true);
        expect(
          canReachPlannedInteraction(read, { ...standing, y: standing.y - 3 }, canonical),
        ).toBe(false);
        expect(canReachPlannedInteraction(() => "unready", standing, canonical)).toBe(false);
        seen.add(target.targetId);
      }
    }
    expect(seen.size).toBeGreaterThan(10);
    for (const site of plan.sites) {
      const generated = selectPlannedOpenWorldView(
        defaultGameState,
        bound,
        site.entry,
        null,
        campaign.stages[0].id,
      );
      const population = buildAnimalWorldPlan(
        "generated-fauna",
        generated.view,
        assets,
        [],
        generated.habitats,
      );
      for (const home of population.homes) {
        species.add(home.species);
        expect(readyStandingSurface(read, home.position)).toBe(true);
      }
      const location = resolvePlannedWorldLocation(plan, { ...site.entry, y: site.entry.y - 7 });
      expect(location.position.y).toBe(site.entry.y - 7);
      expect(location.regionId).toBeNull();
    }
    expect([...species].sort()).toEqual([...animalSpecies].sort());
    // An actually excavated road cell must not be redrawn over the hole.
    const original = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    const cell = original.view.plannedTerrain!.roadCells[0];
    const edit = bound.authority.applyEdits(emptyJournal(), [
      { cell: [cell.x, cell.y - 1, cell.z], material: TerrainMaterial.Air },
    ]);
    const edited = selectPlannedOpenWorldView(
      defaultGameState,
      bound,
      spawn.position,
      null,
      null,
      (c) => bound.authority.sample(c, edit.journal),
    );
    expect(
      edited.view.plannedTerrain!.roadCells.some((c) => c.x === cell.x && c.z === cell.z),
    ).toBe(false);
  }, 120000);
});

import { placementColliderFootprints } from "../domain/world/spatial";
import { createVehicleStateMap } from "../rendering/shared/vehicleState";
import { stepVehicle } from "../rendering/simulation/vehicleDynamics";
import { findVolvoExit, solveVolvoGround, sweepVolvoGround } from "../domain/world/volvoSurface";
it.each([20894, 7, 42])(
  "spawns every additional drivable car on a clear graded shoulder in seed %i",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates);
    const spawn = resolvePlannedInitialPose(bound.plan!);
    const generated = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    expect(generated.scene.vehicleActors).toHaveLength(4);
    for (const car of generated.scene.vehicleActors!.slice(1)) {
      const local = selectPlannedOpenWorldView(defaultGameState, bound, car.position);
      const obstacles = local.view.placements.flatMap((p) => {
        const asset = assets.find((a) => a.assetId === p.assetId);
        return asset
          ? placementColliderFootprints(asset, p).map((bounds) => ({
              bounds,
              groundY: p.pose.position[1],
            }))
          : [];
      });
      const pose = solveVolvoGround(
        bound.authority.sampleBase,
        { position: car.position, yaw: car.rotationY },
        car.position.y,
        obstacles,
        undefined,
        car.clearanceHeight,
      );
      expect(pose, car.id + " seed " + seed).not.toBeNull();
      expect(findVolvoExit(bound.authority.sampleBase, pose!, car.exitOffset)).not.toBeNull();
      // A new actor uses the same real movement/collision path as the existing Volvo.
      const moving = createVehicleStateMap([car])[car.id];
      for (let frame = 0; frame < 10; frame++)
        stepVehicle(
          moving,
          car,
          { up: true, down: false, left: false, right: false, handbrake: false },
          local.scene.bounds,
          0.03,
        );
      const next = sweepVolvoGround(
        bound.authority.sampleBase,
        pose!,
        {
          position: { x: moving.position.x, y: moving.position.y, z: moving.position.z },
          yaw: moving.rotationY,
        },
        obstacles,
        undefined,
        car.clearanceHeight,
      );
      const reversing = createVehicleStateMap([car])[car.id];
      for (let frame = 0; frame < 10; frame++)
        stepVehicle(
          reversing,
          car,
          { up: false, down: true, left: false, right: false, handbrake: false },
          local.scene.bounds,
          0.03,
        );
      const reverse = sweepVolvoGround(
        bound.authority.sampleBase,
        pose!,
        {
          position: { x: reversing.position.x, y: reversing.position.y, z: reversing.position.z },
          yaw: reversing.rotationY,
        },
        obstacles,
        undefined,
        car.clearanceHeight,
      );
      expect(next ?? reverse, car.id + " can move from its parking spot").not.toBeNull();
      expect(local.scene.interactables.some((item) => item.id === car.interactableId)).toBe(true);
    }
  },
);

import { createMiningObstacleView } from "./miningObstacleView";
import { localToSite, tuplePosition } from "../domain/world/sitePlanGeometry";

it.each([12345, 20894, 7, 42])(
  "preserves the full Solgläntan center entrance lane beside the parked Amazon in seed %i",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates);
    const site = bound.plan!.sites.find((s) => s.record.roleId === "solglantan")!;
    const gate = site.template.gateLocal[2];
    const positionAt = (z: number) => tuplePosition(localToSite(site.record, [0, 0, z]));
    const initialPosition = positionAt(gate + 6);
    const yaw = site.record.yaw + Math.PI;
    const { view, scene } = selectPlannedOpenWorldView(defaultGameState, bound, initialPosition);
    expect(scene.vehicleActors?.some((v) => v.id === "ow-volvo-amazon")).toBe(true);
    const obstacleView = createMiningObstacleView(view, assets, []);
    const blocked = (cell: Parameters<typeof obstacleView.blockedCell>[0]) =>
      obstacleView.blockedCell(cell, "exit", [], "ow-volvo");
    let pose = solveVolvoGround(
      bound.authority.sampleBase,
      { position: initialPosition, yaw },
      initialPosition.y,
      [],
      blocked,
    );
    expect(pose).not.toBeNull();
    for (let z = gate + 5.75; z >= gate - 5; z -= 0.25) {
      pose = sweepVolvoGround(
        bound.authority.sampleBase,
        pose!,
        { position: positionAt(z), yaw },
        [],
        blocked,
      );
      expect(pose, `road center at local ${z}`).not.toBeNull();
    }
  },
);
