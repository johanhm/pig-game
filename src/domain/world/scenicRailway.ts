import type { Vector3Like, WorldBounds } from "../model";
import { CHUNK_SIZE } from "../terrain";
import type { StarterSitePlan } from "./sitePlanGeometry";
import { REGIONAL_SITE_SIZE } from "./sitePlanGeometry";
import { boundsOverlap, roadBounds } from "./spatial";
import type { RailwayLake, RailwayPoint, RailwayStation, ScenicRailway } from "./types";

export const RAIL_SPANS = 32;
export const RAIL_HALF_WIDTH = 1.8;
export const TRAIN_OFFSETS = [0, 4.8, 9.6, 14.4] as const;
export const TRAIN_SPEED = 4;
const STATION_DWELL = 5;
const STATION_APPROACH = 8;
const clearance = 10;

function segmentLength(a: RailwayPoint, b: RailwayPoint) {
  return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
}
function distanceToTrack(p: Pick<Vector3Like, "x" | "z">, points: readonly RailwayPoint[]) {
  let nearest = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const x = b.x - a.x,
      z = b.z - a.z;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z)));
    nearest = Math.min(nearest, Math.hypot(p.x - (a.x + x * t), p.z - (a.z + z * t)));
  }
  return nearest;
}

/** A water-filled scenic hollow. Water is rendered only over sampled low
 * columns; a small shoreline berm follows the actual ground at exposed edges.
 * This deliberately never changes the collision/terrain authority. */
function makeLake(
  points: readonly RailwayPoint[],
  index: number,
  groundAt: (x: number, z: number) => number,
  bounds: WorldBounds,
): RailwayLake {
  const p = points[index];
  const cx = Math.floor(p.x),
    cz = Math.floor(p.z);
  const midX = points.slice(0, -1).reduce((sum, q) => sum + q.x, 0) / (points.length - 1);
  const midZ = points.slice(0, -1).reduce((sum, q) => sum + q.z, 0) / (points.length - 1);
  const inward = Math.hypot(midX - p.x, midZ - p.z);
  const lakeX = p.x + ((midX - p.x) / inward) * 3.2;
  const lakeZ = p.z + ((midZ - p.z) / inward) * 3.2;
  const candidates: { x: number; z: number; ground: number }[] = [];
  for (let x = Math.floor(lakeX) - 14; x <= lakeX + 14; x++)
    for (let z = Math.floor(lakeZ) - 12; z <= lakeZ + 12; z++) {
      if (
        Math.hypot((x + 0.5 - lakeX) / 13, (z + 0.5 - lakeZ) / 10.5) > 1 ||
        x < bounds.minX + 1 ||
        x >= bounds.maxX - 1 ||
        z < bounds.minZ + 1 ||
        z >= bounds.maxZ - 1
      )
        continue;
      candidates.push({ x, z, ground: groundAt(x, z) });
    }
  // Choose water high enough to form a connected patch under the rails,
  // but preserve natural elevated banks and provide real viaduct clearance.
  const sorted = candidates.map((c) => c.ground).sort((a, b) => a - b);
  const waterY = Math.min(
    p.y - 5.3,
    Math.max(
      p.supportY + 0.18,
      Math.min(p.supportY + 1.05, sorted[Math.floor(sorted.length * 0.68)] + 0.12),
    ),
  );
  const flooded = new Map(
    candidates.filter((c) => c.ground < waterY - 0.025).map((c) => [`${c.x},${c.z}`, c]),
  );
  // Retain only the component below the bridge, not separate puddles.
  const start =
    flooded.get(`${cx},${cz}`) ??
    [...flooded.values()].sort(
      (a, b) => Math.hypot(a.x - cx, a.z - cz) - Math.hypot(b.x - cx, b.z - cz),
    )[0];
  const cells: typeof candidates = [],
    visited = new Set<string>();
  if (start) {
    const pending = [start];
    visited.add(`${start.x},${start.z}`);
    for (let i = 0; i < pending.length; i++) {
      const c = pending[i];
      cells.push(c);
      for (const [dx, dz] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        const key = `${c.x + dx},${c.z + dz}`,
          next = flooded.get(key);
        if (next && !visited.has(key)) {
          visited.add(key);
          pending.push(next);
        }
      }
    }
  }
  const banks = cells.flatMap((c) =>
    [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]
      .filter(([dx, dz]) => !visited.has(`${c.x + dx},${c.z + dz}`))
      .map(([dx, dz]) => ({
        x: c.x,
        z: c.z,
        dx,
        dz,
        ground: groundAt(c.x + dx * 1.5, c.z + dz * 1.5),
      })),
  );
  const spruces: { position: Vector3Like; scale: number }[] = [];
  for (let i = 0; i < 32; i++) {
    const angle = (i * Math.PI) / 16,
      r = 1 + (i % 3) * 0.08;
    const x = lakeX + Math.cos(angle) * 13.2 * r,
      z = lakeZ + Math.sin(angle) * 10.7 * r;
    if (x < bounds.minX + 1 || x > bounds.maxX - 1 || z < bounds.minZ + 1 || z > bounds.maxZ - 1)
      continue;
    if (distanceToTrack({ x, z }, points) < 3.8 || visited.has(`${Math.floor(x)},${Math.floor(z)}`))
      continue;
    const y = groundAt(x, z);
    if (!Number.isFinite(y) || y < waterY - 0.4) continue;
    if (spruces.some((t) => Math.hypot(t.position.x - x, t.position.z - z) < 2.7)) continue;
    // Keep tree tops visibly below the viaduct where they flank the bridge.
    const scale = Math.min(1.1, (p.y - y - 0.7) / 4.3);
    if (scale < 0.55) continue;
    spruces.push({ position: { x, y, z }, scale });
  }
  return { center: { x: lakeX, y: waterY, z: lakeZ }, cells, banks, spruces };
}

