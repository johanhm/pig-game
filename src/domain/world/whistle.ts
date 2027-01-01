import type { Vector3Like } from "../model";
import type { VolvoGroundPose } from "./volvoSurface";

export type WhistleTarget = "car" | "rocket";
export const horizontalDistance = (a: Vector3Like, b: Vector3Like) =>
  Math.hypot(a.x - b.x, a.z - b.z);
/** Nearest first, bounded local search. No candidate can land on the player. */
export function whistleSites(
  player: Vector3Like,
): readonly { position: Vector3Like; yaw: number }[] {
  const sites: { position: Vector3Like; yaw: number }[] = [];
  for (const radius of [5, 6, 8, 10, 12])
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      sites.push({
        position: {
          x: player.x + Math.sin(a) * radius,
          y: player.y,
          z: player.z + Math.cos(a) * radius,
        },
        yaw: a + Math.PI,
      });
    }
  return sites;
}
/** Whole route validated at most 0.3 game units per step; no missed terrain cells. */
export function whistleCarRoute(
  from: VolvoGroundPose,
  target: Vector3Like,
  solve: (position: Vector3Like, yaw: number, previous: VolvoGroundPose) => VolvoGroundPose | null,
): readonly VolvoGroundPose[] | null {
  const distance = horizontalDistance(from.position, target);
  if (!Number.isFinite(distance) || distance > 30 || distance < 0.1) return null;
  const steps = Math.ceil(distance / 0.28);
  const yaw = Math.atan2(target.x - from.position.x, target.z - from.position.z);
  const path = [from];
  const turn = Math.atan2(Math.sin(yaw - from.yaw), Math.cos(yaw - from.yaw));
  const turnSteps = Math.ceil(Math.abs(turn) / 0.18);
  for (let i = 1; i <= turnSteps; i++) {
    const prior = path[path.length - 1]!;
    const pose = solve(from.position, from.yaw + (turn * i) / turnSteps, prior);
    if (!pose) return null;
    path.push(pose);
  }
  for (let i = 1; i <= steps; i++) {
    const previous = path[path.length - 1]!;
    const next = solve(
      {
        x: from.position.x + ((target.x - from.position.x) * i) / steps,
        y: previous.position.y,
        z: from.position.z + ((target.z - from.position.z) * i) / steps,
      },
      yaw,
      previous,
    );
    if (!next) return null;
    path.push(next);
  }
  return path;
}
/** Fictional airborne visual only, no real aerospace model. */
export function whistleRocketFrame(
  start: Vector3Like,
  end: Vector3Like,
  time: number,
  highY: number,
): Vector3Like {
  const t = Math.max(0, Math.min(1, time));
  if (t === 1) return end;
  if (t < 0.2) return { ...start, y: start.y + ((highY - start.y) * t) / 0.2 };
  if (t > 0.8) return { ...end, y: highY + ((end.y - highY) * (t - 0.8)) / 0.2 };
  const u = (t - 0.2) / 0.6;
  return { x: start.x + (end.x - start.x) * u, y: highY, z: start.z + (end.z - start.z) * u };
}
