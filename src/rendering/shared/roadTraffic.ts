import type { NavigationNode, Vector3Like } from "../../domain/model";
import type { PlannedTerrainScenery } from "../../domain/world/types";

export const TRAFFIC_CAP = 6;
// Preserve an honest pedestrian corridor between the visible car bodies.
export const TRAFFIC_LANE_OFFSET = 1.15;
const END_MARGIN = 3;
const SPEED = 2.4;
const key = (x: number, z: number) => `${Math.floor(x)},${Math.floor(z)}`;

export type TrafficRoad = {
  id: string;
  a: Vector3Like;
  ux: number;
  uz: number;
  span: number;
};

export function trafficRoads(
  nodes: readonly NavigationNode[],
  cells: PlannedTerrainScenery["roadCells"],
) {
  const heights = new Map(cells.map((c) => [key(c.x, c.z), c.y]));
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const roads: TrafficRoad[] = [];
  for (const n of nodes)
    for (const id of n.links) {
      const b = byId.get(id);
      if (!b || n.id >= id) continue;
      const dx = b.position.x - n.position.x,
        dz = b.position.z - n.position.z;
      const length = Math.hypot(dx, dz);
      // Existing wide straight graded roads only; never use narrow farm entries.
      if (length < 22 || Math.abs(b.position.y - n.position.y) > 3) continue;
      const ux = dx / length,
        uz = dz / length;
      const a = {
        ...n.position,
        x: n.position.x + ux * END_MARGIN,
        z: n.position.z + uz * END_MARGIN,
      };
      const span = length - 2 * END_MARGIN;
      let valid = true;
      for (let d = 0; d <= span + 0.01; d += 0.5) {
        const x = a.x + ux * d,
          z = a.z + uz * d;
        const row = [-1.7, -TRAFFIC_LANE_OFFSET, -0.35, 0, 0.35, TRAFFIC_LANE_OFFSET, 1.7].map(
          (s) => heights.get(key(x + uz * s, z - ux * s)),
        );
        if (
          row.some((h) => h === undefined) ||
          Math.max(...row.map((h) => h!)) - Math.min(...row.map((h) => h!)) > 1
        ) {
          valid = false;
          break;
        }
      }
      if (valid) roads.push({ id: `${n.id}:${id}`, a, ux, uz, span });
    }
  return { roads, heights };
}

function distance(road: TrafficRoad, p: Vector3Like) {
  const d = Math.max(
    0,
    Math.min(road.span, (p.x - road.a.x) * road.ux + (p.z - road.a.z) * road.uz),
  );
  return Math.hypot(p.x - road.a.x - d * road.ux, p.z - road.a.z - d * road.uz);
}

export function nearbyTrafficRoads(roads: readonly TrafficRoad[], focus: Vector3Like) {
  return roads
    .map((r) => ({ r, d: distance(r, focus) }))
    .filter(({ d }) => d <= 48)
    .sort((a, b) => a.d - b.d || a.r.id.localeCompare(b.r.id))
    .slice(0, TRAFFIC_CAP / 2)
    .map(({ r }) => r);
}

export function trafficClock(time: number, delta: number, paused: boolean) {
  return paused ? time : time + Math.max(0, Math.min(delta, 0.1));
}

/** Two lanes connected by half-circle turnarounds inside the reserved road. */
export function trafficPose(road: TrafficRoad, time: number, index: number) {
  const r = TRAFFIC_LANE_OFFSET,
    arc = Math.PI * r,
    loop = 2 * (road.span + arc);
  let hash = 0;
  for (const c of road.id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  const p =
    (((time * SPEED + ((hash % 1000) / 1000) * loop + (index * loop) / 2) % loop) + loop) % loop;
  let d: number, lateral: number, forward: number, side: number;
  if (p < road.span) {
    d = p;
    lateral = r;
    forward = 1;
    side = 0;
  } else if (p < road.span + arc) {
    const angle = (p - road.span) / r;
    d = road.span + r * Math.sin(angle);
    lateral = r * Math.cos(angle);
    forward = Math.cos(angle);
    side = -Math.sin(angle);
  } else if (p < 2 * road.span + arc) {
    d = 2 * road.span + arc - p;
    lateral = -r;
    forward = -1;
    side = 0;
  } else {
    const angle = (p - 2 * road.span - arc) / r;
    d = -r * Math.sin(angle);
    lateral = -r * Math.cos(angle);
    forward = -Math.cos(angle);
    side = Math.sin(angle);
  }
  return {
    x: road.a.x + road.ux * d + road.uz * lateral,
    z: road.a.z + road.uz * d - road.ux * lateral,
    yaw: Math.atan2(road.ux * forward + road.uz * side, road.uz * forward - road.ux * side),
  };
}

export function trafficSurface(heights: ReadonlyMap<string, number>, x: number, z: number) {
  return heights.get(key(x, z));
}

/** Trigger on crossing into the audible range, with a scene-wide holdoff. */
export function trafficPassBy(
  previousDistance: number,
  distanceNow: number,
  cooldown: number,
  paused: boolean,
) {
  return (
    !paused &&
    cooldown <= 0 &&
    previousDistance > 10 &&
    distanceNow <= 10 &&
    distanceNow < previousDistance
  );
}
