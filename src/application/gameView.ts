import { rocketAsset } from "../content/world/rocketAsset";
import { environmentAssets } from "../content/world/environmentAssets";
import {
  getActiveStage,
  getNotebook,
  getDeductionHint,
  getAvailableInterviews,
  submitDeduction,
  type DeductionSubmission,
} from "../domain/detective";
import { campaign } from "../content/story/campaign";
import type { GameState } from "../domain/model";
import { playerCharacters } from "../content/gameContent";
import { npcDialogueEnhancements } from "../content/dialogueEnhancements";
import { selectOpenWorldView } from "./openWorldView";
import { selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import type { BoundTerrain } from "../domain/world/terrainAuthority";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { Vector3Like, WorldLevelConfig } from "../domain/model";
import {
  getAvatarConfigByCharacterId,
  getCaseProgress,
  getCharacterById,
  getFarmCaseById,
  getObservedOnkiNotes,
  getWorldLevelById,
} from "./selectors";

export const availableCharacters = playerCharacters;
export const availableEnvironmentAssets = [...environmentAssets, rocketAsset];
export const dialogueEnhancements = npcDialogueEnhancements;

export function selectGameView(
  state: GameState,
  bound?: BoundTerrain,
  liveRead?: TerrainReader,
  focusOverride?: GameState["worldPosition"],
) {
  const character = getCharacterById(state.selectedCharacterId);
  const avatarConfig = getAvatarConfigByCharacterId(state.selectedCharacterId);
  const scene = getWorldLevelById(state.activeSceneId);
  const activeStage = getActiveStage(campaign, state.detective);
  const notebook = getNotebook(campaign, state.detective);
  const interviews =
    state.activeSceneId && state.lastDialogue?.npcId
      ? getAvailableInterviews(
          campaign,
          state.detective,
          state.activeSceneId,
          state.lastDialogue.npcId,
        ).map(({ id, prompt, speaker }) => ({ id, prompt, speaker }))
      : [];
  const storyReveal =
    campaign.stages.find((stage) => stage.id === state.pendingStoryStageId) ?? null;
  const generated =
    scene && bound
      ? selectPlannedOpenWorldView(
          state,
          bound,
          focusOverride ?? state.worldPosition,
          state.worldRegionId,
          activeStage?.id,
          liveRead,
        )
      : null;
  const worldView =
    generated?.view ??
    (scene
      ? selectOpenWorldView(state, state.worldPosition, state.worldRegionId, activeStage?.id)
      : null);
  const renderScene =
    worldView && scene ? renderWorldScene(worldView.worldScene, scene, state) : null;
  const activeCase = getFarmCaseById(state.currentCaseId ?? renderScene?.farmCaseId ?? null);
  const activeProgress = activeCase
    ? getCaseProgress(state, activeCase.id)
    : { clues: [], clueIds: [], talkedNpcIds: [], observedOnkiMomentIds: [], isSolved: false };
  const observedOnkiNotes = getObservedOnkiNotes(state, activeCase?.id ?? null);
  const transcriptLines = state.lastDialogue?.lines ?? null;
  const discoveredInteractableIds = [
    ...new Set(Object.values(state.discoveredInteractablesByScene).flat()),
  ];
  const sceneHasTracks = !!scene?.interactables.some((item) => item.interactionType === "track");
  const playerPosition = focusOverride ? state.worldPosition : worldView?.worldPosition;
  const isLastReveal = state.screen === "reveal" && !activeStage;
  return {
    generated,
    activeStageId: activeStage?.id ?? null,
    notebook,
    interviews,
    storyReveal: storyReveal ? { title: storyReveal.name, text: storyReveal.reveal } : null,
    character,
    avatarConfig,
    scene,
    renderScene,
    worldView,
    activeCase,
    activeProgress,
    observedOnkiNotes,
    transcriptLines,
    discoveredInteractableIds,
    sceneHasTracks,
    playerPosition,
    isLastReveal,
  };
}

export type GameView = ReturnType<typeof selectGameView>;

// Camera and pig live at the actual hideout exterior, not at a disconnected
// reveal scene. The player remains at their last world pose.
function renderWorldScene(
  world: WorldLevelConfig,
  logical: WorldLevelConfig,
  state: GameState,
): WorldLevelConfig {
  const visible = {
    ...world,
    kind: logical.kind,
    title: logical.kind === "overworld" ? world.title : logical.title,
    objective: logical.kind === "overworld" ? world.objective : logical.objective,
    soundtrack: logical.soundtrack,
    camera: logical.kind === "farm" ? logical.camera : world.camera,
  };
  if (logical.kind !== "reveal" || !logical.cutscene) return visible;
  const farm = getFarmCaseById(state.currentCaseId);
  const hideout = world.interactables.find(
    (item) => item.caseId === farm?.id && item.hideoutId === farm?.correctHideoutId,
  );
  if (!hideout || !logical.onkiActor?.reveal) return { ...visible, cutscene: logical.cutscene };
  const anchor = { x: hideout.position.x, y: hideout.position.y, z: hideout.position.z + 4.0 };
  const beats = logical.onkiActor.reveal.beats;
  const end = beats[beats.length - 1]?.position ?? { x: 0, y: 0, z: 0 };
  const at = (x: number, y: number, z: number): Vector3Like => ({
    x: anchor.x + x,
    y: anchor.y + y,
    z: anchor.z + z,
  });
  return {
    ...visible,
    camera: logical.camera,
    cutscene: {
      ...logical.cutscene,
      cameraStart: at(2.5, 2.1, 4.4),
      cameraEnd: at(1.0, 1.5, 3.8),
      focusStart: at(0, 0.8, 0),
      focusEnd: at(0, 0.7, 0),
    },
    onkiActor: {
      ...logical.onkiActor,
      sightings: undefined,
      reveal: {
        ...logical.onkiActor.reveal,
        beats: beats.map((beat) => ({
          ...beat,
          position: at(beat.position.x - end.x, beat.position.y - end.y, beat.position.z - end.z),
        })),
      },
    },
  };
}

export const detectiveHint = (state: GameState, questionId: string, level: 0 | 1 | 2) =>
  getDeductionHint(campaign, state.detective, questionId, level);
export const evaluateDeduction = (state: GameState, submission: DeductionSubmission) =>
  submitDeduction(campaign, state.detective, submission).accepted;

/** Post-commit audio intent: only truly acquired physical evidence emits a discovery sound. */
export function evidenceDiscoveryCue(previous: readonly string[], next: readonly string[]) {
  const card = campaign.evidence.find(
    (card) =>
      next.includes(card.id) && !previous.includes(card.id) && card.discovery.kind === "inspect",
  );
  if (!card || card.discovery.kind !== "inspect") return null;
  const { sceneId, targetId } = card.discovery;
  return getWorldLevelById(sceneId)?.interactables.some(
    (item) => item.clueId === targetId && item.interactionType === "track",
  )
    ? "trackFound"
    : "clueFound";
}
