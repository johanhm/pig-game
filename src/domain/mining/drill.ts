import { isCellCoord, MAX_EDIT_CELLS, TerrainMaterial } from "../terrain";
import {
  AVATAR_BODY_RADIUS,
  checkOccupancy,
  clear,
  distanceSquared,
  DRILL_BODY_RADIUS,
  groundStatus,
  MOVEMENT_STEP,
  normalizeDirection,
  offset,
  sweptCells,
  validPosition,
  voxelReader,
  miningAuthority,
} from "./occupancy";
import {
  drillGroundStatus,
  drillHalfHeight,
  drillSweptCells,
  settleDrillOnGround,
  stepDrillOverBump,
} from "./drillHull";
import { protectedCell, removeCells } from "./resources";
import type {
  DrillInput,
  DrillResult,
  DrillState,
  DrillStatus,
  MiningAccess,
  MiningPosition,
  MiningWorld,
} from "./types";
export const MAX_FALL_TICKS = 48;
const BOARD_REACH = 5;
export function createDrillState(
  position: MiningPosition,
  direction: MiningPosition = [0, 0, 1],
): DrillState {
  const heading = normalizeDirection(direction);
  if (!validPosition(position) || !heading)
    throw new RangeError("Invalid toy drill position or heading");
  return {
    position: [...position],
    heading,
    recallAnchor: [...position],
    recallHeading: heading,
    mode: "parked",
    fallTicks: 0,
    occupied: false,
  };
}
/** External save boundary: validate finite body pose, normalized heading and
 * coherent mode without changing a valid serialized pose. Collision/readiness is
 * checked independently before resuming movement in the loaded world. */
export function decodeDrillState(value: unknown): DrillState | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  function tuple(raw: unknown): MiningPosition | null {
    if (
      !Array.isArray(raw) ||
      raw.length !== 3 ||
      ![raw[0], raw[1], raw[2]].every((v: unknown) => typeof v === "number" && Number.isFinite(v))
    )
      return null;
    return [raw[0] as number, raw[1] as number, raw[2] as number];
  }
  const position = tuple(record.position),
    heading = tuple(record.heading),
    recallAnchor = tuple(record.recallAnchor),
    recallHeading = tuple(record.recallHeading);
  const { mode, fallTicks, occupied } = record;
  if (
    !position ||
    !recallAnchor ||
    !heading ||
    !recallHeading ||
    Math.abs(Math.hypot(...recallHeading) - 1) > 1e-8 ||
    !validPosition(position) ||
    !validPosition(recallAnchor) ||
    Math.abs(Math.hypot(...heading) - 1) > 1e-8 ||
    typeof occupied !== "boolean" ||
    typeof fallTicks !== "number" ||
    !Number.isInteger(fallTicks) ||
    fallTicks < 0 ||
    fallTicks > MAX_FALL_TICKS
  )
    return null;
  if (mode !== "parked" && mode !== "driving" && mode !== "falling") return null;
  if ((mode === "parked") === occupied || (mode === "falling") !== fallTicks > 0) return null;
  return { position, heading, recallAnchor, recallHeading, mode, fallTicks, occupied };
}
function result(state: DrillState, world: MiningWorld, status: DrillStatus): DrillResult {
  return { state, world, status, dirtyChunks: [], grants: [], changedCells: [] };
}
function bodyClear(world: MiningWorld, access: MiningAccess, state: DrillState): boolean {
  return clear(
    checkOccupancy(
      voxelReader(world, access),
      drillSweptCells(state.position, state.position, state.heading),
    ),
  );
}
/** Reserve these authored recovery cells against hand/drill edits in the adapter.
 * Do not silently restore a user's modifications during recall. */
