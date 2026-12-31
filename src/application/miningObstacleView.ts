import { CHUNK_SIZE, isCellCoord, type CellCoord } from "../domain/terrain";
import type { HarvestableTree } from "../domain/mining";
import type { ReplantTree } from "../domain/construction";
import { placementFootprint } from "../domain/world/spatial";
import { isWorldId, type WorldObjectDelta } from "../domain/world/persistence";
import type {
  AssetManifestEntry,
  CoordinateTuple,
  OpenWorldRenderView,
  WorldPlacement,
} from "../domain/world/types";
import type { MiningObstacleVolume } from "../domain/world/miningRuntimePort";
import type { MiningOperation } from "./miningWorldController";

type TreeDescriptor = HarvestableTree & ReplantTree;
export interface MiningObstacleView {
  readonly trees: ReadonlyMap<string, TreeDescriptor>;
  blockedCell(
    cell: CellCoord,
    operation: MiningOperation,
    dynamic?: readonly MiningObstacleVolume[],
    excludeEntityId?: string,
  ): boolean;
}
const finite = (v: CoordinateTuple) => v.every(Number.isFinite);
function validVolume(v: MiningObstacleVolume) {
  return finite(v.min) && finite(v.max) && v.min.every((x, i) => x < v.max[i]);
}
function intersects(v: MiningObstacleVolume, cell: CellCoord) {
  return cell.every((n, i) => n < v.max[i] - 1e-8 && n + 1 > v.min[i] + 1e-8);
}
function chunkXZ(x: number, z: number) {
  return `${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`;
}
function collectCells(volume: MiningObstacleVolume): CellCoord[] {
  const cells: CellCoord[] = [];
  for (let x = Math.floor(volume.min[0]); x < Math.ceil(volume.max[0]); x++)
    for (let y = Math.floor(volume.min[1]); y < Math.ceil(volume.max[1]); y++)
      for (let z = Math.floor(volume.min[2]); z < Math.ceil(volume.max[2]); z++) {
        const cell: CellCoord = [x, y, z];
        if (isCellCoord(cell) && intersects(volume, cell)) cells.push(cell);
      }
  return cells;
}
function memberVolume(
  asset: AssetManifestEntry,
  placement: WorldPlacement,
): MiningObstacleVolume[] {
  if (asset.colliderOwner !== "world") return [];
  // Legacy bridge metadata is included as its explicit authored shape; the
  // mining predicate has no second separate legacy-scene physics owner.
  return asset.colliders.map((c) => {
    const half = c.kind === "box" ? c.halfExtents : ([c.radius, c.height / 2, c.radius] as const);
    const min = [c.center[0] - half[0], c.center[1] - half[1], c.center[2] - half[2]] as const,
      max = [c.center[0] + half[0], c.center[1] + half[1], c.center[2] + half[2]] as const;
    const footprint = placementFootprint({ ...asset, localBounds: { min, max } }, placement);
    return {
      entityId: placement.entityId,
      kind: "world",
      min: [
        footprint.minX,
        placement.pose.position[1] + min[1] * placement.pose.scale[1],
        footprint.minZ,
      ],
      max: [
        footprint.maxX,
        placement.pose.position[1] + max[1] * placement.pose.scale[1],
        footprint.maxZ,
      ],
    };
  });
}
function actorVolume(
  entityId: string,
  p: CoordinateTuple,
  radius: number,
  height: number,
  kind: "actor" | "vehicle" | "world",
): MiningObstacleVolume {
  return {
    entityId,
    kind,
    min: [p[0] - radius, p[1], p[2] - radius],
    max: [p[0] + radius, p[1] + height, p[2] + radius],
  };
}
/** Data-only collider projection. Explicit asset physics bounds (not visual
 * extents), real generated tree descriptors and canonical regional buildings.
 * Dynamic runtime volumes replace static actor/vehicle bounds by stable ID. */
