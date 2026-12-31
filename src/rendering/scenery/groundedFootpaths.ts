import { TerrainMaterial } from "../../domain/terrain";
import type { TerrainReader } from "../../domain/world/terrainCollision";
import type { WorldFootpath } from "../../domain/world/types";
export interface GroundedPathCell {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly surface: WorldFootpath["surface"];
}
/** Render only actual supported voxel tops, including stepped grade. No
 * interpolated slab bridges unknown terrain, cliff, or excavated cell. */
export function groundedFootpathCells(
  paths: readonly WorldFootpath[],
  read: TerrainReader,
  roadCells: readonly { x: number; z: number }[],
): GroundedPathCell[] {
  const blocked = new Set(roadCells.map((c) => `${c.x},${c.z}`));
  const cells = new Map<string, GroundedPathCell>();
  for (const path of paths) {
    const { start, end, width, surface } = path;
    const dx = end.x - start.x,
      dz = end.z - start.z,
      len = dx * dx + dz * dz;
    if (
      !Number.isFinite(len) ||
      !Number.isFinite(width) ||
      len < 0.0001 ||
      width <= 0 ||
      width > 12 ||
      len > 40000
    )
      continue;
    const half = width / 2 + 0.12;
    const minX = Math.floor(Math.min(start.x, end.x) - half),
      maxX = Math.ceil(Math.max(start.x, end.x) + half),
      minZ = Math.floor(Math.min(start.z, end.z) - half),
      maxZ = Math.ceil(Math.max(start.z, end.z) + half);
    if ((maxX - minX + 1) * (maxZ - minZ + 1) > 20000) continue;
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const key = `${x},${z}`;
        if (blocked.has(key) || cells.has(key)) continue;
        const t = Math.max(
          0,
          Math.min(1, ((x + 0.5 - start.x) * dx + (z + 0.5 - start.z) * dz) / len),
        );
        if (Math.hypot(x + 0.5 - (start.x + t * dx), z + 0.5 - (start.z + t * dz)) > half) continue;
        const expected = Math.round(start.y + (end.y - start.y) * t);
        for (const y of [expected, expected + 1, expected - 1]) {
          const floor = read([x, y - 1, z]);
          if (
            typeof floor !== "number" ||
            floor === TerrainMaterial.Air ||
            read([x, y, z]) !== TerrainMaterial.Air
          )
            continue;
          cells.set(key, { x, y, z, surface });
          break;
        }
      }
  }
  return [...cells.values()];
}