export function scenicRailway(
  plan: StarterSitePlan,
  surfaceHeight: (x: number, z: number) => number,
): ScenicRailway | null {
  const hub = plan.savedSites.find((site) => site.roleId === "hub");
  if (!hub) return null;
  const [hx, , hz] = hub.position;
  const regionX = Math.floor(hx / REGIONAL_SITE_SIZE) * REGIONAL_SITE_SIZE;
  const regionZ = Math.floor(hz / REGIONAL_SITE_SIZE) * REGIONAL_SITE_SIZE;
  const blockers: readonly WorldBounds[] = [
    ...plan.sites.flatMap((site) => site.footprints),
    ...plan.roads.edges.map((edge) => roadBounds(edge.start, edge.end, edge.halfWidth)),
  ];
  const cache = new Map<string, number>();
  const groundAt = (x: number, z: number) => {
    const ix = Math.floor(x),
      iz = Math.floor(z),
      key = `${ix},${iz}`;
    const found = cache.get(key);
    if (found !== undefined) return found;
    const y = surfaceHeight(ix, iz);
    cache.set(key, y);
    return y;
  };
  let best: { score: number; railway: ScenicRailway } | undefined;
  for (const [major, minor] of [
    [30, 17],
    [25, 14],
    [22, 12],
  ]) {
    for (const distance of [42, 60, 78, 96, 114, 132])
      for (let bearing = 0; bearing < 8; bearing++) {
        const azimuth = (bearing * Math.PI) / 4,
          cx = hx + Math.cos(azimuth) * distance,
          cz = hz + Math.sin(azimuth) * distance;
        for (let axis = 0; axis < 4; axis++) {
          const rotation = (axis * Math.PI) / 4,
            c = Math.cos(rotation),
            s = Math.sin(rotation);
          const point = (fraction: number) => {
            const a = fraction * Math.PI * 2;
            const x = major * Math.cos(a),
              z = minor * Math.sin(a);
            return { x: cx + x * c - z * s, z: cz + x * s + z * c };
          };
          const centers = Array.from({ length: RAIL_SPANS + 1 }, (_, i) => point(i / RAIL_SPANS));
          centers[RAIL_SPANS] = { ...centers[0] };
          const bounds = {
            minX: Math.min(...centers.map((p) => p.x)) - clearance,
            maxX: Math.max(...centers.map((p) => p.x)) + clearance,
            minZ: Math.min(...centers.map((p) => p.z)) - clearance,
            maxZ: Math.max(...centers.map((p) => p.z)) + clearance,
          };
          if (
            bounds.minX < regionX + 4 ||
            bounds.maxX > regionX + REGIONAL_SITE_SIZE - 4 ||
            bounds.minZ < regionZ + 4 ||
            bounds.maxZ > regionZ + REGIONAL_SITE_SIZE - 4 ||
            blockers.some((b) => boundsOverlap(b, bounds))
          )
            continue;
          // Check the whole chord and width against real terrain, not just piers.
          const tops = centers.slice(1).map((b, i) => {
            const a = centers[i],
              dx = b.x - a.x,
              dz = b.z - a.z,
              span = Math.hypot(dx, dz);
            return Math.max(
              ...Array.from({ length: Math.ceil(span) + 1 }, (_, j) => {
                const f = j / Math.ceil(span);
                return Math.max(
                  ...[-1.8, 0, 1.8].map((t) =>
                    groundAt(a.x + dx * f - (dz / span) * t, a.z + dz * f + (dx / span) * t),
                  ),
                );
              }),
            );
          });
          if (tops.some((y) => !Number.isFinite(y))) continue;
          const max = Math.max(...tops),
            min = Math.min(...tops);
          if (max - min > 26) continue;
          const grounds = centers.map((p) => groundAt(p.x, p.z));
          const lakeIndex = grounds.slice(0, -1).reduce((a, y, i) => (y < grounds[a] ? i : a), 0);
          // Flat track gives zero grade at closure. Elevated arches span the
          // valley, and station platforms stand on real masonry foundations.
          const y = Math.max(max + 0.5, grounds[lakeIndex] + 7.4);
          const points: RailwayPoint[] = centers.map((p) => ({
            ...p,
            y,
            supportY: groundAt(p.x, p.z),
            ground: Math.min(
              ...[-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => groundAt(p.x + dx, p.z + dz))),
            ),
          }));
          const terrainScore =
            (y - grounds[lakeIndex]) * 0.8 -
            (y - max) * 0.45 -
            (max - min) * 0.12 -
            distance * 0.014 +
            major * 0.1;
          if (best && terrainScore + 4 <= best.score) continue;
          const lake = makeLake(points, lakeIndex, groundAt, bounds);
          if (lake.cells.length < 75 || lake.spruces.length < 3) continue;
          const score = terrainScore + Math.min(4, lake.cells.length / 100);
          if (best && score <= best.score) continue;
          const cumulative = [0];
          for (let i = 1; i < points.length; i++)
            cumulative.push(cumulative[i - 1] + segmentLength(points[i - 1], points[i]));
          const separation = (a: number, b: number) =>
            Math.min(Math.abs(a - b), RAIL_SPANS - Math.abs(a - b));
          const choices = points
            .slice(0, -1)
            .map((p, i) => ({ i, score: p.supportY - Math.abs(p.y - p.supportY) * 0.5 }))
            .filter(({ i }) => separation(i, lakeIndex) > 7)
            .sort((a, b) => b.score - a.score);
          const a = choices[0]?.i,
            b = choices.find((v) => a !== undefined && separation(a, v.i) >= 10)?.i;
          if (a === undefined || b === undefined) continue;
          const stations: RailwayStation[] = [a, b]
            .sort((a, b) => a - b)
            .map((i, n) => {
              const p = points[i],
                next = points[i + 1],
                prev = points[(i + RAIL_SPANS - 1) % RAIL_SPANS];
              const yaw = Math.atan2(next.x - prev.x, next.z - prev.z);
              const side = (p.x - cx) * Math.cos(yaw) - (p.z - cz) * Math.sin(yaw) >= 0 ? 1 : -1;
              const foundation = Math.min(
                ...[-6, 0, 6].flatMap((z) =>
                  [1.75, 4.5].map((x) =>
                    groundAt(
                      p.x + side * x * Math.cos(yaw) + z * Math.sin(yaw),
                      p.z - side * x * Math.sin(yaw) + z * Math.cos(yaw),
                    ),
                  ),
                ),
              );
              return {
                name: n === 0 ? "Äppelgläntans station" : "Gransjöns station",
                distance: cumulative[i],
                position: { x: p.x, y: p.y, z: p.z },
                yaw,
                ground: foundation,
              };
            });
          const viaductSegments = Array.from({ length: RAIL_SPANS }, (_, i) => i).filter(
            (i) => separation(i, lakeIndex) <= 6,
          );
          best = {
            score,
            railway: {
              points,
              center: { x: cx, y, z: cz },
              bounds,
              lake,
              stations,
              viaductSegments,
            },
          };
        }
      }
    if (best) break;
  }
  return best?.railway ?? null;
}

