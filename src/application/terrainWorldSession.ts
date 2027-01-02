import {
  applyHandTool,
  type DrillResult,
  type MiningResult,
  type MiningTool,
} from "../domain/mining";
import {
  chunkKey,
  isCellCoord,
  splitCell,
  parseChunkKey,
  TerrainMaterial,
  type CellCoord,
  type TerrainJournal,
} from "../domain/terrain";
import type { BootstrapResult } from "../domain/world/bootstrap";
import { bootstrapFailure } from "../domain/world/bootstrap";
import {
  decodeWorldCommit,
  type WorldCommit,
  type WorldObjectDelta,
  type WorldSaveHeader,
  type WorldSnapshot,
} from "../domain/world/persistence";
import {
  sameTerrainIdentity,
  type TerrainAuthority,
  type TerrainIdentity,
} from "../domain/world/terrainAuthority";
import {
  planTerrainMutation,
  type LoadedTerrainSubset,
  type TerrainResourceGrant,
} from "../domain/world/terrainMutation";
import type { CoordinateTuple } from "../domain/world/types";
import type { BootstrappedWorld } from "./proceduralBootstrap";

type Header = WorldSaveHeader<TerrainIdentity>;
type Snapshot = WorldSnapshot<TerrainIdentity, TerrainMaterial>;
export interface TerrainSessionPort {
  loadChunkDeltas(
    worldId: string,
    keys: readonly string[],
  ): Promise<BootstrapResult<{ header: Header; terrain: TerrainJournal }>>;
  loadWorld(worldId: string): Promise<BootstrapResult<Snapshot>>;
  commitWorld(commit: WorldCommit<TerrainMaterial>): Promise<BootstrapResult<Header>>;
}
export type HandToolStatus =
  | "removed"
  | "blocked"
  | "waiting-chunks"
  | "out-of-reach"
  | "wrong-tool"
  | "already-removed"
  | "conflict"
  | "storage-error";
export interface HandToolOutcome {
  readonly status: HandToolStatus;
  readonly grants: readonly TerrainResourceGrant[];
  readonly committed: boolean;
  readonly message?: string;
}
export interface TerrainSessionView {
  readonly header: Header;
  readonly objects: readonly WorldObjectDelta[];
  readonly subset: LoadedTerrainSubset | null;
  readonly dirtyChunks?: readonly string[];
  readonly resourceClaims: readonly string[];
  readonly pending: boolean;
  /** Complete edited XZ chunk columns from latest authoritative full load + CAS. */
  readonly editedColumns: ReadonlySet<string>;
  readonly editedColumnsComplete: boolean;
}
/** Single owner of a pinned read window and commit sequencing. App injects
 * storage, renderer supplies ready keys. No UI, browser or render state inside. */
