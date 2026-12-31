import { useCallback, useEffect, useMemo, useState } from "react";
import type { GameState, Vector3Like } from "../domain/model";
import type { TerrainReader } from "../domain/world/terrainCollision";
import {
  createMapCheckpoint,
  recordMapVisit,
  type MapCheckpoint,
  type MapVisitObservation,
} from "../domain/world/mapDiscovery";
import type { WorldMapView } from "../domain/world/mapView";
import type { GeneratedPlannedWorld } from "../application/plannedOpenWorldView";
import { actualMapRoads, actualMapSites, buildWorldMapView } from "../application/worldMapView";

/** Only accepted simulation status supplies this pose, never input requests or
 * camera positions. The read function must enforce actual current readiness. */
export interface AcceptedMapPose {
  readonly position: Vector3Like;
  readonly surfaceY: number | null;
  readonly movingMode: MapVisitObservation["movingMode"];
  readonly yaw: number | null;
  readonly read: TerrainReader | null;
  readonly currentRegionId?: string | null;
}
type MapPose = Omit<AcceptedMapPose, "read">;
interface ScopedMapPose {
  readonly worldKey: string;
  readonly pose: MapPose;
}
/** Caller must reject a stale key before invoking update, apply the pure update
 * against the latest checkpoint, and persist the result with the normal story
 * checkpoint only when its reference changed. No parallel writer. */
export type UpdateMapCheckpoint = (
  expectedWorldKey: string,
  update: (previous: MapCheckpoint | null) => MapCheckpoint | null,
) => void;
export interface UseWorldMapInput {
  readonly world: GeneratedPlannedWorld | null;
  readonly worldKey: string | null;
  readonly state: GameState;
  readonly checkpoint: MapCheckpoint | null;
  readonly updateCheckpoint: UpdateMapCheckpoint;
}
export interface WorldMapController {
  readonly view: WorldMapView | null;
  readonly recordAcceptedPose: (pose: AcceptedMapPose) => void;
  readonly onSelectDestination: (id: string | null) => void;
}
function samePose(a: MapPose, b: MapPose) {
  return (
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.position.z === b.position.z &&
    a.surfaceY === b.surfaceY &&
    a.movingMode === b.movingMode &&
    a.yaw === b.yaw &&
    a.currentRegionId === b.currentRegionId
  );
}
const unreadable: TerrainReader = () => "unready";
function matchCheckpoint(checkpoint: MapCheckpoint, worldKey: string) {
  return checkpoint.worldKey === worldKey && checkpoint.discovery.worldKey === worldKey;
}
/** Controlled map memory. The sole persisted value is the injected current
 * world checkpoint. A small ephemeral actual pose feeds compass/UI; it is not
 * a second movement or save authority. */
export function useWorldMap({
  world,
  worldKey,
  state,
  checkpoint,
  updateCheckpoint,
}: UseWorldMapInput): WorldMapController {
  const [accepted, setAccepted] = useState<ScopedMapPose | null>(null);
  const roads = useMemo(() => (world ? actualMapRoads(world.view) : []), [world]);
  const sites = useMemo(() => (world ? actualMapSites(world) : []), [world]);
  const current = useMemo(
    () =>
      worldKey
        ? checkpoint && matchCheckpoint(checkpoint, worldKey)
          ? checkpoint
          : createMapCheckpoint(worldKey)
        : null,
    [checkpoint, worldKey],
  );
  const view = useMemo(() => {
    if (!world || !worldKey || !current) return null;
    const pose: MapPose =
      accepted?.worldKey === worldKey
        ? accepted.pose
        : {
            position: state.worldPosition,
            surfaceY: null,
            movingMode: "walk",
            yaw: null,
          };
    return buildWorldMapView({
      world,
      state,
      worldKey,
      discovery: current.discovery,
      position: pose.position,
      surfaceY: pose.surfaceY,
      movingMode: pose.movingMode,
      yaw: pose.yaw,
      selectedId: current.selectedId,
    });
  }, [world, worldKey, current, state, accepted]);
  // A syntactically valid checkpoint marker may no longer be public. Never
  // let a hidden selection become active later; clear only the same stale ID.
  const staleSelection =
    view && current?.selectedId && view.selectedId === null ? current.selectedId : null;
  useEffect(() => {
    if (!worldKey || !staleSelection) return;
    updateCheckpoint(worldKey, (previous) =>
      previous && matchCheckpoint(previous, worldKey) && previous.selectedId === staleSelection
        ? { ...previous, selectedId: null }
        : previous,
    );
  }, [worldKey, staleSelection, updateCheckpoint]);
  const recordAcceptedPose = useCallback(
    (observation: AcceptedMapPose) => {
      if (!world || !worldKey) return;
      const { read, ...pose } = observation;
      const acceptedPose: MapPose = {
        ...pose,
        position: { ...pose.position },
        surfaceY: read ? pose.surfaceY : null,
      };
      setAccepted((previous) =>
        previous?.worldKey === worldKey && samePose(previous.pose, acceptedPose)
          ? previous
          : { worldKey, pose: acceptedPose },
      );
      updateCheckpoint(worldKey, (previous) => {
        if (previous && !matchCheckpoint(previous, worldKey)) return previous;
        const base = previous ?? createMapCheckpoint(worldKey);
        const discovery = recordMapVisit(base.discovery, {
          ...acceptedPose,
          read: read ?? unreadable,
          roads,
          sites,
        });
        return discovery === base.discovery ? previous : { ...base, discovery };
      });
    },
    [world, worldKey, updateCheckpoint, roads, sites],
  );
  const onSelectDestination = useCallback(
    (id: string | null) => {
      if (!worldKey || !view || (id !== null && !view.markers.some((marker) => marker.id === id)))
        return;
      updateCheckpoint(worldKey, (previous) => {
        if (previous && !matchCheckpoint(previous, worldKey)) return previous;
        const base = previous ?? createMapCheckpoint(worldKey);
        return base.selectedId === id ? previous : { ...base, selectedId: id };
      });
    },
    [view, worldKey, updateCheckpoint],
  );
  return { view, recordAcceptedPose, onSelectDestination };
}
