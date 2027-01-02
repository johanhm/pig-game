import { createInitialState, defaultGameState } from "../application/progression";
import {
  createGameIdentity,
  loadSaveData,
  saveGameState,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  toSaveData,
} from "./storage";
import type { GameState } from "../domain/model";

describe("storage helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("round-trips an opaque playthrough identity without inventing one in the legacy reducer", () => {
    const identity = createGameIdentity();
    expect(identity).toMatch(/^[a-f0-9-]{32,36}$/);
    expect(createGameIdentity()).not.toBe(identity);
    saveGameState({ ...defaultGameState, selectedCharacterId: "johan", gameIdentity: identity });
    const loaded = loadSaveData();
    expect(loaded?.gameIdentity).toBe(identity);
    expect(createInitialState(loaded).gameIdentity).toBe(identity);
    if (!loaded) throw Error("Missing save");
    expect(createInitialState({ ...loaded, gameIdentity: null }).gameIdentity).toBeNull();
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loaded, gameIdentity: "other" }));
    expect(loadSaveData()?.gameIdentity).toBeNull();
  });

  it("serializes the active 3D scene checkpoint and discovered world data", () => {
    const state: GameState = {
      ...defaultGameState,
      selectedCharacterId: "johan",
      screen: "reveal",
      activeSceneId: "granbacka-reveal",
      currentCaseId: "granbacka",
      cluesByCase: { granbacka: ["gra-steam"] },
      talkedToByCase: { granbacka: ["ulla"] },
      discoveredInteractablesByScene: { "granbacka-farm": ["gra-npc-ulla"] },
      playerPositionsByScene: {
        "granbacka-farm": { x: -8, y: 0, z: 4 },
      },
      seenCutsceneIds: ["solglantan-onki-reveal", "kvallsviken-onki-reveal"],
      audioEnabled: false,
    };

    const saveData = toSaveData(state);

    expect(saveData.version).toBe(3);
    expect(saveData.checkpoint).toEqual({
      screen: "reveal",
      currentCaseId: "granbacka",
      activeSceneId: "granbacka-reveal",
    });
    expect(saveData.discoveredInteractablesByScene).toEqual({
      "granbacka-farm": ["gra-npc-ulla"],
    });
    expect(saveData.playerPositionsByScene["granbacka-farm"]).toEqual({
      x: -8,
      y: 0,
      z: 4,
    });
    expect(saveData.audioEnabled).toBe(false);
    expect(saveData.magnifierEnabled).toBe(false);
  });

  it("loads valid v2 save data and rejects old or malformed saves", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        selectedCharacterId: "hamna",
        unlockedCaseIds: ["solglantan", "kvallsviken", "granbacka"],
        solvedCaseIds: ["solglantan", "kvallsviken"],
        cluesByCase: { granbacka: ["gra-lantern"] },
        talkedToByCase: { granbacka: ["signe"] },
        discoveredInteractablesByScene: { "granbacka-farm": ["gra-clue-lantern"] },
        playerPositionsByScene: {
          "granbacka-farm": { x: 0, y: 0, z: -7 },
        },
        seenCutsceneIds: ["solglantan-onki-reveal", "kvallsviken-onki-reveal"],
        checkpoint: {
          screen: "farm",
          currentCaseId: "granbacka",
          activeSceneId: "granbacka-farm",
        },
        stats: {
          wrongGuesses: 2,
          toiletTrips: 2,
        },
        audioEnabled: true,
      }),
    );

    expect(loadSaveData()).toMatchObject({
      selectedCharacterId: "hamna",
      checkpoint: {
        screen: "farm",
        currentCaseId: "granbacka",
        activeSceneId: "granbacka-farm",
      },
      playerPositionsByScene: {
        "granbacka-farm": { x: 0, y: 0, z: -7 },
      },
      magnifierEnabled: false,
    });

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
      }),
    );
    expect(loadSaveData()).toBeNull();

    window.localStorage.setItem(STORAGE_KEY, "{");
    expect(loadSaveData()).toBeNull();
  });

  it("drops broken non-finite saved positions instead of restoring them", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        selectedCharacterId: "johan",
        unlockedCaseIds: ["solglantan", "kvallsviken", "granbacka"],
        solvedCaseIds: [],
        cluesByCase: {},
        talkedToByCase: {},
        observedOnkiMomentsByCase: {},
        discoveredInteractablesByScene: {},
        playerPositionsByScene: {
          "solglantan-farm": { x: "NaN", y: 0, z: 4 },
          "granbacka-farm": { x: Number.NaN, y: 0, z: 2 },
        },
        seenCutsceneIds: [],
        checkpoint: {
          screen: "overworld",
          currentCaseId: null,
          activeSceneId: "overworld",
        },
        stats: {
          wrongGuesses: 0,
          toiletTrips: 0,
        },
        audioEnabled: true,
        magnifierEnabled: false,
      }),
    );

    expect(loadSaveData()?.playerPositionsByScene).toEqual({});
  });

  it("accepts Stella and Ture in saved character selections", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        selectedCharacterId: "stella",
        unlockedCaseIds: ["solglantan", "kvallsviken", "granbacka"],
        solvedCaseIds: [],
        cluesByCase: {},
        talkedToByCase: {},
        observedOnkiMomentsByCase: {},
        discoveredInteractablesByScene: {},
        playerPositionsByScene: {},
        seenCutsceneIds: [],
        checkpoint: {
          screen: "overworld",
          currentCaseId: null,
          activeSceneId: "overworld",
        },
        stats: {
          wrongGuesses: 0,
          toiletTrips: 0,
        },
        audioEnabled: true,
        magnifierEnabled: false,
      }),
    );

    expect(loadSaveData()?.selectedCharacterId).toBe("stella");

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        selectedCharacterId: "ture",
        unlockedCaseIds: ["solglantan", "kvallsviken", "granbacka"],
        solvedCaseIds: [],
        cluesByCase: {},
        talkedToByCase: {},
        observedOnkiMomentsByCase: {},
        discoveredInteractablesByScene: {},
        playerPositionsByScene: {},
        seenCutsceneIds: [],
        checkpoint: {
          screen: "overworld",
          currentCaseId: null,
          activeSceneId: "overworld",
        },
        stats: {
          wrongGuesses: 0,
          toiletTrips: 0,
        },
        audioEnabled: true,
        magnifierEnabled: false,
      }),
    );

    expect(loadSaveData()?.selectedCharacterId).toBe("ture");
  });
});

