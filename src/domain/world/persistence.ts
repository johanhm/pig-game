import type { AssetId, CoordinateTuple } from "./types";

/** Persistence DTOs match authoritative terrain journals structurally. Only the terrain
 * domain codec may decide which generator/material/base-relative edits are legitimate. */
export interface TerrainSpecIdentity {
  readonly seed: number;
  readonly generatorVersion: number;
}
export interface TerrainChunkRecord<M extends number> {
  readonly revision: number;
  readonly cells: Readonly<Record<string, M>>;
}
export interface TerrainJournalRecord<M extends number> {
  readonly revision: number;
  readonly chunks: Readonly<Record<string, TerrainChunkRecord<M>>>;
}
export interface TerrainPersistenceCodec<S extends TerrainSpecIdentity, M extends number> {
  decodeSpec(value: unknown): S | null;
  validateJournal(spec: S, value: unknown): value is TerrainJournalRecord<M>;
  /** Optional narrower domain range check; canonical syntax is always validated. */
  isChunkKey?(key: string): boolean;
}
export interface SavedSite {
  readonly roleId: string;
  readonly templateId: string;
  readonly position: CoordinateTuple;
  readonly yaw: number;
}
export interface SavedPlacement {
  readonly assetId: AssetId;
  readonly position: CoordinateTuple;
  readonly yaw: number;
  readonly scale: CoordinateTuple;
}
export type WorldObjectDelta =
  | { readonly entityId: string; readonly kind: "removed" }
  | { readonly entityId: string; readonly kind: "placed"; readonly placement: SavedPlacement };
