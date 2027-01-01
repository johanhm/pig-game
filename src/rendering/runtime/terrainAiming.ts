import {
  HAND_REACH,
  handToolStatus,
  playerSupportCell,
  type MiningTool,
} from "../../domain/mining";
import { TerrainMaterial, type CellCoord } from "../../domain/terrain";
import type { TerrainAuthority } from "../../domain/world/terrainAuthority";
import type { TerrainReader } from "../../domain/world/terrainCollision";
import type { CoordinateTuple } from "../../domain/world/types";
import type { MiningHandTargetAccess } from "../../domain/world/miningRuntimePort";

export function eye(feet: CoordinateTuple): CoordinateTuple {
  return [feet[0], feet[1] + 1.08, feet[2]];
}
export function aimedCell(
  read: TerrainReader,
  feet: CoordinateTuple,
  heading: CoordinateTuple,
  authority: TerrainAuthority,
  protectedIds: ReadonlySet<string>,
  tool: MiningTool,
  access?: MiningHandTargetAccess | null,
): CellCoord | null {
  if (access === null) return null;
  const origin = eye(feet);
  const candidates: { cell: CellCoord; score: number }[] = [];
  const radius = Math.ceil(HAND_REACH);
  for (let x = Math.floor(origin[0]) - radius; x <= Math.floor(origin[0]) + radius; x++)
    for (let z = Math.floor(origin[2]) - radius; z <= Math.floor(origin[2]) + radius; z++)
      for (let y = Math.floor(origin[1]) - radius; y <= Math.floor(origin[1]) + radius; y++) {
        const dx = x + 0.5 - origin[0],
          dz = z + 0.5 - origin[2];
        const dy = y + 0.5 - origin[1],
          distance = Math.hypot(dx, dy, dz);
        // Keep the automatically selected hole away from the avatar's support.
        if (distance > HAND_REACH || playerSupportCell([x, y, z], feet)) continue;
        const material = read([x, y, z]);
        if (
          tool === "shovel"
            ? material !== TerrainMaterial.Grass && material !== TerrainMaterial.Soil
            : material !== TerrainMaterial.Stone && material !== TerrainMaterial.Gem
        )
          continue;
        const horizontalDistance = Math.hypot(dx, dz);
        const alignment =
          horizontalDistance > 0.001 ? (dx * heading[0] + dz * heading[2]) / horizontalDistance : 0;
        candidates.push({ cell: [x, y, z], score: distance - alignment * 1.4 });
      }
  candidates.sort((a, b) => a.score - b.score);
  return (
    candidates.find(
      ({ cell }) =>
        handToolStatus(
          (cell) => (access?.blockedCell(cell) ? "outside" : read(cell)),
          (target) =>
            access?.protectedCell(target) ||
            playerSupportCell(target, feet) ||
            protectedIds.has(authority.claimId(target)),
          origin,
          cell,
          tool,
        ) === "removed",
    )?.cell ?? null
  );
}

export function validDigTarget(
  read: TerrainReader,
  feet: CoordinateTuple,
  cell: CellCoord,
  authority: TerrainAuthority,
  protectedIds: ReadonlySet<string>,
  tool: MiningTool,
  access?: MiningHandTargetAccess | null,
): boolean {
  if (access === null) return false;
  return (
    handToolStatus(
      (cell) => (access?.blockedCell(cell) ? "outside" : read(cell)),
      (target) =>
        access?.protectedCell(target) ||
        playerSupportCell(target, feet) ||
        protectedIds.has(authority.claimId(target)),
      eye(feet),
      cell,
      tool,
    ) === "removed"
  );
}
/** Bounded display refresh; explicit interaction bypasses the cache. */
export class TerrainAimCache {
  private at = -Infinity;
  private tool: MiningTool | null = null;
  private cell: CellCoord | null = null;
  private revision = -1;
  get(
    now: number,
    tool: MiningTool,
    compute: () => CellCoord | null,
    force = false,
    revision = -1,
  ): CellCoord | null {
    if (
      force ||
      this.tool !== tool ||
      this.revision !== revision ||
      now < this.at ||
      now - this.at >= 0.1
    ) {
      this.revision = revision;
      this.at = now;
      this.tool = tool;
      this.cell = compute();
    }
    return this.cell;
  }
  clear(): null {
    this.at = -Infinity;
    this.tool = null;
    this.revision = -1;
    this.cell = null;
    return null;
  }
}
