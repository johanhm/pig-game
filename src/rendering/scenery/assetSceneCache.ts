import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

type SceneLoader = (url: string) => Promise<THREE.Object3D>;
type SceneDisposer = (scene: THREE.Object3D) => void;

interface Entry {
  readonly url: string;
  ready: Promise<THREE.Object3D>;
  references: number;
  lastIdle: number;
  scene?: THREE.Object3D;
  timer?: ReturnType<typeof setTimeout>;
  evicted: boolean;
}
interface SceneLease {
  readonly ready: Promise<THREE.Object3D>;
  readonly release: () => void;
}

export function disposeAssetScene(scene: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (object.geometry instanceof THREE.BufferGeometry) geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof THREE.Material)) continue;
      materials.add(material);
      for (const property of Object.values(material))
        if (property instanceof THREE.Texture) textures.add(property);
    }
  });
  geometries.forEach((value) => value.dispose());
  materials.forEach((value) => value.dispose());
  textures.forEach((value) => value.dispose());
}

/** Bounded, reference-counted source scenes. Object clones share immutable GLB
 * geometry/materials. Eviction is delayed for edge traversals and React StrictMode.
 * A late GLB result after last release cannot leak source GPU resources. */
export class AssetSceneCache {
  private entries = new Map<string, Entry>();
  private idleCounter = 0;

  constructor(
    private readonly loader: SceneLoader,
    private readonly disposer: SceneDisposer = disposeAssetScene,
    private readonly idleMs = 12_000,
    private readonly maxIdle = 24,
  ) {}

  get size(): number {
    return this.entries.size;
  }

  private evict(entry: Entry) {
    if (entry.references > 0 || entry.evicted) return;
    entry.evicted = true;
    if (entry.timer !== undefined) clearTimeout(entry.timer);
    if (this.entries.get(entry.url) === entry) this.entries.delete(entry.url);
    if (entry.scene) this.disposer(entry.scene);
  }

  private trim() {
    const idle = [...this.entries.values()]
      .filter((entry) => entry.references === 0)
      .sort((a, b) => a.lastIdle - b.lastIdle);
    for (const entry of idle.slice(0, Math.max(0, idle.length - this.maxIdle))) this.evict(entry);
  }

  acquire(url: string): SceneLease {
    let entry = this.entries.get(url);
    if (!entry) {
      // The entry exists before a loader promise settles, so concurrent leases
      // share the request even when its loader resolves synchronously.
      const created: Entry = {
        url,
        ready: Promise.resolve().then(() => this.loader(url)),
        references: 0,
        lastIdle: 0,
        evicted: false,
      };
      created.ready = created.ready.then(
        (scene) => {
          if (created.evicted) this.disposer(scene);
          else created.scene = scene;
          return scene;
        },
        (error: unknown) => {
          if (this.entries.get(url) === created) this.entries.delete(url);
          if (created.timer !== undefined) clearTimeout(created.timer);
          created.evicted = true; // Re-entering can retry rather than cache a failed promise.
          throw error;
        },
      );
      this.entries.set(url, created);
      entry = created;
    }
    const leased = entry;
    if (leased.timer !== undefined) clearTimeout(leased.timer);
    leased.timer = undefined;
    leased.references++;
    let released = false;
    return {
      ready: leased.ready,
      release: () => {
        if (released) return;
        released = true;
        leased.references--;
        if (leased.references !== 0 || leased.evicted) return;
        leased.lastIdle = ++this.idleCounter;
        leased.timer = setTimeout(() => this.evict(leased), this.idleMs);
        this.trim();
      },
    };
  }
}

/** Static self-contained models, no animation skeleton ownership. Instances are
 * independent transform trees; only an explicit named material override clones
 * materials, so a placement cannot recolor another or mutate the source cache. */
export function cloneAssetInstance(
  source: THREE.Object3D,
  overrides: Readonly<Record<string, string>> = {},
  lod: "high" | "medium" | "low" = "high",
): { object: THREE.Object3D; dispose: () => void } {
  const object = source.clone(true);
  const owned = new Map<THREE.Material, THREE.Material>();
  const materialFor = (material: THREE.Material): THREE.Material => {
    const color = overrides[material.name];
    if (!color || !(material instanceof THREE.MeshStandardMaterial)) return material;
    const existing = owned.get(material);
    if (existing) return existing;
    const clone = material.clone();
    clone.color.set(color);
    owned.set(material, clone);
    return clone;
  };
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    node.castShadow = lod === "high";
    node.receiveShadow = lod !== "low";
    node.material = Array.isArray(node.material)
      ? node.material.map(materialFor)
      : materialFor(node.material);
  });
  return { object, dispose: () => owned.forEach((material) => material.dispose()) };
}

const loader = new GLTFLoader();
export const propSceneCache = new AssetSceneCache(
  async (url) => (await loader.loadAsync(url)).scene,
);
