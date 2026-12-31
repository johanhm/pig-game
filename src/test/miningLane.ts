import type { BootstrappedWorld } from "../application/proceduralBootstrap";
import type { CoordinateTuple } from "../domain/world/types";
import { TerrainMaterial, type CellCoord } from "../domain/terrain";
import { DRILL_SUPPORT_HEIGHT } from "../domain/mining";
import type { MiningFacility } from "../application/miningWorldController";

/** Select a real grading/terrain patch in the fixture, never alter the base
 * generator or grant synthetic resources. Production supplies generated dock. */
export function chooseMiningLane(world: BootstrappedWorld): {
  facility: MiningFacility;
  handTarget: CellCoord;
  buildTarget: CellCoord;
} {
  const hub = world.plan?.sites.find((site) => site.record.roleId === "hub");
  const cx = Math.floor(hub?.record.position[0] ?? 0),
    cz = Math.floor(hub?.record.position[2] ?? 0);
  const a = world.authority;
  for (let d = 0; d <= 48; d++)
    for (let dx = -d; dx <= d; dx++)
      for (let dz = -d; dz <= d; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
        const x = cx + dx,
          z = cz + dz,
          y = a.surfaceHeight(x, z);
        let flat = true;
        for (let i = -3; i <= 7 && flat; i++)
          for (let j = -4; j <= 12; j++) {
            if (a.surfaceHeight(x + i, z + j) !== y) {
              flat = false;
              break;
            }
          }
        if (!flat) continue;
        // Confirm real solid surface at dock, lane, standoff and hand/build target;
        // no fabricated fill or resource grant.
        for (let i = -3; i <= 7 && flat; i++)
          for (let j = -4; j <= 12; j++) {
            if (
              a.sampleBase([x + i, y - 1, z + j]) !== TerrainMaterial.Grass &&
              a.sampleBase([x + i, y - 1, z + j]) !== TerrainMaterial.Soil
            ) {
              flat = false;
              break;
            }
          }
        if (!flat) continue;
        const center: CoordinateTuple = [x + 0.5, y + DRILL_SUPPORT_HEIGHT, z + 0.5],
          standoff: CoordinateTuple = [x + 4.5, y, z + 0.5];
        return {
          facility: { center, heading: [0, 0, 1], standoff },
          handTarget: [x + 5, y - 1, z + 1],
          buildTarget: [x + 6, y, z + 1],
        };
      }
  throw Error("No suitable actual V4 terrain lane");
}
