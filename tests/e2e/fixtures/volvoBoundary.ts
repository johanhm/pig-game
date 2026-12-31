import { readFileSync } from "node:fs";
import { availableEnvironmentAssets } from "../../../src/application/gameView";
import { availableFarmVehicleAssets } from "../../../src/application/farmVehicleWorld";
import { createMiningObstacleView } from "../../../src/application/miningObstacleView";
import {
  resolvePlannedWorldLocation,
  selectPlannedOpenWorldView,
} from "../../../src/application/plannedOpenWorldView";
import { defaultGameState } from "../../../src/application/progression";
import { campaign } from "../../../src/content/story/campaign";
import { TerrainMaterial } from "../../../src/domain/terrain";
import type { Vector3Like } from "../../../src/domain/model";
import { avatarStandStatus, type TerrainReader } from "../../../src/domain/world/terrainCollision";
import type { BoundTerrain } from "../../../src/domain/world/terrainAuthority";
import {
  localToSite,
  positionTuple,
  tuplePosition,
} from "../../../src/domain/world/sitePlanGeometry";
import { placementColliderFootprints } from "../../../src/domain/world/spatial";
import type { AssetManifest } from "../../../src/domain/world/types";
import type { MiningObstacleVolume } from "../../../src/domain/world/miningRuntimePort";
import {
  solveVolvoGround,
  sweepVolvoGround,
  VOLVO_CLEARANCE_HEIGHT,
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
} from "../../../src/domain/world/volvoSurface";

/** A pose-only fixture derived from the exact authored entry and its verified
 * generated grade. This does not grant occupancy, progression or resources. */
export function prepareVolvoBoundary(bound: BoundTerrain) {
  const plan = bound.plan;
  if (!plan) throw Error("Expected generated V4 starter plan");
  const site = plan.sites.find((s) => s.record.roleId === "solglantan");
  if (!site) throw Error("Missing generated Solgläntan");
  const gateZ = site.template.gateLocal[2],
    outsideZ = gateZ + 6,
    insideZ = gateZ - 5;
  const at = (x: number, z: number) => tuplePosition(localToSite(site.record, [x, 0, z]));
  const initialPosition = at(0, outsideZ),
    target = at(0, insideZ);
  const yaw = Math.atan2(Math.sin(site.record.yaw + Math.PI), Math.cos(site.record.yaw + Math.PI));
  if (
    resolvePlannedWorldLocation(plan, initialPosition).regionId !== null ||
    resolvePlannedWorldLocation(plan, target).regionId !== "solglantan"
  )
    throw Error("Fixture does not straddle actual generated Solgläntan boundary");
  if (
    !plan.roads.edges.some(
      (e) => e.kind === "approach" && (e.from === site.gateNodeId || e.to === site.gateNodeId),
    ) ||
    !plan.roads.edges.some(
      (e) => e.kind === "entry" && (e.from === site.gateNodeId || e.to === site.gateNodeId),
    )
  )
    throw Error("Fixture is not the generated connected grade entry");
  const generated = selectPlannedOpenWorldView(
      defaultGameState,
      bound,
      initialPosition,
      null,
      campaign.stages[0].id,
    ),
    view = generated.view;
  const assets = [
    ...availableEnvironmentAssets,
    ...availableFarmVehicleAssets,
    ...(
      JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest
    ).entries,
  ];
  const assetById = new Map(assets.map((a) => [a.assetId, a]));
  const obstacles = view.placements.flatMap((p) => {
    const a = assetById.get(p.assetId);
    return a
      ? placementColliderFootprints(a, p).map((bounds) => ({ bounds, groundY: p.pose.position[1] }))
      : [];
  });
  for (const tree of view.plannedTerrain?.trees ?? [])
    obstacles.push({
      bounds: {
        minX: tree.position[0] - 0.38,
        maxX: tree.position[0] + 0.38,
        minZ: tree.position[2] - 0.38,
        maxZ: tree.position[2] + 0.38,
      },
      groundY: tree.position[1],
    });
  const vehicle = generated.scene.vehicleActors?.[0];
  if (!vehicle) throw Error("Missing actual Volvo configuration");
  const obstacleView = createMiningObstacleView(view, assets, []);
  const blocked = (cell: Parameters<typeof obstacleView.blockedCell>[0]) =>
    obstacleView.blockedCell(cell, "exit", [], vehicle.id);
  const read = bound.authority.sampleBase;
  const parked = solveVolvoGround(
    read,
    { position: initialPosition, yaw },
    initialPosition.y,
    obstacles,
    blocked,
  );
  if (!parked) throw Error("Generated entry does not support a parked Volvo");
  const grade = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
  let previous = parked;
  for (let z = outsideZ; z >= insideZ; z -= 0.25) {
    const p = at(0, z),
      key = `${Math.floor(p.x)},${Math.floor(p.z)}`;
    if (grade.get(key) !== bound.authority.surfaceHeight(Math.floor(p.x), Math.floor(p.z)))
      throw Error(`Missing verified road grade at ${key}`);
    const next = sweepVolvoGround(
      read,
      previous,
      { position: { ...p, y: previous.position.y }, yaw },
      obstacles,
      blocked,
    );
    if (!next) throw Error(`Actual Volvo sweep rejected authored grade at local z ${z}`);
    previous = next;
  }
  // Use the same cell-overlap volume as the real renderer, including whole
  // coarse hull cells rather than merely the visible bumper dimensions.
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw)),
    hx = VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s,
    hz = VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s;
  const p = parked.position;
  const dynamic: MiningObstacleVolume = {
    entityId: vehicle.id,
    kind: "vehicle",
    min: [p.x - hx, p.y, p.z - hz],
    max: [p.x + hx, p.y + VOLVO_CLEARANCE_HEIGHT, p.z + hz],
  };
  const standingRead: TerrainReader = (cell) => {
    const material = read(cell);
    return material === TerrainMaterial.Air && obstacleView.blockedCell(cell, "exit", [dynamic])
      ? TerrainMaterial.Stone
      : material;
  };
  let walker: Vector3Like | undefined;
  const reach = generated.scene.interactables.find((i) => i.id === vehicle.interactableId)?.radius;
  if (!reach) throw Error("Missing actual Volvo board radius");
  for (const x of [2.4, -2.4, 2.6, -2.6, 2.8, -2.8, 3, -3]) {
    const candidate = at(x, outsideZ);
    if (Math.hypot(candidate.x - p.x, candidate.z - p.z) > reach + 0.8) continue;
    if (
      resolvePlannedWorldLocation(plan, candidate).regionId === null &&
      avatarStandStatus(standingRead, positionTuple(candidate)) === "safe"
    ) {
      walker = candidate;
      break;
    }
  }
  if (!walker)
    throw Error(
      "No genuine safe walker standoff outside the parked hull within normal board reach",
    );
  return { site, parked, walker, outsideZ, insideZ, gateZ, obstacles };
}