export function recallProtection(world: MiningWorld, state: DrillState): ReadonlySet<string> {
  const anchor = state.recallAnchor,
    below = offset(anchor, [0, -1, 0], MOVEMENT_STEP);
  if (!validPosition(below)) throw new RangeError("Invalid recall anchor");
  const authority = miningAuthority(world);
  return new Set(
    drillSweptCells(anchor, below, state.recallHeading)
      .filter(isCellCoord)
      .map((cell) => authority.claimId(cell)),
  );
}
export function boardDrill(
  world: MiningWorld,
  access: MiningAccess,
  state: DrillState,
  playerPosition: MiningPosition,
): DrillResult {
  if (
    state.occupied ||
    !validPosition(playerPosition) ||
    distanceSquared(playerPosition, state.position) > BOARD_REACH ** 2
  )
    return result(state, world, "blocked");
  const read = voxelReader(world, access),
    occupancy = checkOccupancy(
      read,
      drillSweptCells(state.position, state.position, state.heading),
    );
  if (occupancy.unready) return result(state, world, "waiting-chunks");
  if (!clear(occupancy)) return result(state, world, "blocked");
  const ground = drillGroundStatus(read, state.position, state.heading);
  if (ground === "unready") return result(state, world, "waiting-chunks");
  if (ground !== "supported") return result(state, world, "blocked");
  return result({ ...state, occupied: true, mode: "driving" }, world, "boarded");
}
/** Prefer originally reserved recall anchor; never teleport into unknown or solid terrain.
 * If the anchor changed, search a small deterministic neighboring area, then request
 * explicit recovery instead of deleting terrain or builds. Caller streams anchor first. */
export function recallDrill(
  world: MiningWorld,
  access: MiningAccess,
  state: DrillState,
): DrillResult {
  const read = voxelReader(world, access);
  const candidates: MiningPosition[] = [state.recallAnchor];
  for (const dy of [0, 1, -1, 2, -2])
    for (const direction of [
      [4, dy, 0],
      [-4, dy, 0],
      [0, dy, 4],
      [0, dy, -4],
    ] as const)
      candidates.push(offset(state.recallAnchor, direction));
  let waiting = false;
  for (const position of candidates) {
    if (!validPosition(position)) continue;
    const occupancy = checkOccupancy(
      read,
      drillSweptCells(position, position, state.recallHeading),
    );
    const ground = clear(occupancy)
      ? drillGroundStatus(read, position, state.recallHeading)
      : "unsupported";
    if (occupancy.unready || ground === "unready") waiting = true;
    if (clear(occupancy) && ground === "supported")
      return result(
        {
          ...state,
          position,
          heading: state.recallHeading,
          mode: state.occupied ? "driving" : "parked",
          fallTicks: 0,
        },
        world,
        "recalled",
      );
  }
  return result(state, world, waiting ? "waiting-chunks" : "no-safe-exit");
}
export function exitDrill(
  world: MiningWorld,
  access: MiningAccess,
  state: DrillState,
): DrillResult {
  if (!state.occupied) return result(state, world, "parked");
  const read = voxelReader(world, access);
  let waiting = false;
  // Player exits on a supported location around the toy, not into its body.
  const base = AVATAR_BODY_RADIUS - drillHalfHeight(state.heading);
  for (const dy of [base, base + 1, base - 1, base + 2, base - 2])
    for (const direction of [
      [4, dy, 0],
      [-4, dy, 0],
      [0, dy, 4],
      [0, dy, -4],
    ] as const) {
      const position = offset(state.position, direction);
      if (
        !validPosition(position) ||
        distanceSquared(position, state.position) < (DRILL_BODY_RADIUS + AVATAR_BODY_RADIUS) ** 2
      )
        continue;
      const occupancy = checkOccupancy(read, sweptCells(position, position, AVATAR_BODY_RADIUS));
      const ground = clear(occupancy)
        ? groundStatus(read, position, AVATAR_BODY_RADIUS)
        : "unsupported";
      if (occupancy.unready || ground === "unready") waiting = true;
      if (clear(occupancy) && ground === "supported") {
        const accepted = access.acceptExit?.(position) ?? "safe";
        if (accepted === "unready") waiting = true;
        if (accepted !== "safe") continue;
        return {
          ...result({ ...state, occupied: false, mode: "parked", fallTicks: 0 }, world, "exited"),
          exitPosition: position,
        };
      }
    }
  return result(state, world, waiting ? "waiting-chunks" : "no-safe-exit");
}
/** One fixed arcade tick, not wall-clock physics. Swept occupancy is authoritative.
 * Excavation is deliberately a separate result: the toy does NOT move on an
 * excavating tick. Apply journal+claims atomically, remesh/refresh readiness, then
 * tick again. Thus an uncommitted hole can never authorize movement. */
