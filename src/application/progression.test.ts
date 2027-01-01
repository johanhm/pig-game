// @vitest-environment node
import { toSaveData } from "../platform/storage";
import { farmCases } from "../content/gameContent";
import { campaign } from "../content/story/campaign";
import { getActiveStage, getAvailableEvidence, getAvailableInterviews } from "../domain/detective";
import type { GameState, SceneId, WorldInteractable } from "../domain/model";
import { createInitialState, defaultGameState, gameReducer } from "./progression";
import { evidenceDiscoveryCue } from "./gameView";
import { selectOpenWorldView } from "./openWorldView";

const start = () => gameReducer(defaultGameState, { type: "startGame", characterId: "johan" });
function move(state: GameState, position: { x: number; y: number; z: number }) {
  return gameReducer(state, { type: "moveInWorld", position });
}
function target(state: GameState, sceneId: SceneId, id: string): WorldInteractable {
  const view = selectOpenWorldView(
    state,
    state.worldPosition,
    state.worldRegionId,
    getActiveStage(campaign, state.detective)?.id,
  );
  const ids = new Set(
    view.interactionBindings
      .filter((binding) => binding.legacySceneId === sceneId)
      .map((binding) => binding.interactableId),
  );
  const item = view.worldScene.interactables.find(
    (item) => ids.has(item.id) && (item.clueId === id || item.npcId === id),
  );
  if (!item) throw new Error(`Missing target ${id}`);
  return item;
}
function discoverStage(initial: GameState) {
  let state = initial;
  const stage = getActiveStage(campaign, state.detective)!;
  for (let pass = 0; pass < 3; pass++)
    for (const sceneId of stage.sceneIds) {
      for (const card of getAvailableEvidence(campaign, state.detective, sceneId)) {
        if (card.discovery.kind === "inspect") {
          const record = target(state, sceneId, card.discovery.targetId);
          state = move(state, record.position);
          if (record.requiresMagnifier && !state.magnifierEnabled)
            state = gameReducer(state, { type: "toggleMagnifier" });
          state = gameReducer(state, {
            type: "inspectEvidence",
            sceneId,
            targetId: card.discovery.targetId,
            interactableId: record.id,
          });
        }
        if (card.discovery.kind === "interview") {
          const npcId = card.discovery.npcId;
          const record = target(state, sceneId, npcId);
          state = move(state, record.position);
          state = gameReducer(state, {
            type: "openInterview",
            sceneId,
            npcId,
            interactableId: record.id,
          });
          for (const entry of getAvailableInterviews(campaign, state.detective, sceneId, npcId))
            state = gameReducer(state, {
              type: "interviewEvidence",
              sceneId,
              npcId,
              interviewId: entry.id,
            });
        }
      }
    }
  return state;
}