it("does not crash when the browser denies storage access or writes", () => {
  const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  try {
    expect(loadSaveData()).toBeNull();
    expect(() => saveGameState(defaultGameState)).not.toThrow();
  } finally {
    read.mockRestore();
    write.mockRestore();
  }
});

it("reads the actual v2 storage key, migrates to v3 and preserves the original save", () => {
  window.localStorage.clear();
  const old = toSaveData({
    ...defaultGameState,
    selectedCharacterId: "hamna",
    solvedCaseIds: ["solglantan"],
    screen: "farm",
    activeSceneId: "kvallsviken-farm",
    currentCaseId: "kvallsviken",
    playerPositionsByScene: { "kvallsviken-farm": { x: -8, y: 0, z: 4 } },
    audioEnabled: false,
  });
  old.version = 2;
  delete old.detective;
  delete old.worldPosition;
  const raw = JSON.stringify(old);
  window.localStorage.setItem(LEGACY_STORAGE_KEY, raw);
  const restored = createInitialState(loadSaveData());
  saveGameState(restored);
  expect(restored.worldPosition).toEqual({ x: -86, y: 0, z: 4 });
  expect(restored.detective.completedStageIds).toEqual(["solglantan"]);
  expect(restored.audioEnabled).toBe(false);
  expect(window.localStorage.getItem(LEGACY_STORAGE_KEY)).toBe(raw);
  expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).version).toBe(3);
});

it("round-trips an additive wardrobe selection without altering identity, progress or terrain data", async () => {
  const { gameReducer } = await import("../application/progression");
  const { decodeSaveData } = await import("./storage");
  const original = gameReducer(defaultGameState, {
    type: "startGame",
    characterId: "jennie",
    gameIdentity: createGameIdentity(),
  });
  const changed = gameReducer(original, { type: "setWardrobeMode", mode: "pajamas" });
  expect(changed).toEqual({ ...original, wardrobeMode: "pajamas" });
  const data = toSaveData(changed);
  const loaded = decodeSaveData(data);
  expect(loaded?.wardrobeMode).toBe("pajamas");
  expect(createInitialState(loaded).wardrobeMode).toBe("pajamas");
  const { wardrobeMode: _removed, ...legacy } = data;
  expect(_removed).toBe("pajamas");
  expect(createInitialState(decodeSaveData(legacy)).wardrobeMode).toBe("auto");
  expect(decodeSaveData({ ...data, wardrobeMode: "broken" })?.wardrobeMode).toBe("auto");
  const animal = gameReducer(defaultGameState, { type: "startGame", characterId: "stella" });
  expect(gameReducer(animal, { type: "setWardrobeMode", mode: "pajamas" })).toBe(animal);
});

