import { BufferAttribute, BufferGeometry, Group, Mesh } from "three";
import type { VoxelMeshBuffers } from "./voxelMesher";
import { createTerrainSurfaceMaterial } from "./terrainVisualMaterial";
import { collectTerrainVisualSamples, type TerrainVisualSample } from "./terrainVisualDetails";
type Position = readonly [number, number, number];
interface ChunkMesh {
  readonly revision: number;
  readonly mesh: Mesh | null;
  readonly samples: readonly TerrainVisualSample[];
}
/** An explicit geometry owner. Replacing, unloading and final disposal all free exactly one old geometry. */
export class ChunkMeshStore {
  readonly group = new Group();
  private readonly surface = createTerrainSurfaceMaterial();
  get material() {
    return this.surface.material;
  }
  private readonly resident = new Map<string, ChunkMesh>();
  private closed = false;
  constructor(private readonly capacity = 96) {
    if (!Number.isInteger(capacity) || capacity < 1)
      throw new Error("Invalid terrain mesh capacity");
  }
  replace(key: string, revision: number, origin: Position, buffers: VoxelMeshBuffers): boolean {
    if (
      this.closed ||
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      origin.some((n) => !Number.isFinite(n))
    )
      return false;
    const old = this.resident.get(key);
    if (old && revision < old.revision) return false;
    if (!old && this.resident.size >= this.capacity) return false;
    const { position, normal, color, index } = buffers;
    if (
      position.length % 3 !== 0 ||
      normal.length !== position.length ||
      color.length !== position.length ||
      index.length % 3 !== 0 ||
      index.some((n) => n >= position.length / 3) ||
      !position.every(Number.isFinite) ||
      !normal.every(Number.isFinite) ||
      !color.every(Number.isFinite)
    )
      throw new Error("Invalid terrain mesh buffers");
    const samples = index.length ? collectTerrainVisualSamples(buffers, origin) : [];
    let mesh: Mesh | null = null;
    if (index.length > 0) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(position, 3));
      geometry.setAttribute("normal", new BufferAttribute(normal, 3));
      geometry.setAttribute("color", new BufferAttribute(color, 3));
      geometry.setIndex(new BufferAttribute(index, 1));
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      mesh = new Mesh(geometry, this.material);
      mesh.name = `terrain:${key}`;
      mesh.position.set(...origin);
      mesh.receiveShadow = true;
      mesh.castShadow = true;
    }
    this.release(key);
    if (mesh) this.group.add(mesh);
    this.resident.set(key, {
      revision,
      mesh,
      samples,
    });
    return true;
  }
  release(key: string): void {
    const old = this.resident.get(key);
    if (old?.mesh) {
      this.group.remove(old.mesh);
      old.mesh.geometry.dispose();
    }
    this.resident.delete(key);
  }
  visualSamples(
    focus: Position,
    radius: number,
    excluded?: ReadonlySet<string>,
  ): readonly TerrainVisualSample[] {
    return [...this.resident].flatMap(([key, { samples }]) =>
      excluded?.has(key)
        ? []
        : samples.filter(
            ({ position }) =>
              Math.hypot(position[0] - focus[0], position[1] - focus[1], position[2] - focus[2]) <=
              radius,
          ),
    );
  }
  get readyKeys(): readonly string[] {
    return [...this.resident.keys()];
  }
  get status() {
    return { resident: this.resident.size, drawable: this.group.children.length };
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    for (const key of this.resident.keys()) this.release(key);
    this.surface.dispose();
  }
}