describe("continuous world and campaign", () => {
  it("starts in global overworld, all farms unlocked independently of story", () => {
    const state = start();
    expect(state.screen).toBe("overworld");
    expect(state.selectedCharacterId).toBe("johan");
    expect(state.unlockedCaseIds).toEqual(farmCases.map((f) => f.id));
  });
  it("enforces range, real source and magnifier; grants only the current investigation", () => {
    const initial = start();
    const item = target(initial, "solglantan-farm", "sol-hoofprints");
    const action = {
      type: "inspectEvidence" as const,
      sceneId: "solglantan-farm" as const,
      targetId: "sol-hoofprints",
      interactableId: item.id,
    };
    expect(gameReducer(initial, action)).toBe(initial);
    const near = move(initial, item.position);
    expect(gameReducer(near, action).detective).toEqual(near.detective);
    expect(gameReducer(near, action).lastDialogue?.lines[0].text).toContain("forstoringsglaset");
    const magnified = gameReducer(near, { type: "toggleMagnifier" });
    expect(gameReducer(magnified, { ...action, interactableId: "forged" })).toBe(magnified);
    expect(gameReducer(magnified, action).detective.evidenceIds).toContain("sol-hoofprints");
    expect(move(magnified, { x: 0, y: 0, z: 0 }).magnifierEnabled).toBe(false);
  });
  it("retains every found card after an unsupported deduction and requires evidence for all six stages", () => {
    let state = start();
    for (const stage of campaign.stages) {
      state = discoverStage(state);
      expect(getActiveStage(campaign, state.detective)?.id).toBe(stage.id);
      const wrong = gameReducer(state, {
        type: "submitDeduction",
        submission: { stageId: stage.id, answers: [] },
      });
      expect(wrong.detective.evidenceIds).toEqual(state.detective.evidenceIds);
      expect(wrong.deductionIssues.length).toBeGreaterThan(0);
      const pose = state.worldPosition;
      state = gameReducer(wrong, {
        type: "submitDeduction",
        submission: {
          stageId: stage.id,
          answers: stage.questions.map((q) => ({
            questionId: q.id,
            optionId: q.answerId,
            evidenceIds: q.proofSets[0],
          })),
        },
      });
      expect(state.detective.completedStageIds).toContain(stage.id);
      expect(state.worldPosition).toEqual(pose);
      if (state.screen === "reveal") {
        const save = createInitialState(toSaveData(state));
        expect(save.screen).toBe("reveal");
        expect(save.worldPosition).toEqual(pose);
        state = gameReducer(save, {
          type: "completeRevealCutscene",
          cutsceneId: `${stage.id}-onki-reveal`,
        });
      } else {
        expect(state.pendingStoryStageId).toBe(stage.id);
        state = createInitialState(toSaveData(state));
        expect(state.pendingStoryStageId).toBe(stage.id);
        state = gameReducer(state, { type: "dismissStoryReveal" });
      }
    }
    expect(getActiveStage(campaign, state.detective)).toBeNull();
    expect(state.detective.completedStageIds).toHaveLength(6);
    expect(state.screen).not.toBe("finale");
    expect(move(state, { x: 0, y: 0, z: 0 }).screen).toBe("overworld");
  });
  it("preserves parked Volvo across region changes and reloads", () => {
    const road = move(start(), { x: 0, y: 0, z: -62 });
    expect(road.worldRegionId).toBeNull();
    const farm = move(road, { x: 0, y: 0, z: -65 });
    expect(farm.worldRegionId).toBe("solglantan");
    expect(farm.activeSceneId).toBe("solglantan-farm");
    const vehicle = { position: farm.worldPosition, rotationY: 1.2, occupied: false };
    const parked = gameReducer(farm, {
      type: "moveInWorld",
      position: { x: 1, y: 0, z: -66 },
      vehicle,
    });
    expect(createInitialState(toSaveData(parked)).worldVehicle).toEqual(vehicle);
    expect(move(parked, { x: 0, y: 0, z: -60 }).worldVehicle).toEqual(vehicle);
  });
});