/** Edits near the route hide its decorative, base-sampled foundations. */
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

export function railwayLength(railway: ScenicRailway): number {
  return railway.points
    .slice(1)
    .reduce((sum, p, i) => sum + segmentLength(railway.points[i], p), 0);
}
export function railwayPose(railway: ScenicRailway, distance: number) {
  const length = railwayLength(railway);
  let remaining = ((distance % length) + length) % length;
  for (let i = 1; i < railway.points.length; i++) {
    const a = railway.points[i - 1],
      b = railway.points[i],
      len = segmentLength(a, b);
    if (remaining <= len || i === railway.points.length - 1) {
      const f = remaining / len;
      // Interpolate centered tangents rather than abruptly changing yaw at each joint.
      const prev = railway.points[(i - 2 + RAIL_SPANS) % RAIL_SPANS],
        next = railway.points[(i + 1) % RAIL_SPANS];
      const yawA = Math.atan2(b.x - prev.x, b.z - prev.z),
        yawB = Math.atan2(next.x - a.x, next.z - a.z);
      const yaw = yawA + Math.atan2(Math.sin(yawB - yawA), Math.cos(yawB - yawA)) * f;
      return {
        x: a.x + (b.x - a.x) * f,
        y: a.y + (b.y - a.y) * f,
        z: a.z + (b.z - a.z) * f,
        yaw,
        pitch: -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)),
      };
    }
    remaining -= len;
  }
  throw Error("Railway has no segments");
}
/** Continuous unwrapped distance. Ease into each station, dwell, then depart;
 * modulo sampling handles crossing the closure for every carriage. */
