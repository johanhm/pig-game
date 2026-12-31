import { createMapCheckpoint, worldMapKey } from "../domain/world/mapDiscovery";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { defaultGameState } from "../application/progression";
import {
  ACTIVE_PROCEDURAL_GAME_KEY,
  beginProceduralGame,
  leaveProceduralGame,
  loadActiveProceduralGame,
  publishProceduralGame,
  saveProceduralGame,
  type CheckpointStorage,
  type PendingProceduralGame,
} from "./proceduralGameCheckpoint";

function memoryStorage() {
  const values = new Map<string, string>();
  const storage: CheckpointStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
  return { values, storage };
}
const pending: PendingProceduralGame = {
  schemaVersion: 4,
  status: "pending",
  worldId: "11111111-1111-4111-8111-111111111111",
  seed: 12345,
  // Syntactically valid fixture identity; actual generated fingerprint is
  // verified separately by the ready-state test below.
  link: {
    schemaVersion: 1,
    worldId: "11111111-1111-4111-8111-111111111111",
    identity: {
      seed: 12345,
      generatorVersion: 4,
      rawGeneratorVersion: 3,
      siteBaseVersion: 2,
      sitePlanFingerprint: "sitebase.v2.0000000000000000",
    },
  },
  characterId: "johan",
  audioEnabled: true,
};