export function createMiningObstacleView(
  view: OpenWorldRenderView | null,
  assets: readonly AssetManifestEntry[],
  objects: readonly WorldObjectDelta[],
): MiningObstacleView {
  const removed = new Set(objects.filter((o) => o.kind === "removed").map((o) => o.entityId));
  const assetById = new Map(assets.map((a) => [a.assetId, a]));
  const volumes: MiningObstacleVolume[] = [];
  const trees = new Map<string, TreeDescriptor>();
  for (const placement of view?.placements ?? []) {
    if (removed.has(placement.entityId)) continue;
    const asset = assetById.get(placement.assetId);
    if (asset) volumes.push(...memberVolume(asset, placement));
  }
  for (const actor of view?.worldScene.npcActors ?? []) {
    volumes.push(
      actorVolume(
        actor.npcId,
        [actor.position.x, actor.position.y, actor.position.z],
        0.55,
        2.1,
        "actor",
      ),
    );
  }
  for (const vehicle of view?.worldScene.vehicleActors ?? []) {
    volumes.push(
      actorVolume(
        vehicle.id,
        [vehicle.position.x, vehicle.position.y, vehicle.position.z],
        2.65,
        2.2,
        "vehicle",
      ),
    );
  }
  for (const barn of view?.plannedTerrain?.regionalFarms ?? []) {
    // Actual standalone Barn factory: original 2.8 x 2.2 body, 3.3m
    // silhouette, rendered at scale 1.4 by PlannedTerrainScenery. Conservative
    // rotated footprint of its body plus roof eaves, not the whole farm.
    const halfX = 1.6 * 1.4,
      halfZ = 1.34 * 1.4,
      x = Math.abs(Math.cos(barn.yaw)) * halfX + Math.abs(Math.sin(barn.yaw)) * halfZ,
      z = Math.abs(Math.sin(barn.yaw)) * halfX + Math.abs(Math.cos(barn.yaw)) * halfZ;
    const p = barn.position;
    volumes.push({
      entityId: barn.id,
      kind: "world",
      min: [p.x - x, p.y, p.z - z],
      max: [p.x + x, p.y + 4.62, p.z + z],
    });
  }
  for (const tree of view?.plannedTerrain?.trees ?? []) {
    if (
      !isWorldId(tree.id) ||
      !finite(tree.position) ||
      !Number.isFinite(tree.scale) ||
      tree.scale <= 0 ||
      tree.scale > 3
    )
      continue;
    // Original spruce/birch trunk plus small lean/root margin; foliage is
    // decorative and not a solid gameplay collider.
    const volume = actorVolume(tree.id, tree.position, 0.4 * tree.scale, 2.9 * tree.scale, "world");
    const anchor = tree.position.map(Math.floor) as [number, number, number];
    if (!isCellCoord(anchor)) continue;
    const occupiedCells = collectCells(volume);
    if (!occupiedCells.length || occupiedCells.length > 128) continue;
    const descriptor: TreeDescriptor = {
      entityId: tree.id,
      position: tree.position,
      anchor,
      occupiedCells,
      protected: false,
      removed: removed.has(tree.id),
    };
    trees.set(tree.id, descriptor);
    if (!descriptor.removed) volumes.push(volume);
  }
  const buckets = new Map<string, MiningObstacleVolume[]>();
  for (const volume of volumes) {
    if (!validVolume(volume)) continue;
    // Bounded authored shapes; no fabricated huge region barrier.
    const minX = Math.floor(volume.min[0] / CHUNK_SIZE),
      maxX = Math.floor(volume.max[0] / CHUNK_SIZE),
      minZ = Math.floor(volume.min[2] / CHUNK_SIZE),
      maxZ = Math.floor(volume.max[2] / CHUNK_SIZE);
    if ((maxX - minX + 1) * (maxZ - minZ + 1) > 64) continue;
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const key = `${x},${z}`,
          list = buckets.get(key) ?? [];
        list.push(volume);
        buckets.set(key, list);
      }
  }
  const emptyDynamic: readonly MiningObstacleVolume[] = [];
  let previousDynamic: readonly MiningObstacleVolume[] | undefined;
  let moving: readonly MiningObstacleVolume[] = [],
    replaced: ReadonlySet<string> = new Set();
  return {
    trees,
    blockedCell(cell, operation, dynamic = emptyDynamic, excludeEntityId) {
      if (dynamic !== previousDynamic) {
        previousDynamic = dynamic;
        moving = dynamic.filter(validVolume);
        replaced = new Set(moving.map((v) => v.entityId));
      }
      const applicable = (v: MiningObstacleVolume) =>
        v.entityId !== excludeEntityId && !(v.entityId === "player" && operation !== "build");
      return (
        moving.some((v) => applicable(v) && intersects(v, cell)) ||
        (buckets.get(chunkXZ(cell[0], cell[2])) ?? []).some(
          (v) => !replaced.has(v.entityId) && applicable(v) && intersects(v, cell),
        )
      );
    },
  };
}
