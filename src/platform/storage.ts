import { normalizePetCompanion } from "../domain/petCompanion";
import { canChangeOutfit, normalizeWardrobeMode } from "../domain/wardrobe";
import type { DetectiveStageId } from "../domain/detectiveState";
import type { GameState, PlayerCharacterId, SaveData, SceneId, Vector3Like } from "../domain/model";

export const STORAGE_KEY = "find-the-onki-save-v3";
export const LEGACY_STORAGE_KEY = "find-the-onki-save-v2";

/** Identity is opaque and local to this playthrough, never derived from player names. */
export function createGameIdentity(): string {
  const crypto = globalThis.crypto;
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export function isGameIdentity(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(value)
  );
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isVector3Like(value: unknown): value is Vector3Like {
  return (
    !!value &&
    typeof value === "object" &&
    Number.isFinite((value as Vector3Like).x) &&
    Number.isFinite((value as Vector3Like).y) &&
    Number.isFinite((value as Vector3Like).z)
  );
}

function isPlayerCharacterId(value: unknown): value is PlayerCharacterId {
  return (
    value === "johan" ||
    value === "jennie" ||
    value === "hamna" ||
    value === "henny" ||
    value === "stella" ||
    value === "ture"
  );
}

function sanitizeRecord(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const entries: Array<[string, string[]]> = Object.entries(
    value as Record<string, unknown>,
  ).flatMap(([key, entry]) => (isStringArray(entry) ? [[key, entry]] : []));

  return Object.fromEntries(entries);
}

function sanitizePositionRecord(value: unknown): Record<string, Vector3Like> {
  if (!value || typeof value !== "object") {
    return {};
  }

  const entries: Array<[string, Vector3Like]> = Object.entries(
    value as Record<string, unknown>,
  ).flatMap(([key, entry]) => (isVector3Like(entry) ? [[key, entry]] : []));

  return Object.fromEntries(entries);
}

function isSceneId(value: unknown): value is SceneId {
  return (
    value === "overworld" ||
    value === "solglantan-farm" ||
    value === "solglantan-toilet" ||
    value === "solglantan-reveal" ||
    value === "kvallsviken-farm" ||
    value === "kvallsviken-toilet" ||
    value === "kvallsviken-reveal" ||
    value === "granbacka-farm" ||
    value === "granbacka-toilet" ||
    value === "granbacka-reveal" ||
    value === "tulpanfarmen-farm"
  );
}

function isDetectiveStageId(value: unknown): value is DetectiveStageId {
  return (
    typeof value === "string" &&
    ["solglantan", "kvallsviken", "granbacka", "pig-why", "gold", "tulip"].includes(value)
  );
}
export function toSaveData(state: GameState): SaveData {
  const checkpoint =
    state.screen === "landing"
      ? {
          screen: "landing" as const,
          currentCaseId: null,
          activeSceneId: null,
        }
      : {
          screen: state.screen,
          currentCaseId:
            state.screen === "farm" || state.screen === "toilet" || state.screen === "reveal"
              ? state.currentCaseId
              : null,
          activeSceneId: state.screen === "finale" ? null : state.activeSceneId,
        };

  return {
    version: 3,
    gameIdentity: state.gameIdentity,
    worldPosition: state.worldPosition,
    worldVehicle: state.worldVehicle,
    worldVehicles: state.worldVehicles,
    worldRocket: state.worldRocket,
    worldAirplane: state.worldAirplane,
    detective: state.detective,
    pendingStoryStageId: state.pendingStoryStageId,
    selectedCharacterId: state.selectedCharacterId,
    ...(normalizePetCompanion(state.petCompanion)
      ? { petCompanion: normalizePetCompanion(state.petCompanion) }
      : {}),
    wardrobeMode: canChangeOutfit(state.selectedCharacterId)
      ? normalizeWardrobeMode(state.wardrobeMode, state.selectedCharacterId)
      : "auto",
    unlockedCaseIds: state.unlockedCaseIds,
    solvedCaseIds: state.solvedCaseIds,
    cluesByCase: state.cluesByCase,
    talkedToByCase: state.talkedToByCase,
    observedOnkiMomentsByCase: state.observedOnkiMomentsByCase,
    discoveredInteractablesByScene: state.discoveredInteractablesByScene,
    playerPositionsByScene: state.playerPositionsByScene,
    seenCutsceneIds: state.seenCutsceneIds,
    checkpoint,
    pendingToilet: state.pendingToilet,
    stats: state.stats,
    audioEnabled: state.audioEnabled,
    magnifierEnabled: state.magnifierEnabled,
  };
}

export function saveGameState(state: GameState) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toSaveData(state)));
  } catch {
    // Storage may be disabled or full. Keep the game playable in memory.
  }
}

