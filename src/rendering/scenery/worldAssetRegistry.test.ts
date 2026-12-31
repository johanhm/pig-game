import * as THREE from "three";
import { readFileSync } from "node:fs";
import { selectOpenWorldView } from "../../application/openWorldView";
import { defaultGameState } from "../../application/progression";
import { environmentAssets } from "../../content/world/environmentAssets";
import type { AssetManifest, AssetManifestEntry } from "../../domain/world/types";
import { createAppleTreeGeometry, createGreenhouseGeometry } from "./environmentGeometry";
import {
  nativeYawCorrection,
  placementDistance,
  placementSeed,
  propModelUrl,
  selectAssetLod,
  selectPlacementRenders,
} from "./worldAssetRegistry";
import { AssetSceneCache, cloneAssetInstance, disposeAssetScene } from "./assetSceneCache";

const manifest = JSON.parse(
  readFileSync("public/assets/models/props/manifest.json", "utf8"),
) as AssetManifest;
const assets = [...manifest.entries, ...environmentAssets];
const fixture = manifest.entries[0];

describe("world registry selection", () => {
  it("uses the actual physical world view, skips legacy bridges and binds only the active canonical stage", () => {
    const focus = { x: 7.5, y: 0, z: 7 };
    const view = selectOpenWorldView(defaultGameState, focus, null, "gold");
    const selected = selectPlacementRenders(view, assets, focus);
    expect(selected.length).toBeGreaterThan(10);
    expect(selected.some(({ placement }) => placement.renderOwnership === "legacy-bridge")).toBe(
      false,
    );
    const photo = selected.find(({ placement }) => placement.entityId === "marker.gold-photo");
    expect(photo?.interaction?.id).toBe("evidence.gold-photo");
    expect(photo?.interaction).toBe(
      view.worldScene.interactables.find(({ id }) => id === "evidence.gold-photo"),
    );
    expect(selected.some(({ placement }) => placement.entityId.startsWith("marker.tulp"))).toBe(
      false,
    );
    const withoutStage = selectOpenWorldView(defaultGameState, focus);
    expect(
      selectPlacementRenders(withoutStage, assets, focus).some(({ placement }) =>
        placement.entityId.startsWith("marker."),
      ),
    ).toBe(false);
    const staleView = { ...view, worldScene: { ...view.worldScene, interactables: [] } };
    expect(
      selectPlacementRenders(staleView, assets, focus).some(({ placement }) =>
        placement.entityId.startsWith("marker."),
      ),
    ).toBe(false);
  });

  it("culls distant placements and uses footprint distance and hysteresis, not camera height", () => {
    const focus = { x: 0, y: 0, z: 0 };
    const view = selectOpenWorldView(defaultGameState, focus);
    expect(selectPlacementRenders(view, assets, { x: 9999, y: 0, z: 9999 })).toEqual([]);
    const p = view.placements.find(({ assetId }) => assetId === fixture.assetId)!;
    const at = { x: p.pose.position[0], y: 400, z: p.pose.position[2] };
    expect(placementDistance(fixture, p, at)).toBe(0);
    expect(selectAssetLod(fixture, 18)?.level).toBe("high");
    expect(selectAssetLod(fixture, 19, "high")?.level).toBe("high");
    expect(selectAssetLod(fixture, 20.01, "high")?.level).toBe("medium");
    expect(selectAssetLod(fixture, 17, "medium")?.level).toBe("medium");
    expect(selectAssetLod(fixture, 15, "medium")?.level).toBe("high");
    expect(selectAssetLod(fixture, 123, "low")).toBeUndefined();
    expect(selectAssetLod(fixture, NaN)).toBeUndefined();
  });

  it("uses deterministic entity seeds and a single canonical orientation correction", () => {
    expect(placementSeed("orchard.one")).toBe(placementSeed("orchard.one"));
    expect(placementSeed("orchard.one")).not.toBe(placementSeed("orchard.two"));
    expect(nativeYawCorrection(fixture)).toBe(0);
    const plusX: AssetManifestEntry = { ...fixture, origin: { ...fixture.origin, forward: "+X" } };
    expect(nativeYawCorrection(plusX)).toBe(-Math.PI / 2);
  });

  it("resolves exact GLB sources under the Pages base and refuses path/external escapes", () => {
    expect(propModelUrl("crate.high.glb", "/pig-game/", "https://example.test/pig-game/")).toBe(
      "https://example.test/pig-game/assets/models/props/crate.high.glb",
    );
    expect(propModelUrl("crate.low.glb", "/", "http://localhost:5173/")).toBe(
      "http://localhost:5173/assets/models/props/crate.low.glb",
    );
    for (const bad of [
      "../crate.high.glb",
      "foo/crate.high.glb",
      "/crate.high.glb",
      "https://else.test/crate.high.glb",
      "crate.high.glb?x=1",
      "%2e%2e.high.glb",
    ])
      expect(() => propModelUrl(bad, "/pig-game/", "https://example.test/pig-game/")).toThrow();
    expect(() =>
      propModelUrl("crate.high.glb", "https://else.test/", "https://example.test/"),
    ).toThrow();
  });

  it("checks measured orchard geometry against every catalog LOD and placement-derived seed", () => {
    const orchard = environmentAssets.find(({ assetId }) => assetId === "nature.apple-tree")!;
    const greenhouse = environmentAssets.find(({ assetId }) => assetId === "building.greenhouse")!;
    const view = selectOpenWorldView(defaultGameState, { x: 100, y: 0, z: -80 });
    const seeds = view.placements
      .filter(({ assetId }) => assetId === orchard.assetId)
      .map(({ entityId }) => placementSeed(entityId));
    expect(seeds.length).toBe(4);
    function check(entry: AssetManifestEntry, geometries: THREE.BufferGeometry[], budget: number) {
      const bounds = new THREE.Box3();
      let count = 0;
      for (const g of geometries) {
        g.computeBoundingBox();
        bounds.union(g.boundingBox!);
        count += (g.index?.count ?? g.getAttribute("position").count) / 3;
        g.dispose();
      }
      expect(count).toBeLessThanOrEqual(budget);
      [bounds.min.x, bounds.min.y, bounds.min.z].forEach((value, dimension) =>
        expect(value).toBeGreaterThanOrEqual(entry.localBounds.min[dimension] - 1e-5),
      );
      [bounds.max.x, bounds.max.y, bounds.max.z].forEach((value, dimension) =>
        expect(value).toBeLessThanOrEqual(entry.localBounds.max[dimension] + 1e-5),
      );
    }
    for (const lod of orchard.lods)
      for (const seed of seeds)
        check(orchard, [createAppleTreeGeometry(lod.level, seed)], lod.triangleBudget);
    for (const lod of greenhouse.lods) {
      const g = createGreenhouseGeometry(lod.level);
      check(greenhouse, [g.frame, g.glass], lod.triangleBudget);
    }
  });
});

