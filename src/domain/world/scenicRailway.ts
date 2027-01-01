import type { WorldBounds } from "../model";
import { CHUNK_SIZE } from "../terrain";
import type { StarterSitePlan } from "./sitePlanGeometry";
import { REGIONAL_SITE_SIZE } from "./sitePlanGeometry";
import { boundsOverlap, roadBounds } from "./spatial";

import type { RailwayPoint, ScenicRailway } from "./types";
export const RAIL_SPANS = 10;
export const RAIL_RADIUS = 62;
export const RAIL_ARC = 1;
export const RAIL_HALF_WIDTH = 1.8;
export const TRAIN_OFFSETS = [0, 4.8, 9.6, 14.4] as const;
export const TRAIN_END_MARGIN = 2.7;
export const TRAIN_SPEED = 4;
const clearance = 3.4;

export function scenicRailway(
  plan: StarterSitePlan,
  surfaceHeight: (x: number, z: number) => number,
): ScenicRailway | null {
  const hub = plan.savedSites.find((site) => site.roleId === "hub");
  if (!hub) return null;
  const [hx, , hz] = hub.position;
  // Stay wholly inside the hub's starter-owned region so a future procedural
  // farm/road cannot appear under the viaduct. No new grades/reservations in
  // the terrain authority; these are read-model-only placement exclusions.
  const regionX = Math.floor(hx / REGIONAL_SITE_SIZE) * REGIONAL_SITE_SIZE;
  const regionZ = Math.floor(hz / REGIONAL_SITE_SIZE) * REGIONAL_SITE_SIZE;
  const blockers: readonly WorldBounds[] = [
    ...plan.sites.flatMap((site) => site.footprints),
    ...plan.roads.edges.map((edge) => roadBounds(edge.start, edge.end, edge.halfWidth)),
  ];
  let best: { score: number; railway: ScenicRailway } | undefined;
  for (const distance of [42, 60, 78, 96, 114, 132]) {
    for (let bearing = 0; bearing < 8; bearing++) {
      const azimuth = (bearing * Math.PI) / 4;
      const cx = hx + Math.cos(azimuth) * distance;
      const cz = hz + Math.sin(azimuth) * distance;
      for (let axis = 0; axis < 4; axis++) {
        const rotation = (axis * Math.PI) / 4;
        const c = Math.cos(rotation),
          s = Math.sin(rotation);
        const point = (fraction: number) => {
          const a = (fraction - 0.5) * RAIL_ARC;
          const x = RAIL_RADIUS * Math.sin(a),
            z = RAIL_RADIUS * (1 - Math.cos(a));
          return { x: cx + x * c - z * s, z: cz + x * s + z * c };
        };
        // Include the complete curved strip (not just midpoint tests) in a
        // conservative bounding box to keep both roads and player paths clear.
        const samples = Array.from({ length: RAIL_SPANS * 6 + 1 }, (_, i) =>
          point(i / (RAIL_SPANS * 6)),
        );
        const bounds = {
          minX: Math.min(...samples.map((p) => p.x)) - clearance,
          maxX: Math.max(...samples.map((p) => p.x)) + clearance,
          minZ: Math.min(...samples.map((p) => p.z)) - clearance,
          maxZ: Math.max(...samples.map((p) => p.z)) + clearance,
        };
        if (
          bounds.minX < regionX + 4 ||
          bounds.maxX > regionX + REGIONAL_SITE_SIZE - 4 ||
          bounds.minZ < regionZ + 4 ||
          bounds.maxZ > regionZ + REGIONAL_SITE_SIZE - 4 ||
          blockers.some((b) => boundsOverlap(b, bounds))
        )
          continue;
        const groundAt = (x: number, z: number) => surfaceHeight(Math.floor(x), Math.floor(z));
        // Sample actual ground over the track width at one metre intervals.
        const tops = samples.map(({ x, z }, i) => {
          const a = (i / (samples.length - 1) - 0.5) * RAIL_ARC + rotation;
          return Math.max(
            ...[-1.8, 0, 1.8].map((t) => groundAt(x - Math.sin(a) * t, z + Math.cos(a) * t)),
          );
        });
        if (tops.some((y) => !Number.isFinite(y))) continue;
        const first = tops[0],
          last = tops[tops.length - 1],
          max = Math.max(...tops);
        // Level/slightly graded railway with abutments reaching actual terrain;
        // reject routes whose approaches are airborne or cross mountainsides.
        if (Math.abs(first - last) > 4 || max - Math.min(first, last) > 4) continue;
        const startY = Math.max(first + 0.65, max + 0.4),
          endY = Math.max(last + 0.65, max + 0.4);
        const heightAt = (fraction: number) => startY + (endY - startY) * fraction;
        const gaps = tops.map((ground, i) => heightAt(i / (tops.length - 1)) - ground);
        const valley = Math.max(...gaps.slice(8, -8));
        if (valley < 2.8 || valley > 36) continue;
        const points = Array.from({ length: RAIL_SPANS + 1 }, (_, i) => {
          const fraction = i / RAIL_SPANS,
            p = point(fraction);
          return {
            ...p,
            y: heightAt(fraction),
            supportY: groundAt(p.x, p.z),
            ground: Math.min(
              ...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => groundAt(p.x + dx, p.z + dz))),
            ),
          };
        });
        const score =
          valley - Math.abs(startY - first) * 1.5 - Math.abs(endY - last) * 1.5 - distance * 0.015;
        if (!best || score > best.score)
          best = { score, railway: { points, center: { x: cx, y: heightAt(0.5), z: cz }, bounds } };
      }
    }
  }
  return best?.railway ?? null;
}

