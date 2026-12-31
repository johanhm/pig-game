import type { Vector3Like } from "../model";
import { TerrainMaterial, isCellCoord } from "../terrain";
import type { TerrainReader } from "./terrainCollision";
import type { TerrainIdentity } from "./terrainAuthority";

/** Adventure map memory only: never world generation, collision or quest authority. */
export const MAP_CELL_METRES = 8;
export const MAX_MAP_CELLS = 4096;
export const MAX_MAP_ROADS = 8192;
export const MAX_MAP_TRACKS = 2048;
export const MAX_MAP_CAVE_VISITS = 1024;
export const MAX_MAP_SITES = 128;
export type MapLayer = "surface" | "cave" | "unknown";
export interface MapPoint {
  readonly x: number;
  readonly z: number;
}
export interface SurfaceMapCell {
  readonly x: number;
  readonly z: number;
  readonly elevation: number;
}
export interface MapRoadSegment {
  readonly id: string;
  readonly from: MapPoint;
  readonly to: MapPoint;
}
export interface MapPublicSite {
  readonly id: string;
  readonly label: string;
  readonly kind: "hub" | "farm";
  readonly position: Vector3Like;
  readonly regionId?: string;
}
export interface CaveMapVisit {
  readonly position: Vector3Like;
  readonly previous: Vector3Like | null;
}
export interface MapDiscovery {
  readonly schemaVersion: 1;
  readonly worldKey: string;
  readonly surfaceCells: Readonly<Record<string, SurfaceMapCell>>;
  readonly surfaceOrder: readonly string[];
  readonly roads: Readonly<Record<string, MapRoadSegment>>;
  readonly roadOrder: readonly string[];
  readonly tracks: readonly MapPoint[];
  readonly caves: readonly CaveMapVisit[];
  readonly sites: readonly MapPublicSite[];
  readonly last: {
    readonly layer: Exclude<MapLayer, "unknown">;
    readonly position: Vector3Like;
  } | null;
  readonly truncated: boolean;
}
export interface MapCheckpoint {
  readonly worldKey: string;
  readonly discovery: MapDiscovery;
  readonly selectedId: string | null;
}
export function worldMapKey(worldId: string, identity: TerrainIdentity): string {
  if (identity.generatorVersion !== 4 || !worldId.length)
    throw Error("Map requires exact bound V4 world identity");
  return `${worldId}|v4|${identity.seed}|${identity.sitePlanFingerprint}`;
}
export function createMapCheckpoint(worldKey: string): MapCheckpoint {
  return { worldKey, discovery: createMapDiscovery(worldKey), selectedId: null };
}
export interface MapVisitObservation {
  /** An accepted live position, not camera, target or requested pose. */
  readonly position: Vector3Like;
  /** First Air ordinate of authoritative terrain, never a fog/height-map guess. */
  readonly surfaceY: number | null;
  readonly read: TerrainReader;
  readonly movingMode: "walk" | "vehicle" | "tractor" | "drill" | "rocket" | "activity";
  readonly roads: readonly MapRoadSegment[];
  readonly sites: readonly MapPublicSite[];
  readonly currentRegionId?: string | null;
}
const finite = (p: Vector3Like) =>
  [p.x, p.y, p.z].every(Number.isFinite) &&
  isCellCoord([Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)]);
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const planar = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.z - b.z);
export function createMapDiscovery(worldKey: string): MapDiscovery {
  if (typeof worldKey !== "string" || !worldKey.length || worldKey.length > 256)
    throw Error("Invalid world map key");
  return {
    schemaVersion: 1,
    worldKey,
    surfaceCells: {},
    surfaceOrder: [],
    roads: {},
    roadOrder: [],
    tracks: [],
    caves: [],
    sites: [],
    last: null,
    truncated: false,
  };
}
export function mapCellAt(p: MapPoint): readonly [number, number] {
  return [Math.floor(p.x / MAP_CELL_METRES), Math.floor(p.z / MAP_CELL_METRES)];
}
export function mapCellKey(x: number, z: number): string {
  return `${x},${z}`;
}
export function mapLayerAt(
  position: Vector3Like,
  surfaceY: number | null,
  movingMode: MapVisitObservation["movingMode"],
): MapLayer {
  if (
    !finite(position) ||
    surfaceY === null ||
    !Number.isSafeInteger(surfaceY) ||
    movingMode === "rocket" ||
    movingMode === "activity"
  )
    return "unknown";
  const delta = surfaceY - position.y;
  // Drill body center is intentionally above ground; an ordinary avatar jump
  // is small. Neither aircraft nor a distant high camera discovers terrain.
  return delta > 2.5 ? "cave" : delta >= -4 ? "surface" : "unknown";
}
function mapPositionReady(read: TerrainReader, p: Vector3Like): boolean {
  // Terrain avatar sweep can settle a tiny epsilon below an integer first-Air
  // boundary. Sample slightly inside its accepted body, not the support voxel.
  const c = [Math.floor(p.x), Math.floor(p.y + 0.05), Math.floor(p.z)] as const;
  return isCellCoord(c) && read(c) === TerrainMaterial.Air;
}
function clearVisitPath(read: TerrainReader, a: Vector3Like, b: Vector3Like): boolean {
  const n = Math.max(1, Math.ceil(distance(a, b) / 0.25));
  if (n > 16) return false;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (
      !mapPositionReady(read, {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
      })
    )
      return false;
  }
  return true;
}
/** Liang-Barsky exact world-space clipping. Road geometry is only published
 * inside a cell actually visited, including shared boundary and signed cells. */
