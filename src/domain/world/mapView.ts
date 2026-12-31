import type { Vector3Like, WorldBounds } from "../model";
import type {
  MapPoint,
  MapPublicSite,
  MapLayer,
  SurfaceMapCell,
  MapRoadSegment,
  CaveMapVisit,
} from "./mapDiscovery";

export const normalizeBearing = (degrees: number): number => ((degrees % 360) + 360) % 360;
/** Game yaw zero faces +Z (south on north-up map). */
export function yawToMapBearing(yaw: number | null): number | null {
  return yaw !== null && Number.isFinite(yaw)
    ? normalizeBearing(180 - (yaw * 180) / Math.PI)
    : null;
}
export function mapBearingTo(from: MapPoint, to: MapPoint): number | null {
  if (Math.hypot(to.x - from.x, to.z - from.z) < 0.001) return null;
  return normalizeBearing((Math.atan2(to.x - from.x, from.z - to.z) * 180) / Math.PI);
}
export function cardinalLabel(bearing: number | null): string {
  if (bearing === null) return "Okänd riktning";
  return ["N", "NÖ", "Ö", "SÖ", "S", "SV", "V", "NV"][
    Math.round(normalizeBearing(bearing) / 45) % 8
  ];
}
export interface WorldMapMarker extends MapPublicSite {
  readonly visited: boolean;
}
export interface WorldMapView {
  readonly worldKey: string;
  readonly position: Vector3Like;
  readonly layer: MapLayer;
  readonly bearing: number | null;
  readonly headingLabel: string;
  readonly location: string;
  readonly objective: string;
  readonly markers: readonly WorldMapMarker[];
  readonly selectedId: string | null;
  readonly goalId: string | null;
  readonly goalBearing: number | null;
  readonly surfaceCells: readonly SurfaceMapCell[];
  readonly roads: readonly MapRoadSegment[];
  readonly tracks: readonly MapPoint[];
  readonly caveVisits: readonly CaveMapVisit[];
  readonly caveFocus: Vector3Like | null;
  readonly depth: number | null;
  readonly bounds: WorldBounds;
  readonly truncated: boolean;
}
