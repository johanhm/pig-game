import {
  chunkKey,
  splitCell,
  VOXEL_SIZE,
  type TerrainJournal,
  type TerrainSpec,
} from "../../../domain/terrain";
import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import {
  sameTerrainIdentity,
  isComposedTerrainIdentity,
  type TerrainIdentity,
} from "../../../domain/world/terrainAuthority";
import { BrowserTerrainWorker } from "./browserTerrainWorker";
import { ChunkMeshStore } from "./chunkMeshStore";
import { MeshQueue, type AsyncMeshWorker } from "./meshQueue";
import {
  terrainMeshJob,
  terrainMeshNeighbors,
  type TerrainMeshJob,
  type TerrainMeshResult,
} from "./terrainMeshJob";
import {
  planTerrainStream,
  TERRAIN_MAX_RESIDENT,
  type TerrainStreamTarget,
} from "./terrainStreamPlan";
import type { MeshDetail } from "./voxelMesher";
/** Standalone render adapter. Domain owns terrain data; caller supplies the latest
 * immutable journal + complete dirty-key list on revision changes. Never writes saves. */
export class TerrainStream {
  private readonly store: ChunkMeshStore;
  private readonly spec: TerrainIdentity;
  private readonly queue: MeshQueue<TerrainMeshJob, TerrainMeshResult>;
  private selected = new Map<string, TerrainStreamTarget>();
  private planned: {
    center: string;
    previous: ReadonlyMap<string, TerrainStreamTarget>;
    targets: readonly TerrainStreamTarget[];
    required: readonly string[];
  } | null = null;
  private readonly requested = new Map<string, { detail: MeshDetail; revision: number }>();
  private readonly failures = new Map<string, string>();
  /** Exact dirty edits are visually replaced atomically. Old geometry may be
   * drawn while waiting, but it never attests current collision/readiness. */
  private readonly stale = new Set<string>();
  private lastRevision = -1;
  private closed = false;
  constructor(
    source: TerrainSpec | TerrainDescriptor,
    private readonly capacity = TERRAIN_MAX_RESIDENT,
    workers?: readonly AsyncMeshWorker<TerrainMeshJob, TerrainMeshResult>[],
    private readonly surfaceHeight?: (x: number, z: number) => number,
  ) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > TERRAIN_MAX_RESIDENT)
      throw new RangeError("Invalid terrain stream capacity");
    const descriptor = "identity" in source ? source : undefined;
    this.spec = descriptor?.identity ?? (source as TerrainSpec);
    const owned = workers ?? [
      new BrowserTerrainWorker(descriptor),
      new BrowserTerrainWorker(descriptor),
    ];
    this.store = new ChunkMeshStore(capacity);
    this.queue = new MeshQueue(
      owned,
      (ticket, result) => {
        if (this.selected.has(ticket.job.key)) {
          if (
            !sameTerrainIdentity(result.identity, this.spec) ||
            result.token !== ticket.token ||
            result.key !== ticket.job.key ||
            result.revision !== ticket.job.revision ||
            result.detail !== ticket.job.detail
          )
            throw Error("Unexpected terrain mesh result identity");
          if (!this.store.replace(result.key, result.revision, result.origin, result.buffers))
            throw new Error("Impossible terrain mesh capacity or revision");
          this.stale.delete(result.key);
        }
      },
      (ticket, error) => {
        this.requested.delete(ticket.job.key);
        if (this.stale.has(ticket.job.key)) this.store.release(ticket.job.key);
        this.failures.set(
          ticket.job.key,
          error instanceof Error ? error.message : "Terrain mesh failed",
        );
      },
      Math.min(32, capacity),
      capacity,
    );
  }
  get surfaceMaterial() {
    return this.store.material;
  }
  visualSamples(focus: readonly [number, number, number], radius: number) {
    return this.store.visualSamples(focus, radius, this.stale);
  }
  get group() {
    return this.store.group;
  }
  get status() {
    return {
      ...this.store.status,
      ...this.queue.status,
      selected: this.selected.size,
      failed: this.failures.size,
    };
  }
  /** Visual-only attestation: unchanged residents remain current after a complete
   * dirty-key notification. Collision/simulation readiness must be proven separately. */
  get visualReadyRevisions(): Readonly<Record<string, number>> {
    return Object.fromEntries(
      this.store.readyKeys
        .filter((key) => !this.stale.has(key))
        .map((key) => [key, this.lastRevision]),
    );
  }
  get nearColumns(): ReadonlySet<string> {
    return new Set([...this.selected.values()].map(({ coord }) => `${coord[0]},${coord[2]}`));
  }
  get errors() {
    return [...this.failures.entries()];
  }
  retryFailed() {
    this.failures.clear();
  }
  private plan(focus: readonly [number, number, number]) {
    const center = chunkKey(
      splitCell([
        Math.floor(focus[0] / VOXEL_SIZE),
        Math.floor(focus[1] / VOXEL_SIZE),
        Math.floor(focus[2] / VOXEL_SIZE),
      ]).chunk,
    );
    if (this.planned?.center === center && this.planned.previous === this.selected)
      return this.planned;
    const previous = new Map(Array.from(this.selected, ([key, target]) => [key, target.detail]));
    const targets = planTerrainStream(focus, previous, this.capacity, this.surfaceHeight);
    const required = [
      ...new Set(targets.flatMap((target) => terrainMeshNeighbors(target.coord).map(chunkKey))),
    ].sort();
    return (this.planned = { center, previous: this.selected, targets, required });
  }
  /** Query the full selected core plus six-face halo before streaming. */
  requiredKeys(focus: readonly [number, number, number]): readonly string[] {
    return this.plan(focus).required;
  }
  refresh(
    focus: readonly [number, number, number],
    journal: TerrainJournal,
    dirtyKeys?: readonly string[],
    knownKeys?: ReadonlySet<string>,
  ): void {
    if (this.closed) return;
    if (isComposedTerrainIdentity(this.spec) && !knownKeys)
      throw Error("Composed terrain requires exact loaded core and halo keys");
    if (journal.revision < this.lastRevision)
      throw new Error("Cannot stream older terrain journal");
    // If a notification skips an earlier revision, conservatively invalidate all tracked keys.
    const changed = journal.revision !== this.lastRevision;
    if (changed && this.lastRevision >= 0) {
      const exactEdit = journal.revision === this.lastRevision + 1 && dirtyKeys !== undefined;
      const dirty = new Set(exactEdit ? dirtyKeys : this.selected.keys());
      for (const key of dirty) {
        if (!this.selected.has(key)) continue;
        this.queue.release(key);
        if (exactEdit) this.stale.add(key);
        else {
          this.store.release(key);
          this.stale.delete(key);
        }
        this.requested.delete(key);
        this.failures.delete(key);
      }
    }
    this.lastRevision = journal.revision;
    const targets = this.plan(focus).targets;
    const selection = new Map(targets.map((target) => [target.key, target]));
    for (const key of this.selected.keys())
      if (!selection.has(key)) {
        this.queue.release(key);
        this.store.release(key);
        this.stale.delete(key);
        this.requested.delete(key);
        this.failures.delete(key);
      }
    if (
      selection.size !== this.selected.size ||
      targets.some((target) => this.selected.get(target.key)?.detail !== target.detail)
    )
      this.selected = selection;
    const order = this.stale.size
      ? [
          ...targets.filter((target) => this.stale.has(target.key)),
          ...targets.filter((target) => !this.stale.has(target.key)),
        ]
      : targets;
    for (const target of order) {
      if (
        knownKeys &&
        terrainMeshNeighbors(target.coord).some((coord) => !knownKeys.has(chunkKey(coord)))
      ) {
        this.queue.release(target.key);
        this.store.release(target.key);
        this.stale.delete(target.key);
        this.requested.delete(target.key);
        this.failures.delete(target.key);
        continue;
      }
      const current = this.requested.get(target.key);
      if (current?.detail === target.detail || this.failures.has(target.key)) continue;
      const job = terrainMeshJob(this.spec, target.coord, journal, target.detail);
      if (this.queue.request(job, this.stale.has(target.key)))
        this.requested.set(target.key, { detail: target.detail, revision: journal.revision });
      else this.requested.delete(target.key);
    }
  }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.queue.dispose();
    this.store.dispose();
    this.selected.clear();
    this.planned = null;
    this.requested.clear();
    this.failures.clear();
    this.stale.clear();
  }
}