/** Validate the current story data independently of any storage namespace. */
export function decodeSaveData(value: unknown): SaveData | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  try {
    const parsed = value as Partial<SaveData>;
    if (
      (parsed.version !== 2 && parsed.version !== 3) ||
      typeof parsed.audioEnabled !== "boolean" ||
      !parsed.checkpoint ||
      typeof parsed.checkpoint !== "object"
    ) {
      return null;
    }

    return {
      version: parsed.version,
      gameIdentity: isGameIdentity(parsed.gameIdentity) ? parsed.gameIdentity : null,
      worldPosition: isVector3Like(parsed.worldPosition) ? parsed.worldPosition : undefined,
      worldVehicle:
        parsed.worldVehicle &&
        isVector3Like(parsed.worldVehicle.position) &&
        Number.isFinite(parsed.worldVehicle.rotationY) &&
        typeof parsed.worldVehicle.occupied === "boolean"
          ? {
              position: parsed.worldVehicle.position,
              rotationY: parsed.worldVehicle.rotationY,
              occupied: parsed.worldVehicle.occupied,
              ...(parsed.worldVehicle.vehicleId === "ow-volvo-amazon" ||
              parsed.worldVehicle.vehicleId === "ow-cadillac-eldorado" ||
              parsed.worldVehicle.vehicleId === "ow-scania-v8"
                ? { vehicleId: parsed.worldVehicle.vehicleId }
                : {}),
            }
          : null,
      worldVehicles: parseParkedFleet(parsed.worldVehicles),
      worldRocket:
        parsed.worldRocket &&
        isVector3Like(parsed.worldRocket.position) &&
        isVector3Like(parsed.worldRocket.exitPosition) &&
        Number.isFinite(parsed.worldRocket.yaw)
          ? parsed.worldRocket
          : undefined,
      worldAirplane:
        parsed.worldAirplane &&
        isVector3Like(parsed.worldAirplane.position) &&
        isVector3Like(parsed.worldAirplane.exitPosition) &&
        Number.isFinite(parsed.worldAirplane.yaw)
          ? parsed.worldAirplane
          : undefined,
      detective:
        parsed.detective &&
        Array.isArray(parsed.detective.completedStageIds) &&
        parsed.detective.completedStageIds.every(isDetectiveStageId) &&
        isStringArray(parsed.detective.evidenceIds) &&
        Number.isSafeInteger(parsed.detective.attempts) &&
        parsed.detective.attempts >= 0
          ? parsed.detective
          : undefined,
      pendingStoryStageId: isDetectiveStageId(parsed.pendingStoryStageId)
        ? parsed.pendingStoryStageId
        : null,
      selectedCharacterId: isPlayerCharacterId(parsed.selectedCharacterId)
        ? parsed.selectedCharacterId
        : null,
      ...(normalizePetCompanion(parsed.petCompanion)
        ? { petCompanion: normalizePetCompanion(parsed.petCompanion) }
        : {}),
      wardrobeMode: canChangeOutfit(parsed.selectedCharacterId)
        ? normalizeWardrobeMode(parsed.wardrobeMode, parsed.selectedCharacterId)
        : "auto",
      unlockedCaseIds: isStringArray(parsed.unlockedCaseIds) ? parsed.unlockedCaseIds : [],
      solvedCaseIds: isStringArray(parsed.solvedCaseIds) ? parsed.solvedCaseIds : [],
      cluesByCase: sanitizeRecord(parsed.cluesByCase),
      talkedToByCase: sanitizeRecord(parsed.talkedToByCase),
      observedOnkiMomentsByCase: sanitizeRecord(parsed.observedOnkiMomentsByCase),
      discoveredInteractablesByScene: sanitizeRecord(parsed.discoveredInteractablesByScene),
      playerPositionsByScene: sanitizePositionRecord(parsed.playerPositionsByScene),
      seenCutsceneIds: isStringArray(parsed.seenCutsceneIds) ? parsed.seenCutsceneIds : [],
      checkpoint: {
        screen:
          parsed.checkpoint.screen === "landing" ||
          parsed.checkpoint.screen === "overworld" ||
          parsed.checkpoint.screen === "farm" ||
          parsed.checkpoint.screen === "toilet" ||
          parsed.checkpoint.screen === "reveal" ||
          parsed.checkpoint.screen === "finale"
            ? parsed.checkpoint.screen
            : "landing",
        currentCaseId:
          typeof parsed.checkpoint.currentCaseId === "string"
            ? parsed.checkpoint.currentCaseId
            : null,
        activeSceneId: isSceneId(parsed.checkpoint.activeSceneId)
          ? parsed.checkpoint.activeSceneId
          : null,
      },
      pendingToilet:
        parsed.pendingToilet &&
        typeof parsed.pendingToilet.caseId === "string" &&
        typeof parsed.pendingToilet.hideoutId === "string"
          ? { caseId: parsed.pendingToilet.caseId, hideoutId: parsed.pendingToilet.hideoutId }
          : null,
      stats:
        parsed.stats &&
        typeof parsed.stats === "object" &&
        Number.isSafeInteger(parsed.stats.wrongGuesses) &&
        parsed.stats.wrongGuesses >= 0 &&
        Number.isSafeInteger(parsed.stats.toiletTrips) &&
        parsed.stats.toiletTrips >= 0
          ? parsed.stats
          : { wrongGuesses: 0, toiletTrips: 0 },
      audioEnabled: parsed.audioEnabled,
      magnifierEnabled:
        typeof parsed.magnifierEnabled === "boolean" ? parsed.magnifierEnabled : false,
    };
  } catch {
    return null;
  }
}

export function loadSaveData(): SaveData | null {
  if (typeof window === "undefined") return null;
  try {
    const text =
      window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    return text ? decodeSaveData(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

function parseParkedFleet(value: unknown): SaveData["worldVehicles"] {
  if (!value || typeof value !== "object") return undefined;
  const fleet: NonNullable<SaveData["worldVehicles"]> = {};
  for (const id of [
    "ow-volvo",
    "ow-volvo-amazon",
    "ow-cadillac-eldorado",
    "ow-scania-v8",
  ] as const) {
    const pose = (value as NonNullable<SaveData["worldVehicles"]>)[id];
    if (
      pose &&
      isVector3Like(pose.position) &&
      Number.isFinite(pose.rotationY) &&
      typeof pose.occupied === "boolean"
    ) {
      fleet[id] = {
        position: pose.position,
        rotationY: pose.rotationY,
        occupied: false,
        ...(id === "ow-volvo" ? {} : { vehicleId: id }),
      };
    }
  }
  return fleet;
}