it("preserves Jennie's manual spa outfit on reload and rejects it for other avatars", async () => {
  const { gameReducer } = await import("../application/progression");
  const { decodeSaveData } = await import("./storage");
  const original = gameReducer(defaultGameState, {
    type: "startGame",
    characterId: "jennie",
    gameIdentity: createGameIdentity(),
  });
  const changed = gameReducer(original, { type: "setWardrobeMode", mode: "spa" });
  expect(changed).toEqual({ ...original, wardrobeMode: "spa" });
  const data = toSaveData(changed);
  expect(createInitialState(decodeSaveData(data)).wardrobeMode).toBe("spa");
  const johan = gameReducer(defaultGameState, { type: "startGame", characterId: "johan" });
  expect(gameReducer(johan, { type: "setWardrobeMode", mode: "spa" })).toBe(johan);
  expect(decodeSaveData({ ...data, selectedCharacterId: "johan" })?.wardrobeMode).toBe("auto");
  expect(createInitialState({ ...data, selectedCharacterId: "stella" }).wardrobeMode).toBe("auto");
  expect(gameReducer(changed, { type: "setWardrobeMode", mode: "auto" })).toEqual(original);
});

it("saves and restores exactly one optional named pet without altering the adventure", async () => {
  const { gameReducer } = await import("../application/progression");
  const { decodeSaveData } = await import("./storage");
  const state = gameReducer(defaultGameState, {
    type: "startGame",
    characterId: "jennie",
    gameIdentity: createGameIdentity(),
  });
  expect(state.petCompanion).toBeUndefined();
  const dog = gameReducer(state, {
    type: "setPetCompanion",
    pet: { species: "dog", name: "  Lord Timmy  " },
  });
  expect(dog).toEqual({ ...state, petCompanion: { species: "dog", name: "Lord Timmy" } });
  const data = toSaveData(dog),
    restored = decodeSaveData(data);
  expect(restored?.petCompanion).toEqual(dog.petCompanion);
  expect(createInitialState(restored).petCompanion).toEqual(dog.petCompanion);
  const cat = gameReducer(dog, { type: "setPetCompanion", pet: { species: "cat", name: "Maja" } });
  expect(createInitialState(decodeSaveData(toSaveData(cat))).petCompanion).toEqual(
    cat.petCompanion,
  );
  expect(gameReducer(cat, { type: "setPetCompanion" })).toEqual(state);
  expect(gameReducer(cat, { type: "setPetCompanion", pet: { species: "dog", name: "  " } })).toBe(
    cat,
  );
  expect(
    decodeSaveData({ ...data, petCompanion: { species: "dragon", name: "Smaug" } })?.petCompanion,
  ).toBeUndefined();
  expect(decodeSaveData(toSaveData(state))?.petCompanion).toBeUndefined();
});

test("whistled rocket parking persists without changing the existing player and fleet pose", async () => {
  const { decodeSaveData } = await import("./storage");
  const state = {
    ...defaultGameState,
    selectedCharacterId: "johan" as const,
    worldRocket: { position: { x: 5, y: 3, z: 8 }, exitPosition: { x: 7, y: 3, z: 8 }, yaw: 1 },
  };
  const saved = toSaveData(state);
  expect(decodeSaveData(saved)?.worldRocket).toEqual(state.worldRocket);
  expect(
    decodeSaveData({ ...saved, worldRocket: { ...state.worldRocket, yaw: NaN } })?.worldRocket,
  ).toBeUndefined();
  expect(createInitialState(decodeSaveData(saved)).worldRocket).toEqual(state.worldRocket);
});

test("parked airplane persists, rejects malformed flight parking, and preserves rocket state", async () => {
  const { decodeSaveData } = await import("./storage");
  const parking = { position: { x: 5, y: 3, z: 8 }, exitPosition: { x: 7, y: 3, z: 8 }, yaw: 1 };
  const state = {
    ...defaultGameState,
    selectedCharacterId: "johan" as const,
    worldAirplane: parking,
    worldRocket: parking,
  };
  const saved = toSaveData(state);
  expect(decodeSaveData(saved)?.worldAirplane).toEqual(parking);
  expect(decodeSaveData(saved)?.worldRocket).toEqual(parking);
  expect(createInitialState(decodeSaveData(saved)).worldAirplane).toEqual(parking);
  expect(
    decodeSaveData({ ...saved, worldAirplane: { ...parking, yaw: NaN } })?.worldAirplane,
  ).toBeUndefined();
});