describe("registry GLB resource ownership", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function model() {
    const scene = new THREE.Group();
    const geometry = new THREE.BoxGeometry();
    const material = new THREE.MeshStandardMaterial({ color: "#ffffff" });
    material.name = "palette";
    scene.add(new THREE.Mesh(geometry, material));
    return { scene, geometry, material };
  }

  it("shares one load and delays disposal until last release, then permits reload", async () => {
    const loaded = model();
    const dispose = vi.fn(disposeAssetScene);
    const loader = vi.fn(async () => loaded.scene);
    const cache = new AssetSceneCache(loader, dispose, 30, 2);
    const a = cache.acquire("prop");
    const b = cache.acquire("prop");
    expect(await a.ready).toBe(await b.ready);
    expect(loader).toHaveBeenCalledTimes(1);
    a.release();
    vi.advanceTimersByTime(35);
    expect(dispose).not.toHaveBeenCalled();
    b.release();
    b.release();
    vi.advanceTimersByTime(20);
    const c = cache.acquire("prop");
    expect(await c.ready).toBe(loaded.scene);
    expect(loader).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(30);
    expect(dispose).not.toHaveBeenCalled();
    c.release();
    vi.advanceTimersByTime(30);
    expect(dispose).toHaveBeenCalledOnce();
    expect(cache.size).toBe(0);
  });

  it("disposes a pending result after eviction and limits idle entries without evicting active ones", async () => {
    let finish!: (value: THREE.Object3D) => void;
    const pending = new Promise<THREE.Object3D>((resolve) => {
      finish = resolve;
    });
    const late = model().scene;
    const dispose = vi.fn();
    const cache = new AssetSceneCache(
      async (url) => (url === "pending" ? pending : model().scene),
      dispose,
      80,
      1,
    );
    const active = cache.acquire("active");
    await active.ready;
    const one = cache.acquire("pending");
    one.release();
    const two = cache.acquire("other");
    await two.ready;
    two.release();
    expect(cache.size).toBe(2); // active plus last idle, pending evicted
    finish(late);
    await one.ready;
    expect(dispose).toHaveBeenCalledWith(late);
    vi.advanceTimersByTime(80);
    expect(cache.size).toBe(1);
    active.release();
    vi.advanceTimersByTime(80);
    expect(cache.size).toBe(0);
  });

  it("releases a failed request and lets the next entry retry", async () => {
    const loader = vi
      .fn<(_: string) => Promise<THREE.Object3D>>()
      .mockRejectedValueOnce(new Error("load failed"))
      .mockResolvedValueOnce(model().scene);
    const cache = new AssetSceneCache(loader, vi.fn(), 10);
    const first = cache.acquire("prop");
    await expect(first.ready).rejects.toThrow("load failed");
    first.release();
    expect(cache.size).toBe(0);
    const second = cache.acquire("prop");
    await expect(second.ready).resolves.toBeInstanceOf(THREE.Group);
    second.release();
    vi.advanceTimersByTime(10);
  });

  it("creates independent transforms, shares geometry, owns only overridden materials", () => {
    const { scene, geometry, material } = model();
    const geometryDisposed = vi.fn();
    const sharedMaterialDisposed = vi.fn();
    geometry.addEventListener("dispose", geometryDisposed);
    material.addEventListener("dispose", sharedMaterialDisposed);
    const red = cloneAssetInstance(scene, { palette: "#ff0000" }, "high");
    const base = cloneAssetInstance(scene, {}, "low");
    const redMesh = red.object.children[0] as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    const baseMesh = base.object.children[0] as THREE.Mesh<
      THREE.BufferGeometry,
      THREE.MeshStandardMaterial
    >;
    expect(redMesh).not.toBe(baseMesh);
    expect(redMesh.geometry).toBe(geometry);
    expect(baseMesh.geometry).toBe(geometry);
    expect(redMesh.material).not.toBe(material);
    expect(redMesh.material.color.getHexString()).toBe("ff0000");
    expect(baseMesh.material.color.getHexString()).toBe("ffffff");
    expect(redMesh.castShadow).toBe(true);
    expect(baseMesh.castShadow).toBe(false);
    const cloneDisposed = vi.fn();
    redMesh.material.addEventListener("dispose", cloneDisposed);
    red.dispose();
    base.dispose();
    expect(cloneDisposed).toHaveBeenCalledOnce();
    expect(sharedMaterialDisposed).not.toHaveBeenCalled();
    expect(geometryDisposed).not.toHaveBeenCalled();
    disposeAssetScene(scene);
    expect(sharedMaterialDisposed).toHaveBeenCalledOnce();
    expect(geometryDisposed).toHaveBeenCalledOnce();
  });
});