describe("fresh procedural game checkpoint", () => {
  it("creates one exact pending identity before any world data; never reads an old flat save", () => {
    const { values, storage } = memoryStorage();
    values.set("find-the-onki-save-v3", "obsolete independent save");
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: null });
    expect(beginProceduralGame(pending, storage)).toEqual({ ok: true, value: undefined });
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: pending });
    expect(beginProceduralGame(pending, storage)).toEqual({ ok: true, value: undefined });
    expect(values.get("find-the-onki-save-v3")).toBe("obsolete independent save");
    expect(values.size).toBe(3);
  });
  it("rejects a conflicting active identity, confirmed leave preserves old record and permits a fresh game", () => {
    const { values, storage } = memoryStorage();
    expect(beginProceduralGame(pending, storage).ok).toBe(true);
    const other = {
      ...pending,
      worldId: "22222222-2222-4222-8222-222222222222",
      seed: 2345,
      link: {
        ...pending.link,
        worldId: "22222222-2222-4222-8222-222222222222",
        identity: { ...pending.link.identity, seed: 2345 },
      },
    } as const;
    expect(beginProceduralGame(other, storage)).toMatchObject({ ok: false, kind: "conflict" });
    expect(leaveProceduralGame(other.worldId, storage)).toMatchObject({
      ok: false,
      kind: "conflict",
    });
    expect(leaveProceduralGame(pending.worldId, storage).ok).toBe(true);
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: null });
    expect(values.has(`find-the-onki-v4-checkpoint:${pending.worldId}`)).toBe(true);
    expect(beginProceduralGame(other, storage).ok).toBe(true);
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: other });
    expect(values.has(`find-the-onki-v4-checkpoint:${pending.worldId}`)).toBe(true);
  });
  it("publishes only a verified V4 identity with matching story, then saves without replacing its world", () => {
    const { storage } = memoryStorage();
    const bound = createNewComposedTerrain(pending.seed, mountainStarterSiteTemplates);
    expect(bound.authority.identity.generatorVersion).toBe(4);
    const link = {
      schemaVersion: 1 as const,
      worldId: pending.worldId,
      identity: bound.authority.identity,
    };
    const verifiedPending = { ...pending, link };
    const state = {
      ...defaultGameState,
      gameIdentity: pending.worldId,
      selectedCharacterId: pending.characterId,
      screen: "overworld" as const,
      activeSceneId: "overworld" as const,
      audioEnabled: pending.audioEnabled,
    };
    expect(beginProceduralGame(verifiedPending, storage).ok).toBe(true);
    expect(
      publishProceduralGame(
        verifiedPending,
        { ...link, worldId: "22222222-2222-4222-8222-222222222222" },
        state,
        storage,
      ),
    ).toMatchObject({ ok: false, kind: "invalid" });
    expect(publishProceduralGame(verifiedPending, link, state, storage).ok).toBe(true);
    expect(loadActiveProceduralGame(storage)).toMatchObject({
      ok: true,
      value: { status: "ready", link },
    });
    const position = { x: 34.2, y: 12.5, z: -13.1 };
    expect(saveProceduralGame(link, { ...state, worldPosition: position }, storage).ok).toBe(true);
    expect(loadActiveProceduralGame(storage)).toMatchObject({
      ok: true,
      value: { status: "ready", link, story: { worldPosition: position } },
    });
    const map = {
      ...createMapCheckpoint(worldMapKey(link.worldId, link.identity)),
      selectedId: "map.site.solglantan",
    };
    expect(saveProceduralGame(link, { ...state, worldPosition: position }, storage, map).ok).toBe(
      true,
    );
    expect(loadActiveProceduralGame(storage)).toMatchObject({ ok: true, value: { map } });
    const foreign = createMapCheckpoint("foreign-world");
    expect(saveProceduralGame(link, state, storage, foreign)).toMatchObject({
      ok: false,
      kind: "invalid",
    });
    expect(loadActiveProceduralGame(storage)).toMatchObject({
      ok: true,
      value: { map, story: { worldPosition: position } },
    });
    expect(leaveProceduralGame(pending.worldId, storage).ok).toBe(true);
    expect(saveProceduralGame(link, state, storage)).toMatchObject({ ok: false, kind: "conflict" });
  });
  it("never silently regenerates a missing or malformed active record", () => {
    const { values, storage } = memoryStorage();
    values.set(ACTIVE_PROCEDURAL_GAME_KEY, pending.worldId);
    expect(loadActiveProceduralGame(storage)).toMatchObject({ ok: false, kind: "corrupt" });
    const key = `find-the-onki-v4-checkpoint:${pending.worldId}`;
    values.set(key, "{broken");
    expect(loadActiveProceduralGame(storage)).toMatchObject({ ok: false, kind: "corrupt" });
    expect(values.get(key)).toBe("{broken");
    expect(values.get(ACTIVE_PROCEDURAL_GAME_KEY)).toBe(pending.worldId);
  });
  it("quota-denied active pointer retains exact orphan pending record for a same-ID retry", () => {
    const { values, storage } = memoryStorage();
    const noPointer: CheckpointStorage = {
      ...storage,
      setItem(key, value) {
        if (key === ACTIVE_PROCEDURAL_GAME_KEY)
          throw new DOMException("Full", "QuotaExceededError");
        storage.setItem(key, value);
      },
    };
    expect(beginProceduralGame(pending, noPointer)).toMatchObject({ ok: false, kind: "quota" });
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: null });
    expect(values.has(`find-the-onki-v4-checkpoint:${pending.worldId}`)).toBe(true);
    expect(beginProceduralGame(pending, storage).ok).toBe(true);
    expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: pending });
  });
});

it("switches to an explicitly requested new valid pending record without deleting old data", () => {
  const { storage, values } = memoryStorage();
  expect(beginProceduralGame(pending, storage).ok).toBe(true);
  const otherId = "33333333-3333-4333-8333-333333333333";
  const other = { ...pending, worldId: otherId, link: { ...pending.link, worldId: otherId } };
  expect(beginProceduralGame(other, storage, "55555555-5555-4555-8555-555555555555")).toMatchObject(
    { ok: false, kind: "conflict" },
  );
  expect(beginProceduralGame(other, storage, pending.worldId)).toMatchObject({ ok: true });
  expect(loadActiveProceduralGame(storage)).toEqual({ ok: true, value: other });
  expect(values.has(`find-the-onki-v4-checkpoint:${pending.worldId}`)).toBe(true);
});