export class TerrainWorldSession {
  readonly authority: TerrainAuthority;
  private header: Header;
  private claims: readonly string[];
  private objects: readonly WorldObjectDelta[];
  private subset: LoadedTerrainSubset | null = null;
  private dirtyChunks?: readonly string[];
  private windowGeneration = 0;
  private pending = false;
  private editedChunkKeys = new Set<string>();
  private editedColumns: ReadonlySet<string> = new Set();
  private editIndexComplete = true;
  constructor(
    world: BootstrappedWorld,
    private readonly port: TerrainSessionPort,
  ) {
    this.authority = world.authority;
    this.header = world.snapshot.header;
    this.claims = world.snapshot.resourceClaims;
    this.objects = world.snapshot.objects;
    this.setEditedChunks(Object.keys(world.snapshot.terrain.chunks));
  }
  get view(): TerrainSessionView {
    return {
      header: this.header,
      objects: this.objects,
      subset: this.subset,
      dirtyChunks: this.dirtyChunks,
      resourceClaims: this.claims,
      pending: this.pending,
      editedColumns: this.editedColumns,
      editedColumnsComplete: this.editIndexComplete,
    };
  }
  private setEditedChunks(keys: readonly string[]) {
    this.editedChunkKeys = new Set(keys);
    const columns = new Set(
      keys.flatMap((key) => {
        const coord = parseChunkKey(key);
        return coord ? [`${coord[0]},${coord[2]}`] : [];
      }),
    );
    // Repeated excavation in an already-edited column does not change the
    // distant terrain exclusion mask. Preserve its identity so the renderer
    // needn't recompute the full distant mesh coverage on every voxel cut.
    if (
      columns.size !== this.editedColumns.size ||
      [...columns].some((id) => !this.editedColumns.has(id))
    )
      this.editedColumns = columns;
    this.editIndexComplete = true;
  }
  private sameHeader(header: Header): boolean {
    return (
      header.worldId === this.header.worldId &&
      sameTerrainIdentity(header.spec, this.authority.identity) &&
      JSON.stringify(header.sites) === JSON.stringify(this.header.sites)
    );
  }
  private async reconcile(generation: number): Promise<BootstrapResult<void>> {
    const loaded = await this.port
      .loadWorld(this.header.worldId)
      .catch(() =>
        bootstrapFailure(
          "unavailable",
          "Den sparade världen kunde inte läsas för att synkroniseras.",
        ),
      );
    if (generation !== this.windowGeneration)
      return bootstrapFailure(
        "aborted",
        "Synkroniseringen av världen har ersatts av en nyare begäran.",
      );
    if (!loaded.ok) return loaded;
    if (!this.sameHeader(loaded.value.header))
      return bootstrapFailure(
        "conflict",
        "Världens identitet har ändrats. Avsluta redigeringen och ladda om.",
      );
    this.header = loaded.value.header;
    this.claims = loaded.value.resourceClaims;
    this.objects = loaded.value.objects;
    this.setEditedChunks(Object.keys(loaded.value.terrain.chunks));
    this.subset = null;
    this.dirtyChunks = undefined;
    return { ok: true, value: undefined };
  }
  async loadWindow(keys: readonly string[]): Promise<BootstrapResult<TerrainSessionView>> {
    if (this.pending)
      return bootstrapFailure("conflict", "Terrängändringen väntar fortfarande på att sparas.");
    if (keys.length > 256 || keys.some((key) => parseChunkKey(key) === null))
      return bootstrapFailure("invalid", "Ogiltigt terrängområde.");
    const request = ++this.windowGeneration;
    const loaded = await this.port
      .loadChunkDeltas(this.header.worldId, keys)
      .catch(() => bootstrapFailure("unavailable", "Terrängområdet kunde inte läsas."));
    if (request !== this.windowGeneration)
      return bootstrapFailure("aborted", "Terrängområdet har ersatts av en nyare begäran.");
    if (!loaded.ok) {
      this.subset = null;
      this.editIndexComplete = false;
      return loaded;
    }
    const requested = new Set(keys);
    if (
      loaded.value.terrain.revision !== loaded.value.header.terrainRevision ||
      Object.keys(loaded.value.terrain.chunks).some((key) => !requested.has(key))
    ) {
      this.subset = null;
      this.editIndexComplete = false;
      return bootstrapFailure(
        "corrupt",
        "Det inlästa terrängområdet stämmer inte med den sparade versionen.",
      );
    }
    if (!this.sameHeader(loaded.value.header)) {
      this.editIndexComplete = false;
      this.subset = null;
      return bootstrapFailure("conflict", "Terrängområdets identitet har ändrats.");
    }
    if (
      loaded.value.header.revision !== this.header.revision ||
      loaded.value.header.terrainRevision !== this.header.terrainRevision ||
      !this.editIndexComplete
    ) {
      // A second tab or restore committed; reload ledger once, never assume a
      // new window's claims from a prior revision.
      this.subset = null;
      this.editIndexComplete = false;
      const current = await this.reconcile(request);
      if (!current.ok) return current;
      if (request !== this.windowGeneration || this.pending)
        return bootstrapFailure("aborted", "Terrängområdet har ersatts av en nyare begäran.");
      if (
        loaded.value.header.revision !== this.header.revision ||
        loaded.value.header.terrainRevision !== this.header.terrainRevision
      )
        return bootstrapFailure("conflict", "Terrängen ändrades under inläsningen. Försök igen.");
    }
    this.subset = {
      header: loaded.value.header,
      journal: loaded.value.terrain,
      knownKeys: new Set(keys),
    };
    this.dirtyChunks = undefined;
    return { ok: true, value: this.view };
  }
  async dig(
    origin: CoordinateTuple,
    target: CellCoord,
    tool: MiningTool,
    ready: Readonly<Record<string, number>>,
    protectedCellIds: ReadonlySet<string> = new Set(),
    blockedCell?: (cell: CellCoord) => boolean,
    protectedCell?: (cell: CellCoord) => boolean,
  ): Promise<HandToolOutcome> {
    const outcome = (status: HandToolStatus, message?: string): HandToolOutcome => ({
      status,
      grants: [],
      committed: false,
      message,
    });
    if (!isCellCoord(target)) return outcome("blocked");
    if (this.pending || !this.subset) return outcome("waiting-chunks");
    const subset = this.subset;
    if (
      subset.header.revision !== this.header.revision ||
      ready[chunkKey(splitCell(target).chunk)] !== this.header.terrainRevision
    )
      return outcome("waiting-chunks");
    // Intersect renderer attestations and actual queried rows before ray traversal.
    const readyRevisions = Object.fromEntries(
      Object.entries(ready).filter(
        ([key, revision]) => subset.knownKeys.has(key) && revision === subset.journal.revision,
      ),
    );
    const mining = applyHandTool(
      {
        spec: this.authority.identity,
        authority: this.authority,
        journal: subset.journal,
        resourceClaims: this.claims,
      },
      { readyRevisions, protectedCellIds, blockedCell, protectedCell },
      origin,
      target,
      tool,
    );
    if (mining.status !== "removed") return outcome(mining.status);
    return this.commitMiningResult(mining, subset.header.revision, readyRevisions);
  }

