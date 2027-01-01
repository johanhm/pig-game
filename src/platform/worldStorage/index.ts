import {
  createWorldSnapshot,
  decodeWorldBackup,
  decodeWorldCommit,
  decodeWorldHeader,
  decodeWorldMetadata,
  decodeWorldSnapshot,
  encodeWorldBackup,
  isWorldId,
  isChunkStorageKey,
  isResourceId,
} from "../../domain/world/persistence";
import type {
  DecodeResult,
  SavedSite,
  TerrainChunkRecord,
  TerrainPersistenceCodec,
  TerrainJournalRecord,
  TerrainSpecIdentity,
  WorldCommit,
  WorldObjectDelta,
  WorldSaveHeader,
  WorldSnapshot,
} from "../../domain/world/persistence";

export const WORLD_STORAGE_NAME = "pig-game-procedural-world";
export const WORLD_STORAGE_DB_VERSION = 1;
const worlds = "worlds",
  chunks = "chunks",
  objects = "objects",
  claims = "resource-claims",
  worldIndex = "worldId";
export type WorldStorageErrorKind =
  | "invalid"
  | "unsupported-version"
  | "not-found"
  | "conflict"
  | "quota"
  | "unavailable"
  | "blocked"
  | "corrupt"
  | "aborted";
export type WorldStorageResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: WorldStorageErrorKind; readonly message: string };
class WorldStorageFailure extends Error {
  constructor(
    readonly kind: WorldStorageErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "WorldStorageFailure";
  }
}
function failure(kind: WorldStorageErrorKind, message: string): WorldStorageResult<never> {
  return { ok: false, kind, message };
}
export function classifyWorldStorageError(error: unknown): WorldStorageResult<never> {
  if (error instanceof WorldStorageFailure) return failure(error.kind, error.message);
  const name =
    typeof error === "object" && error !== null && "name" in error ? error.name : undefined;
  switch (name) {
    case "QuotaExceededError":
      return failure(
        "quota",
        "Lagringsutrymmet för världen är fullt. Ändringarna har inte sparats. Behåll spelet öppet, exportera en säkerhetskopia eller frigör utrymme och försök igen.",
      );
    case "VersionError":
      return failure(
        "unsupported-version",
        "Världens databas skapades av en nyare version. Befintliga data har inte ändrats.",
      );
    case "ConstraintError":
      return failure(
        "conflict",
        "En värld eller ändring med den här identiteten finns redan. Ladda om innan du försöker igen.",
      );
    case "AbortError":
      return failure("aborted", "Sparningen avbröts. Ingen ofullständig ändring har sparats.");
    case "NotFoundError":
      return failure(
        "corrupt",
        "En nödvändig del av världens lagring saknas. Skriv inte över sparningen.",
      );
    case "SecurityError":
    case "InvalidStateError":
    case "NotSupportedError":
      return failure(
        "unavailable",
        "Lokal lagring av världen är inte tillgänglig eller är avstängd. Befintliga sparningar har inte ändrats.",
      );
    default:
      return failure(
        "unavailable",
        "Världens lokala lagring kunde inte nås. Ändringarna har inte bekräftats. Behåll spelet öppet och försök igen.",
      );
  }
}
function unwrap<T>(decoded: DecodeResult<T>): T {
  if (!decoded.ok) throw new WorldStorageFailure(decoded.kind, decoded.message);
  return decoded.value;
}
function request<T>(value: IDBRequest<T>): Promise<T> {
  const pending = new Promise<T>((resolve, reject) => {
    value.onsuccess = () => resolve(value.result);
    value.onerror = () => reject(value.error ?? new DOMException("Request failed", "AbortError"));
  });
  // A later synchronous request can throw (quota, invalid state), aborting already queued
  // requests before Promise.all is assembled. Observe their rejections immediately.
  void pending.catch(() => undefined);
  return pending;
}
function completion(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new DOMException("Transaction aborted", "AbortError"));
    tx.onerror = () => reject(tx.error ?? new DOMException("Transaction failed", "AbortError"));
  });
}
function checkWorldId(worldId: string) {
  if (!isWorldId(worldId)) throw new WorldStorageFailure("invalid", "Ogiltig världsidentitet.");
}
function ensureRevision(revision: number) {
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new WorldStorageFailure("invalid", "Den förväntade versionen är ogiltig.");
}
function nextRevision(revision: number): number {
  ensureRevision(revision);
  if (revision === Number.MAX_SAFE_INTEGER)
    throw new WorldStorageFailure(
      "unsupported-version",
      "Världen har nått gränsen för antalet sparade versioner. Exportera och återställ till en ny värld.",
    );
  return revision + 1;
}
interface ChunkRow<M extends number> {
  worldId: string;
  chunkKey: string;
  value: TerrainChunkRecord<M>;
}
interface ObjectRow {
  worldId: string;
  entityId: string;
  value: WorldObjectDelta;
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export interface OpenWorldStorageOptions {
  readonly name?: string;
  readonly factory?: IDBFactory;
}
export interface RestoreWorldOptions {
  readonly worldId: string;
  /** Omit to create a new destination; explicit CAS required to replace. */ readonly replaceExpectedRevision?: number;
}

/** One DB connection. All world writes, including changed chunks and object tombstones,
 * use a single transaction with an optimistic compare-and-swap revision. No legacy
 * localStorage key or unrelated world is read, modified, or deleted here. */
export class WorldStorage<S extends TerrainSpecIdentity, M extends number> {
  constructor(
    private readonly db: IDBDatabase,
    private readonly codec: TerrainPersistenceCodec<S, M>,
  ) {}
  close() {
    this.db.close();
  }
  private async inTransaction<T>(
    mode: IDBTransactionMode,
    run: (tx: IDBTransaction) => Promise<T>,
  ): Promise<WorldStorageResult<T>> {
    let tx: IDBTransaction | undefined;
    let done: Promise<void> | undefined;
    try {
      tx = this.db.transaction([worlds, chunks, objects, claims], mode);
      done = completion(tx);
      // Attach a handler immediately: a request error can abort before the caller awaits done.
      void done.catch(() => undefined);
      const value = await run(tx);
      await done;
      return { ok: true, value };
    } catch (error) {
      try {
        tx?.abort();
      } catch {
        /* Already completed/aborted. */
      }
      if (done) await done.catch(() => undefined);
      return classifyWorldStorageError(error);
    }
  }
  private async readHeader(
    tx: IDBTransaction,
    worldId: string,
  ): Promise<WorldSaveHeader<S> | null> {
    const stored: unknown = await request(tx.objectStore(worlds).get(worldId));
    if (stored === undefined) return null;
    const result = decodeWorldHeader(this.codec, stored);
    if (!result.ok)
      throw new WorldStorageFailure(
        result.kind === "unsupported-version" ? result.kind : "corrupt",
        result.message,
      );
    if (result.value.worldId !== worldId)
      throw new WorldStorageFailure(
        "corrupt",
        "Den sparade världens identitet stämmer inte överens med dess nyckel.",
      );
    return result.value;
  }
  private async readSnapshot(tx: IDBTransaction, worldId: string): Promise<WorldSnapshot<S, M>> {
    const header = await this.readHeader(tx, worldId);
    if (!header) throw new WorldStorageFailure("not-found", "Världen hittades inte.");
    const [chunkRows, objectRows, claimRows]: [unknown[], unknown[], unknown[]] = await Promise.all(
      [
        request(tx.objectStore(chunks).index(worldIndex).getAll(IDBKeyRange.only(worldId))),
        request(tx.objectStore(objects).index(worldIndex).getAll(IDBKeyRange.only(worldId))),
        request(tx.objectStore(claims).index(worldIndex).getAll(IDBKeyRange.only(worldId))),
      ],
    );
    const terrainRecords: Record<string, unknown> = {};
    const objectValues: unknown[] = [];
    const objectIds = new Set<string>();
    for (const row of chunkRows) {
      if (
        !isRecord(row) ||
        row.worldId !== worldId ||
        typeof row.chunkKey !== "string" ||
        Object.prototype.hasOwnProperty.call(terrainRecords, row.chunkKey)
      )
        throw new WorldStorageFailure(
          "corrupt",
          "Ogiltig eller dubblerad identitet för ett sparat terrängområde.",
        );
      // Do not assign arbitrary untrusted keys to an object's prototype.
      Object.defineProperty(terrainRecords, row.chunkKey, { value: row.value, enumerable: true });
    }
    for (const row of objectRows) {
      if (
        !isRecord(row) ||
        row.worldId !== worldId ||
        typeof row.entityId !== "string" ||
        objectIds.has(row.entityId) ||
        !isRecord(row.value) ||
        row.value.entityId !== row.entityId
      )
        throw new WorldStorageFailure(
          "corrupt",
          "Ogiltig eller dubblerad identitet för ett sparat föremål.",
        );
      objectIds.add(row.entityId);
      objectValues.push(row.value);
    }
    const resourceClaims: string[] = [];
    for (const row of claimRows) {
      if (!isRecord(row) || row.worldId !== worldId || !isResourceId(row.resourceId))
        throw new WorldStorageFailure("corrupt", "Ogiltig identitet för en sparad resurs.");
      resourceClaims.push(row.resourceId);
    }
    const result = decodeWorldSnapshot(this.codec, {
      header,
      terrain: { revision: header.terrainRevision, chunks: terrainRecords },
      objects: objectValues,
      resourceClaims,
    });
    if (!result.ok)
      throw new WorldStorageFailure(
        result.kind === "unsupported-version" ? result.kind : "corrupt",
        result.message,
      );
    return result.value;
  }
  private async writeSnapshot(
    tx: IDBTransaction,
    snapshot: WorldSnapshot<S, M>,
    replace: boolean,
  ): Promise<void> {
    const worldId = snapshot.header.worldId;
    if (replace) {
      const [oldChunks, oldObjects, oldClaims] = await Promise.all([
        request(tx.objectStore(chunks).index(worldIndex).getAllKeys(IDBKeyRange.only(worldId))),
        request(tx.objectStore(objects).index(worldIndex).getAllKeys(IDBKeyRange.only(worldId))),
        request(tx.objectStore(claims).index(worldIndex).getAllKeys(IDBKeyRange.only(worldId))),
      ]);
      await Promise.all([
        ...oldChunks.map((key) => request(tx.objectStore(chunks).delete(key))),
        ...oldObjects.map((key) => request(tx.objectStore(objects).delete(key))),
        ...oldClaims.map((key) => request(tx.objectStore(claims).delete(key))),
      ]);
    }
    const worldRequest = replace
      ? tx.objectStore(worlds).put(snapshot.header)
      : tx.objectStore(worlds).add(snapshot.header);
    const chunkRequests = Object.entries(snapshot.terrain.chunks).map(([chunkKey, value]) =>
      request(tx.objectStore(chunks).put({ worldId, chunkKey, value } satisfies ChunkRow<M>)),
    );
    const objectRequests = snapshot.objects.map((value) =>
      request(
        tx
          .objectStore(objects)
          .put({ worldId, entityId: value.entityId, value } satisfies ObjectRow),
      ),
    );
    const claimRequests = snapshot.resourceClaims.map((resourceId) =>
      request(tx.objectStore(claims).add({ worldId, resourceId })),
    );
    await Promise.all([
      request(worldRequest),
      ...chunkRequests,
      ...objectRequests,
      ...claimRequests,
    ]);
  }
  async createWorld(
    worldId: string,
    spec: S,
    sites: readonly SavedSite[] = [],
  ): Promise<WorldStorageResult<WorldSnapshot<S, M>>> {
    return this.inTransaction("readwrite", async (tx) => {
      checkWorldId(worldId);
      const snapshot = unwrap(createWorldSnapshot(this.codec, worldId, spec, sites));
      if (await this.readHeader(tx, worldId))
        throw new WorldStorageFailure(
          "conflict",
          "Den här världen finns redan. Ingenting har skrivits över.",
        );
      await this.writeSnapshot(tx, snapshot, false);
      return snapshot;
    });
  }
  async loadWorld(worldId: string): Promise<WorldStorageResult<WorldSnapshot<S, M>>> {
    return this.inTransaction("readonly", async (tx) => {
      checkWorldId(worldId);
      return this.readSnapshot(tx, worldId);
    });
  }
  /** Streaming adapter can read just the pinned version and nearby chunk deltas. A
   * consistent revision is returned alongside each sparse subset. Export/loadWorld
   * deliberately read the whole edited snapshot, not generated terrain. */
  async loadWorldHeader(worldId: string): Promise<WorldStorageResult<WorldSaveHeader<S>>> {
    return this.inTransaction("readonly", async (tx) => {
      checkWorldId(worldId);
      const header = await this.readHeader(tx, worldId);
      if (!header) throw new WorldStorageFailure("not-found", "Världen hittades inte.");
      return header;
    });
  }
  async loadChunkDeltas(
    worldId: string,
    keys: readonly string[],
  ): Promise<WorldStorageResult<{ header: WorldSaveHeader<S>; terrain: TerrainJournalRecord<M> }>> {
    return this.inTransaction("readonly", async (tx) => {
      checkWorldId(worldId);
      if (
        keys.length > 256 ||
        keys.some(
          (key) =>
            !isChunkStorageKey(key) || (this.codec.isChunkKey && !this.codec.isChunkKey(key)),
        ) ||
        new Set(keys).size !== keys.length
      )
        throw new WorldStorageFailure(
          "invalid",
          "Ogiltiga, dubblerade eller för många begärda terrängområden.",
        );
      const header = await this.readHeader(tx, worldId);
      if (!header) throw new WorldStorageFailure("not-found", "Världen hittades inte.");
      const store = tx.objectStore(chunks);
      const rows: unknown[] = await Promise.all(
        keys.map((key) => request(store.get([worldId, key]))),
      );
      const found: Record<string, unknown> = {};
      rows.forEach((row, index) => {
        if (row === undefined) return;
        const key = keys[index];
        if (!isRecord(row) || row.worldId !== worldId || row.chunkKey !== key)
          throw new WorldStorageFailure(
            "corrupt",
            "Det sparade terrängområdets identitet stämmer inte överens.",
          );
        found[key] = row.value;
      });
      const terrain = { revision: header.terrainRevision, chunks: found };
      if (!this.codec.validateJournal(header.spec, terrain))
        throw new WorldStorageFailure("corrupt", "Den sparade terrängändringen är ogiltig.");
      return { header, terrain };
    });
  }
  /** Commit only changed sparse rows. A failed write aborts the header and every other row
   * together; success is returned only after IndexedDB's transaction complete event. */
  async commitWorld(commit: WorldCommit<M>): Promise<WorldStorageResult<WorldSaveHeader<S>>> {
    return this.inTransaction("readwrite", async (tx) => {
      checkWorldId(commit.worldId);
      ensureRevision(commit.expectedRevision);
      const header = await this.readHeader(tx, commit.worldId);
      if (!header) throw new WorldStorageFailure("not-found", "Världen hittades inte.");
      if (header.revision !== commit.expectedRevision)
        throw new WorldStorageFailure(
          "conflict",
          "Världen ändrades sedan den här ändringen förbereddes. Ladda om den senaste versionen och försök igen.",
        );
      const changes = unwrap(decodeWorldCommit(this.codec, header, commit));
      if (
        !changes.chunks.length &&
        !changes.objects.length &&
        !changes.resourceClaims.length &&
        changes.terrainRevision === header.terrainRevision
      )
        return header;
      const updated: WorldSaveHeader<S> = {
        ...header,
        revision: nextRevision(header.revision),
        terrainRevision: changes.terrainRevision,
      };
      const chunkStore = tx.objectStore(chunks),
        objectStore = tx.objectStore(objects);
      const chunkRequests = changes.chunks.map(({ chunkKey, value }) =>
        value === null
          ? request(chunkStore.delete([header.worldId, chunkKey]))
          : request(
              chunkStore.put({ worldId: header.worldId, chunkKey, value } satisfies ChunkRow<M>),
            ),
      );
      const objectRequests = changes.objects.map(({ entityId, value }) =>
        value === null
          ? request(objectStore.delete([header.worldId, entityId]))
          : request(
              objectStore.put({ worldId: header.worldId, entityId, value } satisfies ObjectRow),
            ),
      );
      // add, not put: a repeated claim aborts terrain/object/header updates atomically.
      const claimRequests = changes.resourceClaims.map((resourceId) =>
        request(tx.objectStore(claims).add({ worldId: header.worldId, resourceId })),
      );
      await Promise.all([
        ...chunkRequests,
        ...objectRequests,
        ...claimRequests,
        request(tx.objectStore(worlds).put(updated)),
      ]);
      return updated;
    });
  }
  async exportBackup(worldId: string): Promise<WorldStorageResult<string>> {
    const loaded = await this.loadWorld(worldId);
    if (!loaded.ok) return loaded;
    const result = encodeWorldBackup(this.codec, loaded.value);
    return result.ok ? result : failure(result.kind, result.message);
  }
  /** Import new world or explicitly replace only the chosen destination at its expected
   * revision. Unknown schema/generator, malformed backup or stale confirmation cannot write. */
  async restoreBackup(
    text: string,
    options: RestoreWorldOptions,
  ): Promise<WorldStorageResult<WorldSnapshot<S, M>>> {
    const decoded = decodeWorldBackup(this.codec, text);
    if (!decoded.ok) return failure(decoded.kind, decoded.message);
    return this.inTransaction("readwrite", async (tx) => {
      checkWorldId(options.worldId);
      const current = await this.readHeader(tx, options.worldId);
      const expected = options.replaceExpectedRevision;
      if (expected !== undefined) {
        ensureRevision(expected);
        if (!current || current.revision !== expected)
          throw new WorldStorageFailure(
            "conflict",
            "Målet för återställningen har ändrats eller finns inte längre. Ingenting har skrivits över.",
          );
      } else if (current)
        throw new WorldStorageFailure(
          "conflict",
          "Återställ till en ny värld eller bekräfta den aktuella versionen av målvärlden.",
        );
      const revision = current ? nextRevision(current.revision) : 0;
      // A replacement may restore older terrain bytes or even another seed. Keep the
      // destination's terrain epoch monotone so previously queued mesh jobs cannot match it.
      const terrainRevision = current
        ? nextRevision(Math.max(current.terrainRevision, decoded.value.terrain.revision))
        : decoded.value.terrain.revision;
      const snapshot: WorldSnapshot<S, M> = {
        ...decoded.value,
        header: { ...decoded.value.header, worldId: options.worldId, revision, terrainRevision },
        terrain: { ...decoded.value.terrain, revision: terrainRevision },
      };
      await this.writeSnapshot(tx, snapshot, !!current);
      return snapshot;
    });
  }
}

/** Open an existing database or explicitly initialize fresh V1 stores. */
async function openConnection(
  options: OpenWorldStorageOptions,
  allowCreate: boolean,
): Promise<IDBDatabase> {
  const factory = options.factory ?? globalThis.indexedDB;
  if (!factory)
    throw new WorldStorageFailure(
      "unavailable",
      "Webbläsarens databas är inte tillgänglig. Behåll spelet öppet för att inte förlora framsteg.",
    );
  return new Promise<IDBDatabase>((resolve, reject) => {
    const open = factory.open(options.name ?? WORLD_STORAGE_NAME, WORLD_STORAGE_DB_VERSION);
    let refused = false;
    open.onupgradeneeded = (event) => {
      if (!allowCreate) {
        refused = true;
        open.transaction?.abort();
        reject(
          new WorldStorageFailure(
            "not-found",
            "Världens databas hittades inte. Ingenting har skapats.",
          ),
        );
        return;
      }
      if (event.oldVersion !== 0) return;
      const connection = open.result;
      connection.createObjectStore(worlds, { keyPath: "worldId" });
      connection
        .createObjectStore(chunks, { keyPath: ["worldId", "chunkKey"] })
        .createIndex(worldIndex, "worldId", { unique: false });
      connection
        .createObjectStore(objects, { keyPath: ["worldId", "entityId"] })
        .createIndex(worldIndex, "worldId", { unique: false });
      connection
        .createObjectStore(claims, { keyPath: ["worldId", "resourceId"] })
        .createIndex(worldIndex, "worldId", { unique: false });
    };
    open.onblocked = () => {
      refused = true;
      reject(
        new WorldStorageFailure(
          "blocked",
          "En annan flik håller en äldre anslutning till världens databas öppen. Stäng den och försök igen.",
        ),
      );
    };
    open.onerror = () => reject(open.error ?? new DOMException("Open failed", "InvalidStateError"));
    open.onsuccess = () => {
      const connection = open.result;
      if (refused) {
        connection.close();
        return;
      }
      connection.onversionchange = () => connection.close();
      resolve(connection);
    };
  });
}
/** Read-only metadata bootstrap without a bound terrain codec. A missing DB
 * aborts its creation transaction. No mutable storage instance escapes this call. */
export async function readWorldMetadata<S extends TerrainSpecIdentity>(
  worldId: string,
  decodeSpec: (value: unknown) => S | null,
  options: OpenWorldStorageOptions = {},
): Promise<WorldStorageResult<WorldSaveHeader<S>>> {
  let db: IDBDatabase | undefined;
  let tx: IDBTransaction | undefined;
  let done: Promise<void> | undefined;
  try {
    checkWorldId(worldId);
    db = await openConnection(options, false);
    tx = db.transaction(worlds, "readonly");
    done = completion(tx);
    void done.catch(() => undefined);
    const value: unknown = await request(tx.objectStore(worlds).get(worldId));
    await done;
    if (value === undefined) return failure("not-found", "Världen hittades inte.");
    const decoded = decodeWorldMetadata(decodeSpec, value);
    if (!decoded.ok)
      return failure(
        decoded.kind === "unsupported-version" ? decoded.kind : "corrupt",
        decoded.message,
      );
    if (decoded.value.worldId !== worldId)
      return failure(
        "corrupt",
        "Den sparade världens identitet stämmer inte överens med dess nyckel.",
      );
    return { ok: true, value: decoded.value };
  } catch (error) {
    try {
      tx?.abort();
    } catch {
      /* Already completed/aborted. */
    }
    if (done) await done.catch(() => undefined);
    return classifyWorldStorageError(error);
  } finally {
    db?.close();
  }
}
/** Version 1 introduces fresh stores only; no automatic deletion or speculative legacy migration. */
export async function openWorldStorage<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  options: OpenWorldStorageOptions = {},
): Promise<WorldStorageResult<WorldStorage<S, M>>> {
  try {
    const db = await openConnection(options, true);
    return { ok: true, value: new WorldStorage(db, codec) };
  } catch (error) {
    return classifyWorldStorageError(error);
  }
}

/** Linked-world reads must not recreate a database that vanished between
 * metadata bootstrap and the bound read. */
export async function openExistingWorldStorage<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  options: OpenWorldStorageOptions = {},
): Promise<WorldStorageResult<WorldStorage<S, M>>> {
  try {
    return { ok: true, value: new WorldStorage(await openConnection(options, false), codec) };
  } catch (error) {
    return classifyWorldStorageError(error);
  }
}
