import type { Vector3Like } from "../model";
import type { FarmZone, TractorObservation } from "./tow";
export interface TimeTrialCheckpoint extends FarmZone {
  readonly id: string;
}
export interface TimeTrialRoute {
  readonly id: string;
  readonly start: FarmZone;
  readonly checkpoints: readonly TimeTrialCheckpoint[];
}
export interface TimeTrialState {
  readonly routeId: string;
  readonly vehicleId: string;
  readonly phase: "running" | "finished" | "cancelled";
  readonly elapsedMs: number;
  readonly cleared: number;
  readonly previous: Vector3Like;
  readonly competition?: true;
}
const validPos = (p: Vector3Like) => [p.x, p.y, p.z].every(Number.isFinite);
const validZone = (z: FarmZone) => validPos(z.center) && Number.isFinite(z.radius) && z.radius > 0;
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Checkpoint IDs may not repeat; physical finish can be back at the start. */
export function validateTimeTrial(route: TimeTrialRoute): boolean {
  return (
    !!route.id &&
    validZone(route.start) &&
    route.checkpoints.length >= 2 &&
    route.checkpoints.length <= 64 &&
    route.checkpoints.every((c) => !!c.id && validZone(c)) &&
    new Set(route.checkpoints.map((c) => c.id)).size === route.checkpoints.length &&
    route.checkpoints.every((gate, i) => {
      const previous = i === 0 ? route.start : route.checkpoints[i - 1];
      return distance(gate.center, previous.center) > gate.radius + previous.radius;
    })
  );
}
export function beginTimeTrial(
  route: TimeTrialRoute,
  vehicle: TractorObservation,
  competition = false,
): TimeTrialState | null {
  if (
    !validateTimeTrial(route) ||
    !vehicle.occupied ||
    !vehicle.id ||
    !validPos(vehicle.pose.position) ||
    distance(vehicle.pose.position, route.start.center) > route.start.radius
  )
    return null;
  return {
    routeId: route.id,
    vehicleId: vehicle.id,
    phase: "running",
    elapsedMs: 0,
    cleared: 0,
    previous: { ...vehicle.pose.position },
    ...(competition ? { competition: true as const } : {}),
  };
}
function crossed(a: Vector3Like, b: Vector3Like, zone: FarmZone) {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
    length = d.x * d.x + d.y * d.y + d.z * d.z;
  const t = length
    ? Math.max(
        0,
        Math.min(
          1,
          ((zone.center.x - a.x) * d.x +
            (zone.center.y - a.y) * d.y +
            (zone.center.z - a.z) * d.z) /
            length,
        ),
      )
    : 0;
  return (
    distance({ x: a.x + d.x * t, y: a.y + d.y * t, z: a.z + d.z * t }, zone.center) <= zone.radius
  );
}
/** Caller passes accepted arcade vehicle samples, not guessed positions. Reject teleports;
 * count only the next ordered gate. Timer uses bounded active simulation milliseconds. */
export function advanceTimeTrial(
  state: TimeTrialState,
  route: TimeTrialRoute,
  vehicle: TractorObservation,
  elapsedSeconds: number,
): TimeTrialState {
  if (state.phase !== "running" || state.routeId !== route.id || !validateTimeTrial(route))
    return state;
  if (
    !vehicle.occupied ||
    state.vehicleId !== vehicle.id ||
    !validPos(vehicle.pose.position) ||
    distance(state.previous, vehicle.pose.position) > 3
  )
    return { ...state, phase: "cancelled" };
  const delta = Number.isFinite(elapsedSeconds) ? Math.min(0.1, Math.max(0, elapsedSeconds)) : 0;
  if (!delta) return state;
  const gate = route.checkpoints[state.cleared];
  if (!gate) return { ...state, phase: "cancelled" };
  const cleared = state.cleared + Number(crossed(state.previous, vehicle.pose.position, gate));
  return {
    ...state,
    elapsedMs: state.elapsedMs + delta * 1000,
    cleared,
    previous: { ...vehicle.pose.position },
    phase: cleared === route.checkpoints.length ? "finished" : "running",
  };
}
