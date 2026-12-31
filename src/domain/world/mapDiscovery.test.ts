import { describe, it, expect } from "vitest";
import { TerrainMaterial, type CellCoord } from "../terrain";
import {
  createMapDiscovery,
  decodeMapDiscovery,
  recordMapVisit,
  mapLayerAt,
  knownRoadSegments,
  mapCellAt,
  mapCellKey,
  type MapVisitObservation,
} from "./mapDiscovery";
const read = ([, y]: CellCoord) => (y >= 0 ? TerrainMaterial.Air : TerrainMaterial.Stone);
const key = "test-world|v4|45|sitebase.v2.example";
const options: MapVisitObservation = {
  position: { x: 1, y: 0, z: 1 },
  surfaceY: 0,
  read,
  movingMode: "walk",
  roads: [{ id: "actual.road", from: { x: -18, z: 1 }, to: { x: 30, z: 1 } }],
  sites: [
    { id: "map.site.hub", label: "Önkis landsväg", position: { x: 0, y: 0, z: 0 }, kind: "hub" },
    {
      id: "map.site.hidden",
      label: "Avlägsen gård",
      position: { x: 100, y: 0, z: 100 },
      kind: "farm",
    },
  ],
};
describe("authoritative bounded exploration memory", () => {
  it("discovers only real ready visited cells and clips road geometry to those cells", () => {
    const initial = createMapDiscovery(key);
    const unknown = recordMapVisit(initial, { ...options, read: () => "unready" });
    expect(unknown).toBe(initial);
    const visited = recordMapVisit(initial, options);
    expect(visited.surfaceOrder).toEqual(["0,0"]);
    expect(visited.surfaceCells["0,0"].elevation).toBe(0);
    expect(visited.roadOrder).toEqual(["actual.road@0,0"]);
    expect(visited.roads["actual.road@0,0"]).toEqual({
      id: "actual.road@0,0",
      from: { x: 0, z: 1 },
      to: { x: 8, z: 1 },
    });
    expect(visited.sites.map((s) => s.id)).toEqual(["map.site.hub"]);
    expect(recordMapVisit(visited, options)).toBe(visited);
    const west = recordMapVisit(visited, { ...options, position: { x: -2, y: 0, z: 1 } });
    expect(west.surfaceOrder).toEqual(["0,0", "-1,0"]);
    expect(knownRoadSegments(options.roads, west.surfaceCells)).toEqual([
      { id: "actual.road@-1,0", from: { x: -8, z: 1 }, to: { x: 0, z: 1 } },
      { id: "actual.road@0,0", from: { x: 0, z: 1 }, to: { x: 8, z: 1 } },
    ]);
    expect(mapCellAt({ x: -0.01, z: -8.1 })).toEqual([-1, -2]);
    expect(mapCellKey(-1, -2)).toBe("-1,-2");
    expect(
      recordMapVisit(west, { ...options, movingMode: "rocket", position: { x: 90, y: 100, z: 90 } })
        .surfaceOrder,
    ).toEqual(west.surfaceOrder);
  });
  it("records actual short connected cave visits only when read Air; no unknown or discontinuity connection", () => {
    const air = () => TerrainMaterial.Air;
    const a = recordMapVisit(createMapDiscovery(key), {
      ...options,
      read: air,
      position: { x: 0, y: -16, z: 0 },
    });
    expect(a.caves).toHaveLength(1);
    expect(a.surfaceOrder).toEqual([]);
    const b = recordMapVisit(a, { ...options, read: air, position: { x: 1, y: -16, z: 0 } });
    expect(b.caves[1].previous).toEqual(a.caves[0].position);
    const blocked = recordMapVisit(b, {
      ...options,
      read: () => TerrainMaterial.Stone,
      position: { x: 2, y: -16, z: 0 },
    });
    expect(blocked.caves).toEqual(b.caves);
    expect(blocked.last).toBeNull();
    const c = recordMapVisit(blocked, { ...options, read: air, position: { x: 3, y: -16, z: 0 } });
    expect(c.caves[2].previous).toBeNull();
    const d = recordMapVisit(c, { ...options, read: air, position: { x: 100, y: -16, z: 0 } });
    expect(d.caves[3].previous).toBeNull();
    expect(mapLayerAt({ x: 0, y: -16, z: 0 }, 0, "walk")).toBe("cave");
    expect(mapLayerAt({ x: 0, y: 20, z: 0 }, 0, "rocket")).toBe("unknown");
  });
  it("restores only the exact current world checkpoint and rejects corrupt/clipped-road violations", () => {
    const saved = recordMapVisit(createMapDiscovery(key), options);
    const raw = JSON.parse(JSON.stringify(saved));
    expect(decodeMapDiscovery(raw, key)).toEqual({ ...saved, last: null });
    expect(decodeMapDiscovery(raw, key + "-other")).toBeNull();
    expect(decodeMapDiscovery({ ...raw, schemaVersion: 9 }, key)).toBeNull();
    const roadId = saved.roadOrder[0];
    expect(
      decodeMapDiscovery(
        { ...saved, roads: { [roadId]: { ...saved.roads[roadId], to: { x: 99, z: 1 } } } },
        key,
      ),
    ).toBeNull();
    expect(decodeMapDiscovery({ ...saved, surfaceOrder: ["0,0", "0,0"] }, key)).toBeNull();
  });
});