  /** Trusted application-domain proof only, not a raw UI mutation endpoint.
   * Recompute exact queried terrain deltas and one-time awards, compare to the
   * domain result, then use the same single CAS/readback owner as hand tools. */
  async commitMiningResult(
    result: MiningResult | DrillResult,
    expectedRevision: number,
    ready: Readonly<Record<string, number>>,
  ): Promise<HandToolOutcome> {
    const subset = this.subset;
    if (
      this.pending ||
      !subset ||
      expectedRevision !== this.header.revision ||
      subset.header.revision !== expectedRevision
    )
      return failedMutation("waiting-chunks");
    if (
      (result.status !== "removed" && result.status !== "excavating") ||
      !sameTerrainIdentity(result.world.spec, this.authority.identity) ||
      result.changedCells.length === 0
    )
      return failedMutation("blocked");
    if (
      result.changedCells.some(
        (cell) =>
          !isCellCoord(cell) ||
          !subset.knownKeys.has(chunkKey(splitCell(cell).chunk)) ||
          ready[chunkKey(splitCell(cell).chunk)] !== this.header.terrainRevision,
      )
    )
      return failedMutation("waiting-chunks");
    const proposed = planTerrainMutation(
      this.authority,
      subset,
      new Set(this.claims),
      result.changedCells.map((cell) => ({ cell, material: TerrainMaterial.Air })),
    );
    if (!proposed.ok || proposed.kind !== "commit")
      return failedMutation("blocked", "Ogiltig terrängändring.");
    if (
      !sameJournal(proposed.journal, result.world.journal) ||
      JSON.stringify(proposed.commit.resourceClaims) !==
        JSON.stringify(result.grants.map((grant) => grant.id).sort()) ||
      !sameClaims(
        [...this.claims, ...proposed.commit.resourceClaims],
        result.world.resourceClaims,
      ) ||
      proposed.grants.some(
        (grant) =>
          !result.grants.some((item) => item.id === grant.id && item.material === grant.material),
      )
    )
      return failedMutation(
        "blocked",
        "Terrängändringen och verktygets resultat stämmer inte överens.",
      );
    return this.commitVerified(
      subset,
      proposed.commit,
      proposed.journal,
      proposed.grants,
      proposed.dirtyChunks,
      this.objects,
    );
  }

  /** Object proposal generated by the authoritative construction/harvest domain
   * against the full object and claim ledger, never forwarded from UI. The
   * terrain revision stays fixed, and the complete ledger is reread after CAS. */
  async commitObjectProposal(commit: WorldCommit<TerrainMaterial>): Promise<HandToolOutcome> {
    const subset = this.subset;
    if (
      this.pending ||
      !subset ||
      commit.expectedRevision !== this.header.revision ||
      subset.header.revision !== this.header.revision
    )
      return failedMutation("waiting-chunks");
    if (
      commit.terrainRevision !== this.header.terrainRevision ||
      commit.chunks.length !== 0 ||
      commit.objects.length !== 1
    )
      return failedMutation("blocked");
    const validated = decodeWorldCommit(this.authority.codec, this.header, commit);
    if (!validated.ok) return failedMutation("blocked", validated.message);
    const mutation = validated.value.objects[0];
    const grants: TerrainResourceGrant[] = [];
    for (const id of validated.value.resourceClaims) {
      // A one-time wood claim may only accompany the matching tree tombstone.
      if (
        this.claims.includes(id) ||
        id !== `tree.${mutation.entityId}` ||
        mutation.value?.kind !== "removed" ||
        this.authority.classifyClaim(id) !== "wood"
      )
        return failedMutation("blocked", "Ogiltig resurstilldelning för föremålet.");
      grants.push({ id, material: "wood" });
    }
    const next = new Map(this.objects.map((item) => [item.entityId, item]));
    if (mutation.value === null) next.delete(mutation.entityId);
    else next.set(mutation.entityId, mutation.value);
    const objects = [...next.values()].sort((a, b) => a.entityId.localeCompare(b.entityId));
    return this.commitVerified(subset, validated.value, subset.journal, grants, [], objects);
  }