export function clipRoadToMapCell(
  road: MapRoadSegment,
  cx: number,
  cz: number,
): MapRoadSegment | null {
  const x0 = cx * MAP_CELL_METRES,
    z0 = cz * MAP_CELL_METRES,
    x1 = x0 + MAP_CELL_METRES,
    z1 = z0 + MAP_CELL_METRES;
  const { from, to } = road,
    dx = to.x - from.x,
    dz = to.z - from.z;
  if (![from.x, from.z, to.x, to.z, cx, cz].every(Number.isFinite) || (!dx && !dz)) return null;
  let lo = 0,
    hi = 1;
  for (const [p, q] of [
    [-dx, from.x - x0],
    [dx, x1 - from.x],
    [-dz, from.z - z0],
    [dz, z1 - from.z],
  ]) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) lo = Math.max(lo, r);
    else hi = Math.min(hi, r);
    if (hi - lo < 1e-8) return null;
  }
  return {
    id: `${road.id}@${mapCellKey(cx, cz)}`,
    from: { x: from.x + lo * dx, z: from.z + lo * dz },
    to: { x: from.x + hi * dx, z: from.z + hi * dz },
  };
}
export function knownRoadSegments(
  roads: readonly MapRoadSegment[],
  cells: Readonly<Record<string, SurfaceMapCell>>,
): MapRoadSegment[] {
  const result: MapRoadSegment[] = [];
  for (const road of roads) {
    const minX = Math.floor(Math.min(road.from.x, road.to.x) / MAP_CELL_METRES),
      maxX = Math.floor(Math.max(road.from.x, road.to.x) / MAP_CELL_METRES);
    const minZ = Math.floor(Math.min(road.from.z, road.to.z) / MAP_CELL_METRES),
      maxZ = Math.floor(Math.max(road.from.z, road.to.z) / MAP_CELL_METRES);
    // Actual planned road edges are bounded 26m/spurs. Never loop over an
    // untrusted enormous segment or invent intervening known map cells.
    if (
      ![minX, maxX, minZ, maxZ].every(Number.isSafeInteger) ||
      (maxX - minX + 1) * (maxZ - minZ + 1) > 256
    )
      continue;
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        if (!Object.prototype.hasOwnProperty.call(cells, mapCellKey(x, z))) continue;
        const clipped = clipRoadToMapCell(road, x, z);
        if (clipped) result.push(clipped);
      }
  }
  return result;
}
function trim<T>(items: readonly T[], value: T, max: number): readonly T[] {
  return items.length === max ? [...items.slice(1), value] : [...items, value];
}
/** Record only actual ready visited poses. No terrain feature descriptors,
 * loaded chunk keys, unseen cave samples or future quest coordinates. */