export interface WorldSaveHeader<S extends TerrainSpecIdentity> {
  readonly schemaVersion: 1;
  readonly worldId: string;
  readonly spec: S;
  /** Compare-and-swap revision for every durable world edit, including objects. */
  readonly revision: number;
  /** Terrain-domain revision can advance independently of object edits. */
  readonly terrainRevision: number;
  readonly sites: readonly SavedSite[];
}
export interface WorldSnapshot<S extends TerrainSpecIdentity, M extends number> {
  readonly header: WorldSaveHeader<S>;
  readonly terrain: TerrainJournalRecord<M>;
  readonly objects: readonly WorldObjectDelta[];
  /** Stable one-time resource identity, never tied to a rendered mesh. */
  readonly resourceClaims: readonly string[];
}
export interface WorldChunkMutation<M extends number> {
  readonly chunkKey: string;
  readonly value: TerrainChunkRecord<M> | null;
}
export interface WorldObjectMutation {
  readonly entityId: string;
  readonly value: WorldObjectDelta | null;
}
export interface WorldCommit<M extends number> {
  readonly worldId: string;
  readonly expectedRevision: number;
  readonly terrainRevision: number;
  readonly chunks: readonly WorldChunkMutation<M>[];
  readonly objects: readonly WorldObjectMutation[];
  /** Append-only grants; duplicate existing claims must abort the complete transaction. */
  readonly resourceClaims: readonly string[];
}
export type PersistenceIssue = "invalid" | "unsupported-version";
export type DecodeResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly kind: PersistenceIssue; readonly message: string };
const invalid = (message: string): DecodeResult<never> => ({ ok: false, kind: "invalid", message });
const unsupported = (message: string): DecodeResult<never> => ({
  ok: false,
  kind: "unsupported-version",
  message,
});
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
export function isWorldId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(id);
}
export function isResourceId(id: unknown): id is string {
  return typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_.:,-]{0,191}$/.test(id);
}
function decodeResourceClaims(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every(isResourceId) || new Set(value).size !== value.length)
    return null;
  return [...value].sort();
}
function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function isCoordinate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= Number.MAX_SAFE_INTEGER
  );
}
function coordinateTuple(value: unknown, positive = false): CoordinateTuple | null {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    !value.every((n: unknown) => isCoordinate(n) && (!positive || n > 0))
  )
    return null;
  return [value[0] as number, value[1] as number, value[2] as number];
}
function assetId(value: unknown): value is AssetId {
  return (
    typeof value === "string" &&
    /^(prop|building|nature|actor|vehicle|terrain)\.[a-z0-9][a-z0-9-]*$/.test(value)
  );
}
export function isChunkStorageKey(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parts = value.split(",");
  return (
    parts.length === 3 &&
    parts.every((part) => {
      const n = Number(part);
      return Number.isSafeInteger(n) && String(n) === part;
    })
  );
}
function decodeSites(value: unknown): SavedSite[] | null {
  if (!Array.isArray(value)) return null;
  const result: SavedSite[] = [];
  const seen = new Set<string>();
  for (const entry of value as unknown[]) {
    if (
      !isRecord(entry) ||
      !isWorldId(entry.roleId) ||
      !isWorldId(entry.templateId) ||
      !isCoordinate(entry.yaw) ||
      seen.has(entry.roleId)
    )
      return null;
    const position = coordinateTuple(entry.position);
    if (!position) return null;
    seen.add(entry.roleId);
    result.push({ roleId: entry.roleId, templateId: entry.templateId, position, yaw: entry.yaw });
  }
  return result.sort((a, b) => (a.roleId < b.roleId ? -1 : a.roleId > b.roleId ? 1 : 0));
}
export function decodeObjectDelta(value: unknown): WorldObjectDelta | null {
  if (!isRecord(value) || !isWorldId(value.entityId)) return null;
  if (value.kind === "removed") return { entityId: value.entityId, kind: "removed" };
  if (
    value.kind !== "placed" ||
    !isRecord(value.placement) ||
    !assetId(value.placement.assetId) ||
    !isCoordinate(value.placement.yaw)
  )
    return null;
  const position = coordinateTuple(value.placement.position),
    scale = coordinateTuple(value.placement.scale, true);
  if (!position || !scale) return null;
  return {
    entityId: value.entityId,
    kind: "placed",
    placement: { assetId: value.placement.assetId, position, yaw: value.placement.yaw, scale },
  };
}
function decodeObjects(value: unknown): WorldObjectDelta[] | null {
  if (!Array.isArray(value)) return null;
  const result: WorldObjectDelta[] = [];
  const seen = new Set<string>();
  for (const entry of value as unknown[]) {
    const item = decodeObjectDelta(entry);
    if (!item || seen.has(item.entityId)) return null;
    seen.add(item.entityId);
    result.push(item);
  }
  return result.sort((a, b) => (a.entityId < b.entityId ? -1 : a.entityId > b.entityId ? 1 : 0));
}
export function decodeWorldHeader<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  value: unknown,
): DecodeResult<WorldSaveHeader<S>> {
  return decodeWorldMetadata(codec.decodeSpec.bind(codec), value);
}
/** Header syntax only. Unbound callers must reconstruct and verify the exact
 * versioned terrain/site identity before reading journals or issuing writes. */