export function trainDistance(railway: ScenicRailway, time: number) {
  const length = railwayLength(railway),
    stationA = railway.stations[0].distance;
  const stops = [stationA, railway.stations[1].distance, stationA + length];
  const cycle = length / TRAIN_SPEED + 2 * (STATION_DWELL + (2 * STATION_APPROACH) / TRAIN_SPEED);
  const rounds = Math.floor(Math.max(0, time) / cycle);
  let remaining = Math.max(0, time) - rounds * cycle;
  for (let i = 0; i < 2; i++) {
    const span = stops[i + 1] - stops[i];
    if (remaining < STATION_DWELL) return rounds * length + stops[i];
    remaining -= STATION_DWELL;
    const approach = Math.min(STATION_APPROACH, span / 3),
      rampTime = (2 * approach) / TRAIN_SPEED;
    if (remaining < rampTime)
      return rounds * length + stops[i] + approach * (remaining / rampTime) ** 2;
    remaining -= rampTime;
    const cruise = (span - 2 * approach) / TRAIN_SPEED;
    if (remaining < cruise) return rounds * length + stops[i] + approach + remaining * TRAIN_SPEED;
    remaining -= cruise;
    if (remaining < rampTime)
      return rounds * length + stops[i] + span - approach * (1 - remaining / rampTime) ** 2;
    remaining -= rampTime;
  }
  return rounds * length + stationA + length;
}
export function railwayClock(time: number, delta: number, paused: boolean): number {
  return paused || !Number.isFinite(delta) ? time : time + Math.min(Math.max(0, delta), 0.12);
}
