import { readFileSync } from "node:fs";
import { availableEnvironmentAssets } from "../application/gameView";
import { availableFarmVehicleAssets } from "../application/farmVehicleWorld";
import { createMiningObstacleView } from "../application/miningObstacleView";
import {
  canReachPlannedInteraction,
  selectPlannedOpenWorldView,
} from "../application/plannedOpenWorldView";
import { defaultGameState } from "../application/progression";
import { campaign } from "../content/story/campaign";
import { TerrainMaterial, type CellCoord } from "../domain/terrain";
import type { Vector3Like, WorldVehiclePose } from "../domain/model";
import type { BoundTerrain } from "../domain/world/terrainAuthority";
import { avatarStandStatus, type TerrainReader } from "../domain/world/terrainCollision";
import type { AssetManifest } from "../domain/world/types";
import { scenicRailway } from "../domain/world/scenicRailway";
import { placementColliderFootprints } from "../domain/world/spatial";
import {
  solveVolvoGround,
  sweepVolvoGround,
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
  VOLVO_CLEARANCE_HEIGHT,
} from "../domain/world/volvoSurface";

/** A genuine wide, dry arch approach on seed 12345. Only the initial parked
 * car/walker poses are relocated; native terrain, progression and railway
 * remain the real generator output. The entire route sweeps actual solids
 * and the product's static obstacle projection, not a flattened fixture. */
export function prepareVolvoRailway(bound: BoundTerrain) {
  const plan = bound.plan;
  if (!plan) throw Error("Missing generated starter plan");
  const railway = scenicRailway(plan, bound.authority.surfaceHeight);
  if (!railway || !railway.viaductSegments.includes(8)) throw Error("Missing open railway span");
  const a = railway.points[8],
    b = railway.points[9];
  const dx = b.x - a.x,
    dz = b.z - a.z,
    span = Math.hypot(dx, dz);
  if (span < 5.5) throw Error("Expected a wide open railway arch");
  const center = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const nx = -dz / span,
    nz = dx / span,
    yaw = Math.atan2(nx, nz);
  const terrainAt = (x: number, z: number) =>
    bound.authority.surfaceHeight(Math.floor(x), Math.floor(z));
  const positionAt = (distance: number): Vector3Like => {
    const x = center.x + nx * distance,
      z = center.z + nz * distance;
    return { x, y: terrainAt(x, z), z };
  };
  const before = positionAt(-6);
  if (railway.lake.cells.some((c) => Math.hypot(c.x + 0.5 - center.x, c.z + 0.5 - center.z) < 8))
    throw Error("Railway crossing touches the lake");
  const read = bound.authority.sampleBase;
  const ground = solveVolvoGround(read, { position: before, yaw }, before.y);
  if (!ground) throw Error("Initial railway approach cannot support a car");
  const parked: WorldVehiclePose = {
    vehicleId: "ow-volvo-amazon",
    position: ground.position,
    rotationY: yaw,
    occupied: false,
  };
  const state = { ...defaultGameState, worldVehicle: parked };
  const { scene, view } = selectPlannedOpenWorldView(
    state,
    bound,
    before,
    null,
    campaign.stages[0].id,
  );
  const assets = [
    ...availableEnvironmentAssets,
    ...availableFarmVehicleAssets,
    ...(
      JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest
    ).entries,
  ];
  const catalog = new Map(assets.map((asset) => [asset.assetId, asset]));
  const obstacles = view.placements.flatMap((p) => {
    const asset = catalog.get(p.assetId);
    return asset
      ? placementColliderFootprints(asset, p).map((bounds) => ({
          bounds,
          groundY: p.pose.position[1],
        }))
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
  const obstacleView = createMiningObstacleView(view, assets, []);
  const blocked = (cell: CellCoord) => obstacleView.blockedCell(cell, "exit", [], parked.vehicleId);
  let pose = solveVolvoGround(read, ground, ground.position.y, obstacles, blocked);
  if (!pose) throw Error("Approach is blocked by actual world obstacles");
  let maxSpread = 0,
    minY = pose.position.y,
    maxY = pose.position.y;
  for (let distance = -5.75; distance <= 6; distance += 0.25) {
    const point = positionAt(distance);
    // Height samples are strictly inside the measured full-size hull. A
    // spread over one metre proves the old whole-chassis rule would refuse.
    const heights = [];
    for (const longitudinal of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5])
      for (const lateral of [-1.4, 0, 1.4])
        heights.push(
          terrainAt(
            point.x + nx * longitudinal + nz * lateral,
            point.z + nz * longitudinal - nx * lateral,
          ),
        );
    maxSpread = Math.max(maxSpread, Math.max(...heights) - Math.min(...heights));
    const next = sweepVolvoGround(read, pose, { position: point, yaw }, obstacles, blocked);
    if (!next) throw Error(`Actual obstacle-aware sweep rejected distance ${distance}`);
    minY = Math.min(minY, next.position.y);
    maxY = Math.max(maxY, next.position.y);
    pose = next;
  }
  if (maxSpread <= 1 || maxY - minY < 1) throw Error("Not a genuine stepped off-road crossing");
  const car = scene.vehicleActors?.find((v) => v.id === parked.vehicleId);
  const item = scene.interactables.find((i) => i.id === car?.interactableId);
  if (!item) throw Error("Missing normal Volvo Amazon interaction");
  const c = Math.abs(Math.cos(yaw)),
    s = Math.abs(Math.sin(yaw));
  const hx = VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s,
    hz = VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s;
  const standingRead: TerrainReader = (cell) => {
    const material = read(cell);
    if (material !== TerrainMaterial.Air) return material;
    const p = parked.position;
    const carHull =
      cell[0] < p.x + hx &&
      cell[0] + 1 > p.x - hx &&
      cell[2] < p.z + hz &&
      cell[2] + 1 > p.z - hz &&
      cell[1] < p.y + VOLVO_CLEARANCE_HEIGHT &&
      cell[1] + 1 > p.y;
    return carHull || blocked(cell) ? TerrainMaterial.Stone : TerrainMaterial.Air;
  };
  let walker: Vector3Like | undefined;
  for (let radius = 3; radius <= 4.9 && !walker; radius += 0.1)
    for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 16) {
      const x = parked.position.x + Math.cos(angle) * radius,
        z = parked.position.z + Math.sin(angle) * radius;
      const p = { x, y: terrainAt(x, z), z };
      if (
        avatarStandStatus(standingRead, [p.x, p.y, p.z]) === "safe" &&
        canReachPlannedInteraction(read, p, item)
      ) {
        walker = p;
        break;
      }
    }
  if (!walker) throw Error("No genuine safe standing position in normal board reach");
  return {
    parked,
    walker,
    center,
    nx,
    nz,
    maxSpread,
    minY,
    maxY,
    endpoint: pose.position,
    obstacles,
  };
}