export function decodeWorldMetadata<S extends TerrainSpecIdentity>(
  decodeSpec: (value: unknown) => S | null,
  value: unknown,
): DecodeResult<WorldSaveHeader<S>> {
  if (!isRecord(value)) return invalid("Världens grundinformation har ett ogiltigt format.");
  if (value.schemaVersion !== 1)
    return unsupported(
      "Världens lagringsformat är okänt. Skriv inte över eller återskapa den gamla världen.",
    );
  if (
    !isWorldId(value.worldId) ||
    !isRevision(value.revision) ||
    !isRevision(value.terrainRevision)
  )
    return invalid("Världens identitet eller version är ogiltig.");
  const spec = decodeSpec(value.spec);
  if (!spec)
    return unsupported(
      "Terränggeneratorn eller världsfröet stöds inte. Behåll den sparade världen inför en överföring.",
    );
  const sites = decodeSites(value.sites);
  if (!sites) return invalid("Platsplanen är ogiltig eller innehåller dubbletter.");
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      worldId: value.worldId,
      spec,
      revision: value.revision,
      terrainRevision: value.terrainRevision,
      sites,
    },
  };
}
/** Canonicalize the sparse terrain record in stable key order, without computing generated voxels. */
function canonicalJournal<M extends number>(
  value: TerrainJournalRecord<M>,
): TerrainJournalRecord<M> {
  return {
    revision: value.revision,
    chunks: Object.fromEntries(
      Object.keys(value.chunks)
        .sort()
        .map((key) => [
          key,
          {
            revision: value.chunks[key].revision,
            cells: Object.fromEntries(
              Object.entries(value.chunks[key].cells).sort(([a], [b]) => Number(a) - Number(b)),
            ),
          },
        ]),
    ),
  };
}
export function decodeWorldSnapshot<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  value: unknown,
): DecodeResult<WorldSnapshot<S, M>> {
  if (!isRecord(value)) return invalid("Den sparade världsversionen är ogiltig.");
  const header = decodeWorldHeader(codec, value.header);
  if (!header.ok) return header;
  if (
    !codec.validateJournal(header.value.spec, value.terrain) ||
    value.terrain.revision !== header.value.terrainRevision
  )
    return invalid("Terrängändringarna är ogiltiga eller stämmer inte med den sparade versionen.");
  const objects = decodeObjects(value.objects);
  if (!objects)
    return invalid("Ogiltiga eller dubblerade uppgifter om borttagna eller placerade föremål.");
  const resourceClaims = decodeResourceClaims(value.resourceClaims);
  if (!resourceClaims) return invalid("Ogiltiga eller dubblerade resursposter.");
  return {
    ok: true,
    value: {
      header: header.value,
      terrain: canonicalJournal(value.terrain),
      objects,
      resourceClaims,
    },
  };
}
export function createWorldSnapshot<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  worldId: string,
  spec: S,
  sites: readonly SavedSite[] = [],
): DecodeResult<WorldSnapshot<S, M>> {
  return decodeWorldSnapshot(codec, {
    header: { schemaVersion: 1, worldId, spec, revision: 0, terrainRevision: 0, sites },
    terrain: { revision: 0, chunks: {} },
    objects: [],
    resourceClaims: [],
  });
}
/** Commit exactly the changed sparse rows, never generated geometry. A restored cell/chunk can
 * disappear from the journal; null explicitly deletes only that chunk's previous delta. */
export function deriveWorldCommit<S extends TerrainSpecIdentity, M extends number>(
  previous: WorldSnapshot<S, M>,
  nextTerrain: TerrainJournalRecord<M>,
  nextObjects: readonly WorldObjectDelta[],
  newResourceClaims: readonly string[] = [],
): WorldCommit<M> {
  const before = canonicalJournal(previous.terrain),
    after = canonicalJournal(nextTerrain);
  const keys = new Set([...Object.keys(before.chunks), ...Object.keys(after.chunks)]);
  const chunks = [...keys]
    .sort()
    .flatMap((key) =>
      JSON.stringify(before.chunks[key]) === JSON.stringify(after.chunks[key])
        ? []
        : [{ chunkKey: key, value: after.chunks[key] ?? null }],
    );
  const oldObjects = new Map(previous.objects.map((item) => [item.entityId, item]));
  const validatedObjects = decodeObjects(nextObjects);
  if (!validatedObjects) throw new RangeError("Invalid or duplicated next-world object deltas.");
  const newObjects = new Map(validatedObjects.map((item) => [item.entityId, item]));
  const ids = new Set([...oldObjects.keys(), ...newObjects.keys()]);
  const objects = [...ids]
    .sort()
    .flatMap((id) =>
      JSON.stringify(oldObjects.get(id)) === JSON.stringify(newObjects.get(id))
        ? []
        : [{ entityId: id, value: newObjects.get(id) ?? null }],
    );
  return {
    worldId: previous.header.worldId,
    expectedRevision: previous.header.revision,
    terrainRevision: nextTerrain.revision,
    chunks,
    objects,
    resourceClaims: [...newResourceClaims],
  };
}
/** Check partial mutation shape and codec invariants against the current header, without
 * rereading every unchanged chunk. The storage transaction owns the revision CAS. */
