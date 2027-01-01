import {
  createMapCheckpoint,
  decodeMapCheckpoint,
  worldMapKey,
  type MapCheckpoint,
} from "../domain/world/mapDiscovery";
import type { GameState, PlayerCharacterId, SaveData } from "../domain/model";
import {
  bootstrapFailure,
  decodeWorldLink,
  type BootstrapResult,
  type WorldLink,
} from "../domain/world/bootstrap";
import { sameTerrainIdentity } from "../domain/world/terrainAuthority";
import { decodeSaveData, isGameIdentity, toSaveData } from "./storage";

/** A new game uses a new namespace. Obsolete flat game keys are never read or cleared. */
export const ACTIVE_PROCEDURAL_GAME_KEY = "find-the-onki-v4-active-world";
export const PROCEDURAL_DATABASE_NAME = "pig-game-worlds-v4";
const checkpointKey = (worldId: string) => `find-the-onki-v4-checkpoint:${worldId}`;
export type CheckpointStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface PendingProceduralGame {
  readonly schemaVersion: 4;
  readonly status: "pending";
  readonly worldId: string;
  readonly seed: number;
  /** Identity of the already verified new plan, selected before persistence. */
  readonly link: WorldLink;
  readonly characterId: PlayerCharacterId;
  readonly audioEnabled: boolean;
}
export interface ReadyProceduralGame {
  readonly schemaVersion: 4;
  readonly status: "ready";
  readonly worldId: string;
  readonly seed: number;
  readonly link: WorldLink;
  readonly story: SaveData;
  readonly map: MapCheckpoint;
}
export type ProceduralGameRecord = PendingProceduralGame | ReadyProceduralGame;

function availableStorage(): CheckpointStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
const validSeed = (seed: unknown): seed is number =>
  typeof seed === "number" && Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff;
const validCharacter = (id: unknown): id is PlayerCharacterId =>
  typeof id === "string" && ["johan", "jennie", "hamna", "henny", "stella", "ture"].includes(id);
function storageFailure(error: unknown): BootstrapResult<never> {
  return bootstrapFailure(
    error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "unavailable",
    "Spelets sparpunkt kunde inte sparas eller läsas in.",
  );
}
function decodeRecord(value: unknown): ProceduralGameRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const r = value as Record<string, unknown>;
  if (r.schemaVersion !== 4 || !isGameIdentity(r.worldId) || !validSeed(r.seed)) return null;
  const link = decodeWorldLink(r.link);
  if (
    !link ||
    link.worldId !== r.worldId ||
    link.identity.seed !== r.seed ||
    link.identity.generatorVersion !== 4 ||
    link.identity.rawGeneratorVersion !== 3
  )
    return null;
  if (
    r.status === "pending" &&
    validCharacter(r.characterId) &&
    typeof r.audioEnabled === "boolean"
  )
    return {
      schemaVersion: 4,
      status: "pending",
      worldId: r.worldId,
      seed: r.seed,
      link,
      characterId: r.characterId,
      audioEnabled: r.audioEnabled,
    };
  if (r.status !== "ready") return null;
  const story = decodeSaveData(r.story);
  if (
    !story ||
    story.version !== 3 ||
    story.gameIdentity !== r.worldId ||
    !story.selectedCharacterId ||
    !story.worldPosition ||
    !story.detective ||
    story.checkpoint.screen === "landing"
  )
    return null;
  const map = decodeMapCheckpoint(r.map, worldMapKey(link.worldId, link.identity));
  if (!map) return null;
  return { schemaVersion: 4, status: "ready", worldId: r.worldId, seed: r.seed, link, story, map };
}
function readRecord(storage: CheckpointStorage, worldId: string): ProceduralGameRecord | null {
  const raw = storage.getItem(checkpointKey(worldId));
  if (raw === null) return null;
  const record = decodeRecord(JSON.parse(raw));
  return record?.worldId === worldId ? record : null;
}
function samePending(a: PendingProceduralGame, b: PendingProceduralGame) {
  return (
    a.worldId === b.worldId &&
    a.seed === b.seed &&
    sameTerrainIdentity(a.link.identity, b.link.identity) &&
    a.characterId === b.characterId &&
    a.audioEnabled === b.audioEnabled
  );
}

/** A missing active pointer is a landing screen, not implicit regeneration of a corrupt world. */
export function loadActiveProceduralGame(
  storage: CheckpointStorage | undefined = availableStorage(),
): BootstrapResult<ProceduralGameRecord | null> {
  if (!storage)
    return bootstrapFailure("unavailable", "Den lokala spellagringen är inte tillgänglig.");
  try {
    const id = storage.getItem(ACTIVE_PROCEDURAL_GAME_KEY);
    if (id === null) return { ok: true, value: null };
    if (!isGameIdentity(id))
      return bootstrapFailure("corrupt", "Identiteten för det aktiva spelet är ogiltig.");
    const record = readRecord(storage, id);
    return record
      ? { ok: true, value: record }
      : bootstrapFailure(
          "corrupt",
          "Spelets kopplade sparpunkt saknas eller är ogiltig. Befintliga data har bevarats.",
        );
  } catch (error) {
    return error instanceof SyntaxError
      ? bootstrapFailure(
          "corrupt",
          "Sparpunkten har ett ogiltigt format. Befintliga data har bevarats.",
        )
      : storageFailure(error);
  }
}