describe("versioned checkpoint recovery", () => {
  function legacyFarm() {
    const state = move(start(), { x: -86, y: 0, z: 4 });
    const save = toSaveData(state);
    save.version = 2;
    delete save.detective;
    save.playerPositionsByScene["kvallsviken-farm"] = { x: -8, y: 0, z: 4 };
    return save;
  }
  it("migrates local v2 farm coordinates and distrusts mismatched case ID", () => {
    const save = legacyFarm();
    save.checkpoint.currentCaseId = "solglantan";
    save.solvedCaseIds = ["missing", "solglantan", "solglantan"];
    const resumed = createInitialState(save);
    expect(resumed.worldPosition).toEqual({ x: -86, y: 0, z: 4 });
    expect(resumed.currentCaseId).toBe("kvallsviken");
    expect(resumed.solvedCaseIds).toEqual(["solglantan"]);
    expect(resumed.detective.completedStageIds).toEqual(["solglantan"]);
  });
  it("resumes unfinished legacy toilet and preserves its statistics, or safely resumes farm without old pending state", () => {
    const save = legacyFarm();
    save.checkpoint = {
      screen: "toilet",
      currentCaseId: "kvallsviken",
      activeSceneId: "kvallsviken-toilet",
    };
    save.pendingToilet = { caseId: "kvallsviken", hideoutId: "kva-net-shed" };
    save.stats = { wrongGuesses: 1, toiletTrips: 1 };
    const resumed = createInitialState(save);
    expect(resumed.pendingToilet).toEqual(save.pendingToilet);
    expect(gameReducer(resumed, { type: "finishToiletSequence" })).toMatchObject({
      screen: "farm",
      activeSceneId: "kvallsviken-farm",
      stats: save.stats,
    });
    delete save.pendingToilet;
    expect(createInitialState(save)).toMatchObject({
      screen: "farm",
      activeSceneId: "kvallsviken-farm",
      pendingToilet: null,
      stats: save.stats,
    });
  });
  it("resumes a final legacy farm reveal, then opens the motive investigation rather than ending the world", () => {
    const save = legacyFarm();
    save.checkpoint = {
      screen: "reveal",
      currentCaseId: "granbacka",
      activeSceneId: "granbacka-reveal",
    };
    save.solvedCaseIds = farmCases.map((f) => f.id);
    const resumed = createInitialState(save);
    expect(resumed.screen).toBe("reveal");
    const next = gameReducer(resumed, {
      type: "completeRevealCutscene",
      cutsceneId: "granbacka-onki-reveal",
    });
    expect(next.screen).not.toBe("finale");
    expect(getActiveStage(campaign, next.detective)?.id).toBe("pig-why");
  });
  it("rejects invalid movement and premature reveal completion; retains muted preference", () => {
    const state = start();
    expect(move(state, { x: NaN, y: 0, z: 0 })).toBe(state);
    expect(
      gameReducer(state, { type: "completeRevealCutscene", cutsceneId: "kvallsviken-onki-reveal" }),
    ).toBe(state);
    expect(
      createInitialState(toSaveData({ ...defaultGameState, audioEnabled: false })).audioEnabled,
    ).toBe(false);
  });
});

it("emits discovery audio only for committed new physical findings", () => {
  expect(evidenceDiscoveryCue([], [])).toBeNull();
  expect(evidenceDiscoveryCue(["sol-hoofprints"], ["sol-hoofprints"])).toBeNull();
  expect(evidenceDiscoveryCue([], ["sol-hoofprints"])).toBe("trackFound");
  expect(evidenceDiscoveryCue([], ["sol-apple"])).toBe("clueFound");
  expect(evidenceDiscoveryCue([], ["sol-echo", "sol-voluntary"])).toBeNull();
});

it("records autonomous glimpses without replacing intentional evidence feedback", () => {
  const state = move(start(), { x: 0, y: 0, z: -70 });
  const feedback = gameReducer(state, {
    type: "showSystemDialogue",
    sceneId: "solglantan-farm",
    dialogueId: "sol-track-hoof",
    lines: [{ speaker: "Spaning", text: "Förstoringsglas krävs", tone: "system" }],
  });
  const glimpse = gameReducer(feedback, {
    type: "recordOnkiObservation",
    caseId: "solglantan",
    observationId: "sol-hay-sighting",
    lines: [{ speaker: "Önki", text: "Nöff", tone: "system" }],
  });
  expect(glimpse.lastDialogue).toEqual(feedback.lastDialogue);
  expect(glimpse.observedOnkiMomentsByCase.solglantan).toContain("sol-hay-sighting");
  expect(glimpse.detective).toEqual(feedback.detective);
});

it("keeps the original and additional parked road cars distinct through a switch and reload", () => {
  const state = start();
  const first = { position: { x: 4, y: 0, z: 5 }, rotationY: 0.1, occupied: false };
  const parked = gameReducer(state, {
    type: "moveInWorld",
    position: first.position,
    vehicle: first,
  });
  const next = {
    vehicleId: "ow-volvo-amazon" as const,
    position: { x: 8, y: 0, z: 7 },
    rotationY: 0.2,
    occupied: true,
  };
  const switched = gameReducer(parked, {
    type: "moveInWorld",
    position: next.position,
    vehicle: next,
  });
  const restored = createInitialState(toSaveData(switched));
  expect(restored.worldVehicle).toEqual(next);
  expect(restored.worldVehicles?.["ow-volvo"]).toEqual(first);
  expect(restored.worldVehicles?.["ow-volvo-amazon"]?.position).toEqual(next.position);
});
