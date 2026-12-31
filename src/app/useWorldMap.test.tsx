import { act, renderHook } from "@testing-library/react";
import { useCallback, useRef, useState } from "react";
import { describe, expect, it } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import {
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
} from "../application/plannedOpenWorldView";
import { defaultGameState } from "../application/progression";
import {
  createMapCheckpoint,
  decodeMapCheckpoint,
  worldMapKey,
  type MapCheckpoint,
} from "../domain/world/mapDiscovery";
import { useWorldMap, type AcceptedMapPose, type UpdateMapCheckpoint } from "./useWorldMap";
import { TerrainMaterial } from "../domain/terrain";
const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates),
  plan = bound.plan!,
  position = resolvePlannedInitialPose(plan).position;
const generated = selectPlannedOpenWorldView(defaultGameState, bound, position, null, "solglantan");
const key = worldMapKey("map-controller", bound.authority.identity);
const state = { ...defaultGameState, worldPosition: position };
const accepted: AcceptedMapPose = {
  position,
  surfaceY: bound.authority.surfaceHeight(Math.floor(position.x), Math.floor(position.z)),
  read: bound.authority.sampleBase,
  movingMode: "walk",
  yaw: 0,
};

// Model the sole checkpoint owner, recording actual externally committed
// writes without any private storage or synchronous movement mutation.
function useCheckpointOwner(
  worldKey: string,
  initial: MapCheckpoint | null,
  writes: MapCheckpoint[],
) {
  const [checkpoint, setCheckpoint] = useState(initial);
  const current = useRef(initial);
  const updateCheckpoint = useCallback<UpdateMapCheckpoint>(
    (expected, update) => {
      if (expected !== worldKey) return;
      const prior = current.current,
        next = update(prior);
      if (next === prior) return;
      current.current = next;
      if (next) writes.push(next);
      setCheckpoint(next);
    },
    [worldKey, writes],
  );
  return {
    checkpoint,
    ...useWorldMap({ world: generated, worldKey, state, checkpoint, updateCheckpoint }),
  };
}

describe("accepted pose map controller using the single checkpoint owner", () => {
  it("records real visited terrain once, heading changes update only display, selecting a known marker never moves the player", () => {
    const writes: MapCheckpoint[] = [];
    const { result } = renderHook(() => useCheckpointOwner(key, null, writes));
    expect(result.current.view?.bearing).toBeNull();
    expect(result.current.view?.surfaceCells).toEqual([]);
    act(() => result.current.recordAcceptedPose({ ...accepted, read: () => "unready" }));
    expect(writes).toHaveLength(0);
    act(() => result.current.recordAcceptedPose(accepted));
    expect(writes).toHaveLength(1);
    expect(result.current.view?.surfaceCells).toHaveLength(1);
    expect(result.current.view?.bearing).toBe(180);
    const original = result.current.checkpoint;
    act(() => result.current.recordAcceptedPose({ ...accepted, yaw: Math.PI / 2 }));
    expect(result.current.view?.bearing).toBe(90);
    expect(result.current.checkpoint).toBe(original);
    expect(writes).toHaveLength(1);
    act(() => result.current.onSelectDestination("map.site.tulpanfarmen"));
    expect(writes).toHaveLength(1);
    act(() => result.current.onSelectDestination("map.site.solglantan"));
    expect(writes).toHaveLength(2);
    expect(result.current.view?.selectedId).toBe("map.site.solglantan");
    expect(result.current.view?.position).toEqual(position);
    act(() => result.current.onSelectDestination("map.site.solglantan"));
    expect(writes).toHaveLength(2);
    act(() => result.current.onSelectDestination(null));
    expect(writes).toHaveLength(3);
    expect(result.current.view?.selectedId).toBeNull();
  });
  it("bounds underground checkpoint updates and rejects camera/rocket exploration; disconnect cannot link a new tunnel", () => {
    const writes: MapCheckpoint[] = [];
    const { result } = renderHook(() => useCheckpointOwner(key, createMapCheckpoint(key), writes));
    const cave: AcceptedMapPose = {
      ...accepted,
      position: { x: 0, y: -16, z: 0 },
      surfaceY: 0,
      read: () => TerrainMaterial.Air,
    };
    act(() => result.current.recordAcceptedPose(cave));
    expect(writes).toHaveLength(1);
    act(() => result.current.recordAcceptedPose({ ...cave, position: { x: 0.5, y: -16, z: 0 } }));
    expect(writes).toHaveLength(1);
    act(() => result.current.recordAcceptedPose({ ...cave, position: { x: 1, y: -16, z: 0 } }));
    expect(writes).toHaveLength(2);
    expect(result.current.checkpoint?.discovery.caves[1].previous).toEqual(cave.position);
    act(() => result.current.recordAcceptedPose({ ...cave, read: null, movingMode: "rocket" }));
    expect(writes).toHaveLength(3);
    act(() => result.current.recordAcceptedPose({ ...cave, position: { x: 2, y: -16, z: 0 } }));
    expect(result.current.checkpoint?.discovery.caves[2].previous).toBeNull();
    expect(result.current.view?.surfaceCells).toEqual([]);
  });
  it("clears a syntactically valid restored hidden selection before it could become a future waypoint", () => {
    const writes: MapCheckpoint[] = [];
    const restored = { ...createMapCheckpoint(key), selectedId: "map.site.tulpanfarmen" };
    const { result } = renderHook(() => useCheckpointOwner(key, restored, writes));
    expect(result.current.view?.selectedId).toBeNull();
    expect(result.current.checkpoint?.selectedId).toBeNull();
    expect(writes).toHaveLength(1);
  });
  it("restores exact scoped checkpoint, validates selected syntax and never leaks stale map or pose into another world", () => {
    const writes: MapCheckpoint[] = [];
    const { result, rerender } = renderHook(
      ({ worldKey }) => useCheckpointOwner(worldKey, null, writes),
      {
        initialProps: { worldKey: key },
      },
    );
    act(() => result.current.recordAcceptedPose(accepted));
    act(() => result.current.onSelectDestination("map.site.hub"));
    const saved = JSON.parse(JSON.stringify(result.current.checkpoint));
    const restored = decodeMapCheckpoint(saved, key)!;
    expect(restored.selectedId).toBe("map.site.hub");
    expect(restored.discovery.last).toBeNull();
    expect(decodeMapCheckpoint(saved, key + "-other")).toBeNull();
    expect(
      decodeMapCheckpoint({ ...saved, selectedId: "secret-invalid" }, key)?.selectedId,
    ).toBeNull();
    rerender({ worldKey: key + "-different" });
    expect(result.current.view?.selectedId).toBeNull();
    expect(result.current.view?.bearing).toBeNull();
    expect(result.current.view?.surfaceCells).toEqual([]);
    act(() => result.current.recordAcceptedPose(accepted));
    expect(writes).toHaveLength(2); // stale checkpoint never overwritten by another world
  });
});
