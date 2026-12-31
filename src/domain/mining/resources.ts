import { isCellCoord, MAX_EDIT_CELLS, TerrainMaterial, type CellCoord } from "../terrain";
import { distanceSquared, validPosition, voxelReader, miningAuthority } from "./occupancy";
import type {
  MiningAccess,
  MiningPosition,
  MiningResult,
  MiningStatus,
  MiningWorld,
  ResourceGrant,
} from "./types";
export const HAND_REACH = 3;
export type MiningTool = "shovel" | "pickaxe";
export function protectedCell(world: MiningWorld, access: MiningAccess, cell: CellCoord): boolean {
  return (
    (access.protectedCell?.(cell) ?? false) ||
    (access.protectedCellIds?.has(miningAuthority(world).claimId(cell)) ?? false)
  );
}
function unchanged(world: MiningWorld, status: MiningResult["status"]): MiningResult {
  return { world, status, dirtyChunks: [], changedCells: [], grants: [] };
}
/** Remove a prevalidated batch. The journal and one-time ledger are returned as
 * one transaction proposal. The caller must commit both before acknowledging. */
export function removeCells(
  world: MiningWorld,
  access: MiningAccess,
  cells: readonly CellCoord[],
): MiningResult {
  if (cells.length > MAX_EDIT_CELLS) throw new RangeError("Excavation exceeds per-tick budget");
  const authority = miningAuthority(world);
  const read = voxelReader(world, access),
    materials = new Map<string, { cell: CellCoord; material: TerrainMaterial }>();
  for (const cell of cells) {
    if (!isCellCoord(cell)) return unchanged(world, "blocked");
    const material = read(cell);
    if (material === "unready") return unchanged(world, "waiting-chunks");
    if (
      material === "outside" ||
      material === TerrainMaterial.Bedrock ||
      protectedCell(world, access, cell)
    )
      return unchanged(world, "blocked");
    if (material !== TerrainMaterial.Air)
      materials.set(authority.claimId(cell), { cell, material });
  }
  if (!materials.size) return unchanged(world, "already-removed");
  const edits = authority.applyEdits(
    world.journal,
    [...materials.values()].map(({ cell }) => ({ cell, material: TerrainMaterial.Air })),
  );
  const claimed = new Set(world.resourceClaims),
    grants: ResourceGrant[] = [];
  for (const [id, { cell, material }] of materials) {
    // Placing ordinary terrain into an originally empty cell is not a source of
    // free collectible resources. Restoring a base cell never resets its claim.
    const kind = material === authority.sampleBase(cell) ? authority.classifyClaim(id) : null;
    if (kind !== null && !claimed.has(id)) {
      claimed.add(id);
      grants.push({ id, material: kind });
    }
  }
  return {
    world: { ...world, journal: edits.journal, resourceClaims: [...claimed].sort() },
    status: "removed",
    dirtyChunks: edits.dirtyChunks,
    changedCells: edits.changedCells,
    grants,
  };
}
export function applyHandTool(
  world: MiningWorld,
  access: MiningAccess,
  origin: MiningPosition,
  target: CellCoord,
  tool: MiningTool,
): MiningResult {
  if (
    !validPosition(origin) ||
    !isCellCoord(target) ||
    distanceSquared(origin, [target[0] + 0.5, target[1] + 0.5, target[2] + 0.5]) > HAND_REACH ** 2
  )
    return unchanged(world, "out-of-reach");
  const read = voxelReader(world, access);
  const center: MiningPosition = [target[0] + 0.5, target[1] + 0.5, target[2] + 0.5];
  // Grid traversal visits all nonzero-length intersected ray cells. Tied axis
  // crossings advance together so merely grazing a voxel edge isn't a blocker.
  const delta = center.map((value, axis) => value - origin[axis]);
  const current: [number, number, number] = [
    Math.floor(origin[0]),
    Math.floor(origin[1]),
    Math.floor(origin[2]),
  ];
  const direction = delta.map(Math.sign);
  const next = delta.map((d, axis) =>
    d === 0
      ? Infinity
      : ((direction[axis] > 0 ? current[axis] + 1 : current[axis]) - origin[axis]) / d,
  );
  const increment = delta.map((d) => (d === 0 ? Infinity : 1 / Math.abs(d)));
  for (let crossed = 0; current.some((v, axis) => v !== target[axis]); crossed++) {
    if (crossed > 3 * HAND_REACH + 3) return unchanged(world, "blocked");
    const value = read(current);
    if (value === "unready") return unchanged(world, "waiting-chunks");
    if (value !== TerrainMaterial.Air) return unchanged(world, "blocked");
    const t = Math.min(...next);
    if (t > 1) return unchanged(world, "blocked");
    for (let axis = 0; axis < 3; axis++)
      if (next[axis] === t) {
        current[axis] += direction[axis];
        next[axis] += increment[axis];
      }
  }
  const material = read(target);
  if (material === "unready") return unchanged(world, "waiting-chunks");
  if (
    material === "outside" ||
    material === TerrainMaterial.Bedrock ||
    protectedCell(world, access, target)
  )
    return unchanged(world, "blocked");
  if (material === TerrainMaterial.Air) return unchanged(world, "already-removed");
  const valid =
    tool === "shovel"
      ? material === TerrainMaterial.Soil || material === TerrainMaterial.Grass
      : tool === "pickaxe" &&
        (material === TerrainMaterial.Stone || material === TerrainMaterial.Gem);
  return valid ? removeCells(world, access, [target]) : unchanged(world, "wrong-tool");
}
/** The application resolves this descriptor from the authoritative object registry,
 * never from a caller-selected mesh. Its tombstone and grant commit together. */
export interface HarvestableTree {
  readonly entityId: string;
  readonly position: MiningPosition;
  readonly removed: boolean;
  readonly protected: boolean;
}
export function planTreeHarvest(
  world: MiningWorld,
  origin: MiningPosition,
  tree: HarvestableTree,
): {
  world: MiningWorld;
  status: MiningStatus;
  objectTombstone?: { entityId: string; kind: "removed" };
  grants: readonly ResourceGrant[];
} {
  if (
    !validPosition(origin) ||
    !validPosition(tree.position) ||
    distanceSquared(origin, tree.position) > HAND_REACH ** 2
  )
    return { world, status: "out-of-reach", grants: [] };
  if (tree.protected || !/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(tree.entityId))
    return { world, status: "blocked", grants: [] };
  if (tree.removed) return { world, status: "already-removed", grants: [] };
  const id = `tree.${tree.entityId}`,
    grants: ResourceGrant[] = world.resourceClaims.includes(id) ? [] : [{ id, material: "wood" }];
  return {
    world: {
      ...world,
      resourceClaims: [...world.resourceClaims, ...grants.map((grant) => grant.id)].sort(),
    },
    status: "removed",
    objectTombstone: { entityId: tree.entityId, kind: "removed" },
    grants,
  };
}