/** Session edit index contains chunk-column coordinates, not cells. Hide the
 * decorative bridge rather than claiming its sampled footings still exist. */
export function railwayTouchesEditedColumns(
  railway: ScenicRailway,
  editedColumns: ReadonlySet<string>,
): boolean {
  for (const id of editedColumns) {
    const [x, z] = id.split(",").map(Number);
    if (!Number.isInteger(x) || !Number.isInteger(z)) continue;
    const column = {
      minX: x * CHUNK_SIZE,
      maxX: (x + 1) * CHUNK_SIZE,
      minZ: z * CHUNK_SIZE,
      maxZ: (z + 1) * CHUNK_SIZE,
    };
    if (boundsOverlap(railway.bounds, column)) return true;
  }
  return false;
}

function segmentLength(a: RailwayPoint, b: RailwayPoint) {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}
export function railwayLength(railway: ScenicRailway): number {
  return railway.points
    .slice(1)
    .reduce((sum, p, i) => sum + segmentLength(railway.points[i], p), 0);
}
export function railwayPose(railway: ScenicRailway, distance: number) {
  let remaining = Math.min(railwayLength(railway), Math.max(0, distance));
  for (let i = 1; i < railway.points.length; i++) {
    const a = railway.points[i - 1],
      b = railway.points[i],
      length = segmentLength(a, b);
    if (remaining <= length || i === railway.points.length - 1) {
      const f = remaining / length;
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        z: a.z + (b.z - a.z) * f,
        yaw: Math.atan2(b.x - a.x, b.z - a.z),
        pitch: -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)),
      };
    }
    remaining -= length;
  }
  throw Error("Railway has no segments");
}
/** A steam engine can run backwards; retained consist travels a continuous
 * shuttle with eased stops, never teleporting or turning its carriages. */
export function trainDistance(railway: ScenicRailway, time: number) {
  const min = TRAIN_OFFSETS[TRAIN_OFFSETS.length - 1] + TRAIN_END_MARGIN;
  const span = railwayLength(railway) - TRAIN_END_MARGIN - min;
  const phase = (time * TRAIN_SPEED) / span;
  const progress = (1 - Math.cos(phase * Math.PI)) / 2;
  return min + span * progress;
}

/** Animation time moves only while the scenic scene is enabled and unpaused. */
export function railwayClock(time: number, delta: number, paused: boolean): number {
  return paused || !Number.isFinite(delta) ? time : time + Math.min(Math.max(0, delta), 0.12);
}