export function stepDrill(
  world: MiningWorld,
  access: MiningAccess,
  state: DrillState,
  input: DrillInput,
): DrillResult {
  if (!state.occupied) return result(state, world, "parked");
  const direction = normalizeDirection(input.direction);
  if (
    !direction ||
    ![-1, 0, 1].includes(input.throttle) ||
    typeof input.dig !== "boolean" ||
    !validPosition(state.position)
  )
    return result(state, world, "blocked");
  const read = voxelReader(world, access),
    starting = checkOccupancy(read, drillSweptCells(state.position, state.position, state.heading));
  if (starting.unready) return result(state, world, "waiting-chunks");
  if (!clear(starting)) return result(state, world, "blocked");
  const ground = drillGroundStatus(read, state.position, state.heading);
  if (ground === "unready") return result(state, world, "waiting-chunks");
  if (ground === "unsupported") {
    if (state.fallTicks >= MAX_FALL_TICKS) return recallDrill(world, access, state);
    const position = offset(state.position, [0, -1, 0], MOVEMENT_STEP);
    if (!validPosition(position)) return recallDrill(world, access, state);
    // A turn whilst falling is optional; never force an obstructed orientation.
    const turned = checkOccupancy(
      read,
      drillSweptCells(state.position, position, state.heading, direction),
    );
    const heading = clear(turned) ? direction : state.heading;
    const occupancy =
      heading === direction
        ? turned
        : checkOccupancy(read, drillSweptCells(state.position, position, state.heading));
    if (occupancy.unready) return result(state, world, "waiting-chunks");
    if (!clear(occupancy)) return recallDrill(world, access, state);
    return result(
      { ...state, position, heading, mode: "falling", fallTicks: state.fallTicks + 1 },
      world,
      "falling",
    );
  }
  if (state.mode === "falling") {
    const position = settleDrillOnGround(read, state.position, state.heading);
    return position
      ? result({ ...state, position, mode: "driving", fallTicks: 0 }, world, "landed")
      : result(state, world, "waiting-chunks");
  }
  const position = offset(state.position, direction, MOVEMENT_STEP * input.throttle);
  if (!validPosition(position)) return result(state, world, "blocked");
  const occupancy = checkOccupancy(
    read,
    drillSweptCells(state.position, position, state.heading, direction),
  );
  if (occupancy.unready) return result(state, world, "waiting-chunks");
  if (occupancy.outside) return result(state, world, "blocked");
  if (clear(occupancy))
    return result(
      { ...state, heading: direction, position, mode: "driving", fallTicks: 0 },
      world,
      input.throttle === 0 ? "parked" : "moved",
    );
  // Ordinary driving is not mining: climb a one-voxel step using proven
  // swept clearance. Vertical aim or active excavation retains the original
  // explicit cut-before-motion behavior and protected-cell checks.
  if (
    !input.dig &&
    input.throttle !== 0 &&
    Math.abs(state.heading[1]) < 0.01 &&
    Math.abs(direction[1]) < 0.01
  ) {
    const climb = stepDrillOverBump(read, state.position, position, state.heading, direction);
    if (climb.status === "moved")
      return result(
        { ...state, heading: direction, position: climb.position, mode: "driving", fallTicks: 0 },
        world,
        "moved",
      );
    if (climb.status === "waiting-chunks") return result(state, world, "waiting-chunks");
  }
  if (
    !input.dig ||
    input.throttle <= 0 ||
    occupancy.solids.some(
      ({ cell, material }) =>
        material === TerrainMaterial.Bedrock || protectedCell(world, access, cell),
    )
  )
    return result(state, world, "blocked");
  // Stable sweep order + explicit cap; further blocking cells are handled on the
  // next ready tick, never while the toy is moving into unfinished edits.
  const mined = removeCells(
    world,
    access,
    occupancy.solids.slice(0, MAX_EDIT_CELLS).map(({ cell }) => cell),
  );
  if (mined.status !== "removed")
    return result(state, world, mined.status === "waiting-chunks" ? "waiting-chunks" : "blocked");
  return {
    state,
    world: mined.world,
    status: "excavating",
    dirtyChunks: mined.dirtyChunks,
    grants: mined.grants,
    changedCells: mined.changedCells,
  };
}
export function isDrillBodyClear(
  world: MiningWorld,
  access: MiningAccess,
  state: DrillState,
): boolean {
  return bodyClear(world, access, state);
}