export function decodeWorldCommit<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  header: WorldSaveHeader<S>,
  value: unknown,
): DecodeResult<WorldCommit<M>> {
  if (
    !isRecord(value) ||
    value.worldId !== header.worldId ||
    value.expectedRevision !== header.revision ||
    !isRevision(value.terrainRevision) ||
    value.terrainRevision < header.terrainRevision ||
    !Array.isArray(value.chunks) ||
    !Array.isArray(value.objects)
  )
    return invalid("Ogiltig identitet, version eller ändringslista för sparningen.");
  if (value.chunks.length > 0 && value.terrainRevision <= header.terrainRevision)
    return invalid("Terrängändringar måste öka den sparade terrängens versionsnummer.");
  const changed: Record<string, unknown> = {};
  const seenChunks = new Set<string>();
  const removed: string[] = [];
  for (const entry of value.chunks as unknown[]) {
    if (
      !isRecord(entry) ||
      !isChunkStorageKey(entry.chunkKey) ||
      (codec.isChunkKey && !codec.isChunkKey(entry.chunkKey)) ||
      seenChunks.has(entry.chunkKey)
    )
      return invalid("Ogiltig eller dubblerad terrängområdesnyckel.");
    seenChunks.add(entry.chunkKey);
    if (entry.value === null) {
      removed.push(entry.chunkKey);
      continue;
    }
    if (
      !isRecord(entry.value) ||
      !isRevision(entry.value.revision) ||
      entry.value.revision <= header.terrainRevision
    )
      return invalid("Ett ändrat terrängområde har en inaktuell eller ogiltig lokal version.");
    changed[entry.chunkKey] = entry.value;
  }
  const candidate = { revision: value.terrainRevision, chunks: changed };
  if (!codec.validateJournal(header.spec, candidate))
    return invalid("Terrängändringarna kunde inte kodas i lagringsformatet.");
  const chunks = [
    ...Object.entries(canonicalJournal(candidate).chunks).map(([key, data]) => ({
      chunkKey: key,
      value: data,
    })),
    ...removed.map((key) => ({ chunkKey: key, value: null })),
  ].sort((a, b) => (a.chunkKey < b.chunkKey ? -1 : a.chunkKey > b.chunkKey ? 1 : 0));
  const objects: WorldObjectMutation[] = [];
  const seenObjects = new Set<string>();
  for (const entry of value.objects as unknown[]) {
    if (!isRecord(entry) || !isWorldId(entry.entityId) || seenObjects.has(entry.entityId))
      return invalid("Ogiltig eller dubblerad föremålsändring.");
    seenObjects.add(entry.entityId);
    const decoded = entry.value === null ? null : decodeObjectDelta(entry.value);
    if (entry.value !== null && (!decoded || decoded.entityId !== entry.entityId))
      return invalid("Föremålsändringens identitet stämmer inte överens.");
    objects.push({ entityId: entry.entityId, value: decoded });
  }
  const resourceClaims = decodeResourceClaims(value.resourceClaims);
  if (!resourceClaims) return invalid("Ogiltiga eller dubblerade resurstilldelningar.");
  return {
    ok: true,
    value: {
      worldId: header.worldId,
      expectedRevision: header.revision,
      terrainRevision: value.terrainRevision,
      chunks,
      objects,
      resourceClaims,
    },
  };
}
export interface WorldBackupV1<S extends TerrainSpecIdentity, M extends number> {
  readonly format: "pig-game-world";
  readonly schemaVersion: 1;
  readonly snapshot: WorldSnapshot<S, M>;
}
export function encodeWorldBackup<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  snapshot: WorldSnapshot<S, M>,
): DecodeResult<string> {
  const decoded = decodeWorldSnapshot(codec, snapshot);
  if (!decoded.ok) return decoded;
  const backup: WorldBackupV1<S, M> = {
    format: "pig-game-world",
    schemaVersion: 1,
    snapshot: decoded.value,
  };
  return { ok: true, value: JSON.stringify(backup) };
}
/** There is no older terrain database yet. Version migrations must be explicitly supplied
 * later; never silently reinterpret a newer/older world or mutate the legacy localStorage. */
export function decodeWorldBackup<S extends TerrainSpecIdentity, M extends number>(
  codec: TerrainPersistenceCodec<S, M>,
  text: string,
): DecodeResult<WorldSnapshot<S, M>> {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return invalid("Säkerhetskopian har ett ogiltigt format.");
  }
  if (!isRecord(value) || value.format !== "pig-game-world")
    return invalid("Det här är inte en terrängsäkerhetskopia från spelet.");
  if (value.schemaVersion !== 1)
    return unsupported("Säkerhetskopians format måste överföras till den nya versionen.");
  return decodeWorldSnapshot(codec, value.snapshot);
}