  private async commitVerified(
    subset: LoadedTerrainSubset,
    commit: WorldCommit<TerrainMaterial>,
    expectedJournal: TerrainJournal,
    grants: readonly TerrainResourceGrant[],
    dirtyChunks: readonly string[],
    expectedObjects: readonly WorldObjectDelta[],
  ): Promise<HandToolOutcome> {
    this.pending = true;
    this.windowGeneration++;
    let durable = false;
    try {
      const expectedClaims = [...this.claims, ...commit.resourceClaims].sort();
      const committed = await this.port.commitWorld(commit);
      if (!committed.ok) {
        if (committed.kind === "conflict") {
          this.editIndexComplete = false;
          this.subset = null;
          await this.reconcile(this.windowGeneration);
          return failedMutation("conflict", committed.message);
        }
        return failedMutation("storage-error", committed.message);
      }
      durable = true;
      if (
        !this.sameHeader(committed.value) ||
        committed.value.revision !== this.header.revision + 1 ||
        committed.value.terrainRevision !== expectedJournal.revision
      ) {
        this.subset = null;
        this.editIndexComplete = false;
        return {
          ...failedMutation("storage-error", "Den sparade ändringen måste läsas in på nytt."),
          committed: true,
        };
      }
      // Verify exact committed rows and, for object mutations, the complete
      // authoritative object/resource ledger. No optimistic render/pose update.
      let readback: BootstrapResult<{ header: Header; terrain: TerrainJournal }>;
      if (commit.objects.length) {
        const full = await this.port.loadWorld(committed.value.worldId);
        if (!full.ok) readback = full;
        else if (
          !sameClaims(full.value.resourceClaims, expectedClaims) ||
          !sameObjects(full.value.objects, expectedObjects)
        )
          readback = bootstrapFailure(
            "conflict",
            "Den sparade informationen om föremål eller resurser stämmer inte överens.",
          );
        else
          readback = {
            ok: true,
            value: {
              header: full.value.header,
              terrain: {
                revision: full.value.terrain.revision,
                chunks: Object.fromEntries(
                  Object.entries(full.value.terrain.chunks).filter(([key]) =>
                    subset.knownKeys.has(key),
                  ),
                ),
              },
            },
          };
      } else
        readback = await this.port.loadChunkDeltas(committed.value.worldId, [...subset.knownKeys]);
      if (
        !readback.ok ||
        !this.sameHeader(readback.value.header) ||
        readback.value.header.revision !== committed.value.revision ||
        readback.value.header.terrainRevision !== committed.value.terrainRevision ||
        !sameJournal(readback.value.terrain, expectedJournal)
      ) {
        this.subset = null;
        this.dirtyChunks = undefined;
        this.editIndexComplete = false;
        // Leave prior header/ledger so the next loadWindow reconciles full state.
        return {
          ...failedMutation(
            "storage-error",
            "Ändringen är sparad. Ladda om världen innan du förflyttar dig.",
          ),
          committed: true,
        };
      }
      this.header = committed.value;
      this.claims = expectedClaims;
      this.objects = expectedObjects;
      const edited = new Set(this.editedChunkKeys);
      for (const row of commit.chunks) {
        if (row.value === null) edited.delete(row.chunkKey);
        else edited.add(row.chunkKey);
      }
      this.setEditedChunks([...edited]);
      this.subset = {
        header: readback.value.header,
        journal: readback.value.terrain,
        knownKeys: subset.knownKeys,
      };
      this.dirtyChunks = dirtyChunks;
      return { status: "removed", grants, committed: true };
    } catch {
      this.subset = null;
      this.editIndexComplete = false;
      return {
        ...failedMutation(
          "storage-error",
          "Världen kunde inte läsas eller sparas. Ladda om den sparade världen.",
        ),
        committed: durable,
      };
    } finally {
      this.pending = false;
    }
  }
}
function failedMutation(status: HandToolStatus, message?: string): HandToolOutcome {
  return { status, committed: false, grants: [], message };
}
function sameClaims(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}
function sameObjects(a: readonly WorldObjectDelta[], b: readonly WorldObjectDelta[]) {
  const sorted = (items: readonly WorldObjectDelta[]) =>
    [...items].sort((a, b) => a.entityId.localeCompare(b.entityId));
  return JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
}
function sameJournal(a: TerrainJournal, b: TerrainJournal) {
  const keys = Object.keys(a.chunks);
  return (
    a.revision === b.revision &&
    keys.length === Object.keys(b.chunks).length &&
    keys.every((key) => {
      const x = a.chunks[key],
        y = b.chunks[key];
      return (
        !!y &&
        x.revision === y.revision &&
        Object.keys(x.cells).length === Object.keys(y.cells).length &&
        Object.entries(x.cells).every(([cell, value]) => y.cells[cell] === value)
      );
    })
  );
}