/** Start a fresh playthrough exactly once. Write pending identity before creating IDB data. */
export function beginProceduralGame(
  pending: PendingProceduralGame,
  storage: CheckpointStorage | undefined = availableStorage(),
  replaceActiveWorldId?: string,
): BootstrapResult<void> {
  if (!storage)
    return bootstrapFailure("unavailable", "Den lokala spellagringen är inte tillgänglig.");
  if (decodeRecord(pending)?.status !== "pending")
    return bootstrapFailure("invalid", "Det nya spelets identitet är ogiltig.");
  try {
    const active = storage.getItem(ACTIVE_PROCEDURAL_GAME_KEY);
    if (
      active !== null &&
      active !== pending.worldId &&
      (active !== replaceActiveWorldId || !readRecord(storage, active))
    )
      return bootstrapFailure("conflict", "Ett annat spel är fortfarande aktivt.");
    if (replaceActiveWorldId && active !== replaceActiveWorldId && active !== pending.worldId)
      return bootstrapFailure(
        "conflict",
        "Den tidigare världen ändrades innan den kunde ersättas.",
      );
    const previous = storage.getItem(checkpointKey(pending.worldId));
    if (previous !== null) {
      const existing = readRecord(storage, pending.worldId);
      if (!existing || existing.status !== "pending" || !samePending(existing, pending))
        return bootstrapFailure("conflict", "Ett annat spel har redan den här identiteten.");
    } else {
      storage.setItem(checkpointKey(pending.worldId), JSON.stringify(pending));
    }
    storage.setItem(ACTIVE_PROCEDURAL_GAME_KEY, pending.worldId);
    return { ok: true, value: undefined };
  } catch (error) {
    return storageFailure(error);
  }
}

/** Only replace the same pending record after verified IDB world creation/reload. */
export function publishProceduralGame(
  pending: PendingProceduralGame,
  link: WorldLink,
  state: GameState,
  storage: CheckpointStorage | undefined = availableStorage(),
): BootstrapResult<ReadyProceduralGame> {
  if (!storage)
    return bootstrapFailure("unavailable", "Den lokala spellagringen är inte tillgänglig.");
  if (
    link.identity.generatorVersion !== 4 ||
    link.worldId !== pending.worldId ||
    !sameTerrainIdentity(link.identity, pending.link.identity)
  )
    return bootstrapFailure("invalid", "Världen och berättelsens startpunkt stämmer inte överens.");
  const record: ReadyProceduralGame = {
    schemaVersion: 4,
    status: "ready",
    worldId: pending.worldId,
    seed: pending.seed,
    link,
    story: toSaveData(state),
    map: createMapCheckpoint(worldMapKey(link.worldId, link.identity)),
  };
  if (
    !decodeRecord(record) ||
    !sameTerrainIdentity(pending.link.identity, link.identity) ||
    state.selectedCharacterId !== pending.characterId ||
    state.audioEnabled !== pending.audioEnabled
  )
    return bootstrapFailure("invalid", "Världen och berättelsens startpunkt stämmer inte överens.");
  try {
    const existing = readRecord(storage, pending.worldId);
    if (
      storage.getItem(ACTIVE_PROCEDURAL_GAME_KEY) !== pending.worldId ||
      !existing ||
      existing.status !== "pending" ||
      !samePending(existing, pending)
    )
      return bootstrapFailure("conflict", "Det aktiva spelet ändrades innan det var klart.");
    storage.setItem(checkpointKey(pending.worldId), JSON.stringify(record));
    return { ok: true, value: record };
  } catch (error) {
    return storageFailure(error);
  }
}

/** Never write a different or superseded world's checkpoint. Same-world story
 * checkpoint is single-tab/last-write-wins; durable terrain edits use IDB CAS. */
export function saveProceduralGame(
  link: WorldLink,
  state: GameState,
  storage: CheckpointStorage | undefined = availableStorage(),
  map?: MapCheckpoint,
): BootstrapResult<void> {
  if (!storage)
    return bootstrapFailure("unavailable", "Den lokala spellagringen är inte tillgänglig.");
  try {
    const existing = readRecord(storage, link.worldId);
    if (
      storage.getItem(ACTIVE_PROCEDURAL_GAME_KEY) !== link.worldId ||
      !existing ||
      existing.status !== "ready" ||
      !sameTerrainIdentity(existing.link.identity, link.identity)
    )
      return bootstrapFailure(
        "conflict",
        "Den aktiva världen ändrades innan berättelsen kunde sparas.",
      );
    const record: ReadyProceduralGame = {
      ...existing,
      story: toSaveData(state),
      map: map ?? existing.map,
    };
    if (!decodeRecord(record))
      return bootstrapFailure("invalid", "Berättelsens sparpunkt är ogiltig.");
    storage.setItem(checkpointKey(link.worldId), JSON.stringify(record));
    return { ok: true, value: undefined };
  } catch (error) {
    return storageFailure(error);
  }
}

/** A confirmed restart leaves the old world and its checkpoint intact. */
export function leaveProceduralGame(
  worldId: string,
  storage: CheckpointStorage | undefined = availableStorage(),
): BootstrapResult<void> {
  if (!storage)
    return bootstrapFailure("unavailable", "Den lokala spellagringen är inte tillgänglig.");
  try {
    if (storage.getItem(ACTIVE_PROCEDURAL_GAME_KEY) !== worldId)
      return bootstrapFailure("conflict", "Den aktiva världen har ändrats.");
    storage.removeItem(ACTIVE_PROCEDURAL_GAME_KEY);
    return { ok: true, value: undefined };
  } catch (error) {
    return storageFailure(error);
  }
}
