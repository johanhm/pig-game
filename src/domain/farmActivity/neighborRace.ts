import type { Vector3Like } from "../model";
import type { TimeTrialRoute, TimeTrialState } from "./timeTrial";

/** Fixed, friendly benchmark laps. Racers are replay ghosts, not colliders;
 * the player independently drives and must clear each ordered gate. */
export const neighborRaceRivals = [
  { id: "kvallsviken", finishMs: 34000 },
  { id: "granbacka", finishMs: 39000 },
  { id: "tulpanfarmen", finishMs: 44000 },
] as const;
export type NeighborRaceRivalId = (typeof neighborRaceRivals)[number]["id"];
export const neighborRaceWinningTime = Math.min(
  ...neighborRaceRivals.map((rival) => rival.finishMs),
);
export function validWinningRaceMs(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= neighborRaceWinningTime
  );
}
export function neighborRaceWon(race: TimeTrialState | null) {
  return (
    !!race &&
    race.competition === true &&
    race.phase === "finished" &&
    validWinningRaceMs(race.elapsedMs)
  );
}
export function neighborRacePlacement(race: TimeTrialState): number | null {
  if (race.competition !== true || race.phase !== "finished") return null;
  return 1 + neighborRaceRivals.filter((rival) => rival.finishMs < race.elapsedMs).length;
}
export interface RivalPose {
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly speed: number;
  readonly distance: number;
  readonly finished: boolean;
}
/** Pace ghosts follow the same real checkpoint centres. A replay ghost may
 * overlap the player, never push or block their independently accepted pose. */
export function rivalPose(route: TimeTrialRoute, elapsedMs: number, finishMs: number): RivalPose {
  const waypoints = [route.start.center, ...route.checkpoints.map((c) => c.center)];
  const legs = waypoints.slice(1).map((b, i) => {
    const a = waypoints[i]!;
    return { a, b, length: Math.hypot(b.x - a.x, b.z - a.z) };
  });
  const total = legs.reduce((n, leg) => n + leg.length, 0);
  const fraction = Math.min(1, Math.max(0, elapsedMs / finishMs));
  const traveled = total * fraction;
  let left = traveled;
  for (const [i, leg] of legs.entries()) {
    if (left <= leg.length || i === legs.length - 1) {
      const t = leg.length ? Math.min(1, left / leg.length) : 0;
      return {
        position: {
          x: leg.a.x + (leg.b.x - leg.a.x) * t,
          y: leg.a.y + (leg.b.y - leg.a.y) * t,
          z: leg.a.z + (leg.b.z - leg.a.z) * t,
        },
        yaw: Math.atan2(leg.b.x - leg.a.x, leg.b.z - leg.a.z),
        speed: fraction === 1 ? 0 : total / (finishMs / 1000),
        distance: traveled,
        finished: fraction === 1,
      };
    }
    left -= leg.length;
  }
  return { position: route.start.center, yaw: 0, speed: 0, distance: 0, finished: false };
}
