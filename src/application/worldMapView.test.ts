import { describe, it, expect } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { resolvePlannedInitialPose, selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { defaultGameState } from "./progression";
import {
  actualMapRoads,
  actualMapSites,
  worldMapKey,
  buildWorldMapView,
  yawToMapBearing,
  mapBearingTo,
  cardinalLabel,
} from "./worldMapView";
import { createMapDiscovery, recordMapVisit } from "../domain/world/mapDiscovery";
import { chunkFeatures, TerrainMaterial } from "../domain/terrain";
import { advanceTerrainAvatar, createTerrainAvatar } from "../domain/world/terrainCollision";

const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates),
  plan = bound.plan!,
  spawn = resolvePlannedInitialPose(plan).position;
const key = worldMapKey("map-fixture", bound.authority.identity),
  read = bound.authority.sampleBase;
const generated = selectPlannedOpenWorldView(defaultGameState, bound, spawn, null, "solglantan");
const options = {
  world: generated,
  state: defaultGameState,
  worldKey: key,
  position: spawn,
  surfaceY: bound.authority.surfaceHeight(Math.floor(spawn.x), Math.floor(spawn.z)),
  movingMode: "walk" as const,
  yaw: 0,
};
describe("real generated V4 world map read model", () => {
  it("shows only actual public locations; loading or selecting a future hidden marker cannot reveal it", () => {
    const discovery = createMapDiscovery(key);
    const empty = buildWorldMapView({ ...options, discovery, selectedId: "map.site.tulpanfarmen" });
    expect(empty.surfaceCells).toEqual([]);
    expect(empty.roads).toEqual([]);
    expect(empty.caveVisits).toEqual([]);
    expect(empty.markers.map((m) => m.id)).toEqual([
      "map.site.hub",
      "map.site.solglantan",
      "map.site.apple-pasture",
      "map.site.apple-orchard",
      "map.site.apple-farm",
    ]);
    const home = empty.markers.find((m) => m.id === "map.site.apple-farm")!;
    expect(home.label).toBe("Äppelgläntans gård");
    expect(home.position).toEqual(
      generated.activities.targets.find((t) => t.id === "squeaky-drawer")?.approach,
    );
    const homeView = buildWorldMapView({
      ...options,
      discovery,
      position: home.position,
      surfaceY: home.position.y,
      selectedId: home.id,
    });
    expect(homeView.location).toBe("Äppelgläntans gård");
    expect(homeView.selectedId).toBe(home.id);
    expect(empty.markers.find((m) => m.id === "map.site.apple-pasture")?.label).toBe(
      "Äppelgläntans djurhage",
    );
    expect(empty.selectedId).toBeNull();
    expect(empty.goalId).toBe("map.site.solglantan");
    expect(empty.markers.find((m) => m.id === "map.site.solglantan")?.position).toEqual(
      plan.sites.find((s) => s.record.roleId === "solglantan")?.entry,
    );
    expect(JSON.stringify(empty)).not.toContain("gold-rune-cart");
    expect(JSON.stringify(empty)).not.toContain("Tulpanfarmen");
    const selected = buildWorldMapView({ ...options, discovery, selectedId: "map.site.hub" });
    expect(selected.selectedId).toBe("map.site.hub");
    expect(selected.position).toEqual(spawn);
    expect(() =>
      buildWorldMapView({ ...options, discovery: createMapDiscovery("other") }),
    ).toThrow();
  });
  it("records actual accepted avatar movement and renders only visited road patches", () => {
    const hub = plan.sites.find((s) => s.record.roleId === "hub")!;
    // This test specifically inspects the actual road survey along the hub entrance.
    // New games now begin at the farm courtyard, off this road track.
    const roadStart = hub.entry;
    let avatar = createTerrainAvatar([roadStart.x, roadStart.y + 0.001, roadStart.z]),
      discovery = createMapDiscovery(key);
    const dx = hub.exit.x - hub.entry.x,
      dz = hub.exit.z - hub.entry.z,
      n = Math.hypot(dx, dz);
    for (let i = 0; i < 220; i++) {
      const next = advanceTerrainAvatar(
        read,
        avatar,
        { x: dx / n, z: dz / n, jump: false },
        1 / 60,
      );
      avatar = next.avatar;
      const position = { x: avatar.feet[0], y: avatar.feet[1], z: avatar.feet[2] };
      discovery = recordMapVisit(discovery, {
        position,
        surfaceY: bound.authority.surfaceHeight(Math.floor(position.x), Math.floor(position.z)),
        read,
        movingMode: "walk",
        roads: actualMapRoads(generated.view),
        sites: actualMapSites(generated),
      });
    }
    expect(Math.hypot(avatar.feet[0] - roadStart.x, avatar.feet[2] - roadStart.z)).toBeGreaterThan(
      8,
    );
    const view = buildWorldMapView({
      ...options,
      discovery,
      position: { x: avatar.feet[0], y: avatar.feet[1], z: avatar.feet[2] },
    });
    expect(view.surfaceCells.length).toBeGreaterThanOrEqual(2);
    expect(view.roads.length).toBeGreaterThan(0);
    expect(view.tracks.length).toBeGreaterThan(1);
    expect(view.markers.find((m) => m.id === "map.site.hub")?.visited).toBe(true);
  });
  it("uses only visited actual underground points, never a generated undiscovered cave outline", () => {
    const raw = { seed: 12345, generatorVersion: 3 } as const;
    const features = [];
    for (let x = -4; x <= 4; x++)
      for (let z = -4; z <= 4; z++)
        for (let y = -2; y <= 0; y++) features.push(...chunkFeatures(raw, [x, y, z]));
    const chamber = features.find(
      (f) =>
        f.kind === "chamber" &&
        read(f.from) === TerrainMaterial.Air &&
        bound.authority.surfaceHeight(f.from[0], f.from[2]) - f.from[1] > 5,
    );
    expect(chamber).toBeDefined();
    const c = chamber!.from,
      p = { x: c[0] + 0.5, y: c[1] + 0.5, z: c[2] + 0.5 },
      surfaceY = bound.authority.surfaceHeight(c[0], c[2]);
    const empty = createMapDiscovery(key);
    const initial = buildWorldMapView({
      ...options,
      position: p,
      surfaceY,
      movingMode: "drill",
      discovery: empty,
    });
    expect(initial.layer).toBe("cave");
    expect(initial.caveVisits).toEqual([]);
    expect(initial.goalBearing).toBeNull();
    const a = recordMapVisit(empty, {
      position: p,
      surfaceY,
      read,
      movingMode: "drill",
      roads: actualMapRoads(generated.view),
      sites: actualMapSites(generated),
    });
    const next = { ...p, x: p.x + 1 };
    const b = recordMapVisit(a, {
      position: next,
      surfaceY,
      read,
      movingMode: "drill",
      roads: [],
      sites: [],
    });
    const map = buildWorldMapView({
      ...options,
      position: next,
      surfaceY,
      movingMode: "drill",
      discovery: b,
    });
    expect(map.caveVisits).toHaveLength(2);
    expect(map.caveVisits[1].previous).toEqual(p);
    expect(map.surfaceCells).toEqual([]);
    expect(map.roads).toEqual([]);
    expect(map.depth).toBeGreaterThan(5);
  });
  it("uses true world yaw and Swedish cardinal directions", () => {
    expect([0, Math.PI / 2, Math.PI, -Math.PI / 2].map(yawToMapBearing)).toEqual([180, 90, 0, 270]);
    expect([0, 90, 180, 270].map(cardinalLabel)).toEqual(["N", "Ö", "S", "V"]);
    expect(mapBearingTo({ x: 0, z: 0 }, { x: 1, z: 0 })).toBe(90);
    expect(mapBearingTo({ x: 0, z: 0 }, { x: 0, z: -1 })).toBe(0);
    expect(yawToMapBearing(null)).toBeNull();
  });
});
