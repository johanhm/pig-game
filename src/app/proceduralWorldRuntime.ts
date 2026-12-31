import { createMapCheckpoint, worldMapKey, type MapCheckpoint } from "../domain/world/mapDiscovery";
import { type BootstrappedWorld } from "../application/proceduralBootstrap";
import {
  prepareFreshMountainWorld,
  resumePendingMountainWorld,
  resumeReadyMountainWorld,
} from "../application/newWorld";
import { createPlannedGameRules } from "../application/plannedProgression";
import { TerrainWorldSession } from "../application/terrainWorldSession";
import { bootstrapFailure, type BootstrapResult, type WorldLink } from "../domain/world/bootstrap";
import type { GameState, PlayerCharacterId } from "../domain/model";
import type { BoundTerrain } from "../domain/world/terrainAuthority";
import { createGameIdentity } from "../platform/storage";
import {
  beginProceduralGame,
  publishProceduralGame,
  PROCEDURAL_DATABASE_NAME,
  type ProceduralGameRecord,
} from "../platform/proceduralGameCheckpoint";
import { openExistingWorldStorage } from "../platform/worldStorage";
import { createWorldBootstrapPort } from "../platform/worldStorage/bootstrapPort";

export interface ProceduralWorldRuntime {
  readonly world: BootstrappedWorld;
  readonly link: WorldLink;
  readonly rules: ReturnType<typeof createPlannedGameRules>;
  readonly terrainSession: TerrainWorldSession;
  readonly state: GameState;
  readonly mapCheckpoint: MapCheckpoint;
  close(): void;
}
const database = { name: PROCEDURAL_DATABASE_NAME };
export async function connectProceduralWorld(
  record: ProceduralGameRecord,
  prepared?: BoundTerrain,
): Promise<BootstrapResult<ProceduralWorldRuntime>> {
  const port = createWorldBootstrapPort(database);
  const loaded =
    record.status === "pending"
      ? await resumePendingMountainWorld(port, record.link, prepared)
      : await resumeReadyMountainWorld(port, record.link);
  if (!loaded.ok) return loaded;
  const world = loaded.value;
  if (!world.plan)
    return bootstrapFailure("corrupt", "Den sparade världen saknar sin verifierade karta.");
  const storage = await openExistingWorldStorage(world.authority.codec, database);
  if (!storage.ok) return storage;
  const rules = createPlannedGameRules(world.plan);
  const state =
    record.status === "ready"
      ? rules.createInitialState(record.story)
      : rules.gameReducer(
          { ...rules.defaultGameState, audioEnabled: record.audioEnabled },
          { type: "startGame", characterId: record.characterId, gameIdentity: record.worldId },
        );
  if (record.status === "pending") {
    const published = publishProceduralGame(record, record.link, state);
    if (!published.ok) {
      storage.value.close();
      return published;
    }
  }
  return {
    ok: true,
    value: {
      world,
      link: record.link,
      rules,
      terrainSession: new TerrainWorldSession(world, storage.value),
      state,
      mapCheckpoint:
        record.status === "ready"
          ? record.map
          : createMapCheckpoint(worldMapKey(record.worldId, record.link.identity)),
      close: () => storage.value.close(),
    },
  };
}

/** No world state is written until the exact generated plan has passed. */
export async function startProceduralWorld(
  characterId: PlayerCharacterId,
  audioEnabled: boolean,
  requestedSeed?: number,
  replaceActiveWorldId?: string,
): Promise<BootstrapResult<ProceduralWorldRuntime>> {
  // Render the loading screen before deterministic CPU-heavy planning. Each
  // attempt is bounded; only a verified exact candidate reaches durable state.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  const seeds =
    requestedSeed !== undefined ? [requestedSeed] : [...crypto.getRandomValues(new Uint32Array(8))];
  const prepared = prepareFreshMountainWorld(seeds);
  if (!prepared.ok) return prepared;
  const worldId = createGameIdentity();
  const identity = prepared.value.authority.identity;
  const pending = {
    schemaVersion: 4 as const,
    status: "pending" as const,
    worldId,
    seed: identity.seed,
    link: { schemaVersion: 1 as const, worldId, identity },
    characterId,
    audioEnabled,
  };
  const stored = beginProceduralGame(pending, undefined, replaceActiveWorldId);
  return stored.ok ? connectProceduralWorld(pending, prepared.value) : stored;
}