export function recordMapVisit(
  state: MapDiscovery,
  observation: MapVisitObservation,
): MapDiscovery {
  const { position, read } = observation,
    layer = mapLayerAt(position, observation.surfaceY, observation.movingMode);
  if (layer === "unknown" || !mapPositionReady(read, position))
    return state.last ? { ...state, last: null } : state;
  if (layer === "cave") {
    const last = state.caves[state.caves.length - 1],
      continuity = state.last?.layer === "cave" && distance(state.last.position, position) <= 3.5;
    // Keep only actual samples separated by at least 0.75m. A discontinuity
    // starts a new dotted trail instead of a fictional tunnel between points.
    if (last && continuity && distance(last.position, position) < 0.75) return state;
    const previous =
      last &&
      continuity &&
      distance(last.position, position) <= 3.5 &&
      clearVisitPath(read, last.position, position)
        ? last.position
        : null;
    return {
      ...state,
      caves: trim(
        state.caves,
        { position: { ...position }, previous: previous ? { ...previous } : null },
        MAX_MAP_CAVE_VISITS,
      ),
      last: { layer, position: { ...position } },
      truncated: state.truncated || state.caves.length === MAX_MAP_CAVE_VISITS,
    };
  }
  const [x, z] = mapCellAt(position),
    key = mapCellKey(x, z),
    isNew = !Object.prototype.hasOwnProperty.call(state.surfaceCells, key);
  let surfaceCells = state.surfaceCells,
    surfaceOrder = state.surfaceOrder,
    roads = state.roads,
    roadOrder = state.roadOrder,
    truncated = state.truncated;
  if (isNew) {
    const copy = { ...surfaceCells };
    const evicted = surfaceOrder.length === MAX_MAP_CELLS ? surfaceOrder[0] : null;
    if (evicted) {
      delete copy[evicted];
      truncated = true;
    }
    copy[key] = { x, z, elevation: observation.surfaceY! };
    surfaceCells = copy;
    surfaceOrder = trim(surfaceOrder, key, MAX_MAP_CELLS);
    const roadCopy = { ...roads };
    let order = roadOrder;
    if (evicted) {
      const obsolete = order.filter((id) => id.endsWith(`@${evicted}`));
      for (const id of obsolete) delete roadCopy[id];
      order = order.filter((id) => !obsolete.includes(id));
    }
    for (const segment of observation.roads) {
      const clipped = clipRoadToMapCell(segment, x, z);
      if (!clipped || Object.prototype.hasOwnProperty.call(roadCopy, clipped.id)) continue;
      if (order.length === MAX_MAP_ROADS) {
        delete roadCopy[order[0]];
        truncated = true;
      }
      roadCopy[clipped.id] = clipped;
      order = trim(order, clipped.id, MAX_MAP_ROADS);
    }
    roads = roadCopy;
    roadOrder = order;
  }
  let tracks = state.tracks,
    sites = state.sites;
  const lastTrack = tracks[tracks.length - 1];
  if (!lastTrack || planar(lastTrack, position) >= 3.5) {
    truncated = truncated || tracks.length === MAX_MAP_TRACKS;
    tracks = trim(tracks, { x: position.x, z: position.z }, MAX_MAP_TRACKS);
  }
  for (const site of observation.sites) {
    if (
      !finite(site.position) ||
      !/^map\.site\.[a-zA-Z0-9.,_-]{1,120}$/.test(site.id) ||
      site.label.length > 64 ||
      sites.some((s) => s.id === site.id)
    )
      continue;
    if (
      !(site.regionId && site.regionId === observation.currentRegionId) &&
      planar(position, site.position) > 12
    )
      continue;
    truncated = truncated || sites.length === MAX_MAP_SITES;
    sites = trim(sites, { ...site, position: { ...site.position } }, MAX_MAP_SITES);
  }
  if (
    surfaceCells === state.surfaceCells &&
    tracks === state.tracks &&
    sites === state.sites &&
    state.last?.layer === "surface"
  )
    return state;
  return {
    ...state,
    surfaceCells,
    surfaceOrder,
    roads,
    roadOrder,
    tracks,
    sites,
    truncated,
    last: { layer, position: { ...position } },
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function decodePoint(value: unknown): MapPoint | null {
  const p = record(value);
  return p &&
    typeof p.x === "number" &&
    typeof p.z === "number" &&
    isCellCoord([Math.floor(p.x), 0, Math.floor(p.z)])
    ? { x: p.x, z: p.z }
    : null;
}
function decodePosition(value: unknown): Vector3Like | null {
  const p = record(value),
    xz = decodePoint(value);
  return p && xz && typeof p.y === "number" && finite({ ...xz, y: p.y }) ? { ...xz, y: p.y } : null;
}
function orderedKeys(value: unknown, limit: number): string[] | null {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    value.some((v) => typeof v !== "string" || !v.length || v.length > 256) ||
    new Set(value).size !== value.length
  )
    return null;
  return value as string[];
}
/** Decode only this exact world's current map DTO from the existing checkpoint.
 * Unsupported/corrupt optional exploration data is safely absent; the gameplay
 * save itself is not erased, migrated or regenerated. */
export function decodeMapDiscovery(value: unknown, worldKey: string): MapDiscovery | null {
  const root = record(value);
  if (
    !root ||
    root.schemaVersion !== 1 ||
    root.worldKey !== worldKey ||
    typeof root.truncated !== "boolean"
  )
    return null;
  const cellData = record(root.surfaceCells),
    roadData = record(root.roads);
  const surfaceOrder = orderedKeys(root.surfaceOrder, MAX_MAP_CELLS),
    roadOrder = orderedKeys(root.roadOrder, MAX_MAP_ROADS);
  if (
    !cellData ||
    !roadData ||
    !surfaceOrder ||
    !roadOrder ||
    Object.keys(cellData).length !== surfaceOrder.length ||
    Object.keys(roadData).length !== roadOrder.length
  )
    return null;
  const surfaceCells: Record<string, SurfaceMapCell> = {};
  for (const key of surfaceOrder) {
    if (!Object.prototype.hasOwnProperty.call(cellData, key)) return null;
    const c = record(cellData[key]);
    if (
      !c ||
      typeof c.x !== "number" ||
      typeof c.z !== "number" ||
      typeof c.elevation !== "number" ||
      ![c.x, c.z, c.elevation].every(Number.isSafeInteger) ||
      key !== mapCellKey(c.x, c.z) ||
      !isCellCoord([c.x * MAP_CELL_METRES, c.elevation, c.z * MAP_CELL_METRES])
    )
      return null;
    surfaceCells[key] = { x: c.x, z: c.z, elevation: c.elevation };
  }
  const roads: Record<string, MapRoadSegment> = {};
  for (const id of roadOrder) {
    if (!Object.prototype.hasOwnProperty.call(roadData, id)) return null;
    const r = record(roadData[id]),
      key = id.slice(id.lastIndexOf("@") + 1),
      cell = surfaceCells[key];
    const from = decodePoint(r?.from),
      to = decodePoint(r?.to);
    if (
      !r ||
      r.id !== id ||
      !cell ||
      !from ||
      !to ||
      !Number.isFinite(planar(from, to)) ||
      planar(from, to) < 1e-8
    )
      return null;
    const x = cell.x * MAP_CELL_METRES,
      z = cell.z * MAP_CELL_METRES;
    if (
      [from, to].some(
        (p) =>
          p.x < x - 1e-6 ||
          p.x > x + MAP_CELL_METRES + 1e-6 ||
          p.z < z - 1e-6 ||
          p.z > z + MAP_CELL_METRES + 1e-6,
      )
    )
      return null;
    roads[id] = { id, from, to };
  }
  if (
    !Array.isArray(root.tracks) ||
    root.tracks.length > MAX_MAP_TRACKS ||
    !Array.isArray(root.caves) ||
    root.caves.length > MAX_MAP_CAVE_VISITS ||
    !Array.isArray(root.sites) ||
    root.sites.length > MAX_MAP_SITES
  )
    return null;
  const tracks: MapPoint[] = [],
    caves: CaveMapVisit[] = [],
    sites: MapPublicSite[] = [];
  for (const item of root.tracks) {
    const p = decodePoint(item);
    if (!p) return null;
    tracks.push(p);
  }
  for (const item of root.caves) {
    const c = record(item),
      position = decodePosition(c?.position),
      previous = c?.previous === null ? null : decodePosition(c?.previous);
    if (
      !c ||
      !position ||
      (c.previous !== null && !previous) ||
      (previous && distance(previous, position) > 3.5 + 1e-6)
    )
      return null;
    caves.push({ position, previous });
  }
  const siteIds = new Set<string>();
  for (const item of root.sites) {
    const s = record(item),
      position = decodePosition(s?.position);
    if (
      !s ||
      !position ||
      typeof s.id !== "string" ||
      !/^map\.site\.[a-zA-Z0-9.,_-]{1,120}$/.test(s.id) ||
      siteIds.has(s.id) ||
      typeof s.label !== "string" ||
      s.label.length > 64 ||
      !(s.kind === "hub" || s.kind === "farm") ||
      !(s.regionId === undefined || (typeof s.regionId === "string" && s.regionId.length <= 32))
    )
      return null;
    siteIds.add(s.id);
    sites.push({
      id: s.id,
      label: s.label,
      kind: s.kind,
      position,
      ...(s.regionId ? { regionId: s.regionId } : {}),
    });
  }
  return {
    ...createMapDiscovery(worldKey),
    surfaceCells,
    surfaceOrder,
    roads,
    roadOrder,
    tracks,
    caves,
    sites,
    truncated: root.truncated,
    last: null,
  };
}

/** Optional map member of the authoritative existing world checkpoint. Reset
 * in-memory path continuity on decode; a selected marker is only a candidate
 * until the current public read model has resolved it. */
export function decodeMapCheckpoint(value: unknown, worldKey: string): MapCheckpoint | null {
  const root = record(value);
  if (!root || root.worldKey !== worldKey) return null;
  const discovery = decodeMapDiscovery(root.discovery, worldKey);
  if (!discovery) return null;
  const selected = root.selectedId;
  return {
    worldKey,
    discovery,
    selectedId:
      typeof selected === "string" && /^map\.site\.[a-zA-Z0-9.,_-]{1,120}$/.test(selected)
        ? selected
        : null,
  };
}
