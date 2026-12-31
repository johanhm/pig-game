import { toSaveData } from "../platform/storage";
import { farmCases } from "../content/gameContent";
import { createInitialState, defaultGameState, gameReducer } from "./progression";

describe("gameReducer", () => {
  it("starts a new 3D game in the overworld with the selected character", () => {
    const nextState = gameReducer(defaultGameState, {
      type: "startGame",
      characterId: "johan",
    });

    expect(nextState.screen).toBe("overworld");
    expect(nextState.activeSceneId).toBe("overworld");
    expect(nextState.selectedCharacterId).toBe("johan");
    expect(nextState.unlockedCaseIds).toEqual(farmCases.map((farmCase) => farmCase.id));
  });

  it("stores npc progress, clue unlocks and scene discovery", () => {
    const startedState = gameReducer(defaultGameState, {
      type: "startGame",
      characterId: "jennie",
    });
    const caseState = gameReducer(startedState, {
      type: "enterScene",
      screen: "farm",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
    });
    const talkedState = gameReducer(caseState, {
      type: "talkToNpc",
      caseId: "solglantan",
      sceneId: "solglantan-farm",
      npcId: "marta",
      interactableId: "sol-npc-marta",
      revealClueIds: ["sol-blue-bag", "sol-echo"],
      lines: [],
    });

    expect(talkedState.talkedToByCase.solglantan).toEqual(["marta"]);
    expect(talkedState.cluesByCase.solglantan).toEqual(["sol-blue-bag", "sol-echo"]);
    expect(talkedState.discoveredInteractablesByScene["solglantan-farm"]).toEqual([
      "sol-npc-marta",
    ]);
  });

  it("toggles the magnifier in farm mode and clears it when leaving the scene flow", () => {
    const startedState = gameReducer(defaultGameState, {
      type: "startGame",
      characterId: "jennie",
    });
    const farmState = gameReducer(startedState, {
      type: "enterScene",
      screen: "farm",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
    });
    const magnifierState = gameReducer(farmState, {
      type: "toggleMagnifier",
    });
    const overworldState = gameReducer(magnifierState, {
      type: "returnToOverworld",
    });

    expect(magnifierState.magnifierEnabled).toBe(true);
    expect(overworldState.magnifierEnabled).toBe(false);
  });

  it("routes a wrong hideout choice through the matching toilet scene and back to the farm", () => {
    const startedState = gameReducer(defaultGameState, {
      type: "startGame",
      characterId: "henny",
    });
    const unlockedState = {
      ...startedState,
      unlockedCaseIds: ["solglantan", "kvallsviken"],
    };
    const caseState = gameReducer(unlockedState, {
      type: "enterScene",
      screen: "farm",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
    });
    const wrongState = gameReducer(caseState, {
      type: "inspectHideout",
      caseId: "kvallsviken",
      sceneId: "kvallsviken-farm",
      hideoutId: "kva-net-shed",
    });
    const returnedState = gameReducer(wrongState, {
      type: "finishToiletSequence",
    });

    expect(wrongState.screen).toBe("toilet");
    expect(wrongState.activeSceneId).toBe("kvallsviken-toilet");
    expect(wrongState.pendingToilet).toEqual({
      caseId: "kvallsviken",
      hideoutId: "kva-net-shed",
    });
    expect(wrongState.stats.wrongGuesses).toBe(1);
    expect(wrongState.stats.toiletTrips).toBe(1);
    expect(returnedState.screen).toBe("farm");
    expect(returnedState.activeSceneId).toBe("kvallsviken-farm");
    expect(returnedState.currentCaseId).toBe("kvallsviken");
    expect(returnedState.pendingToilet).toBeNull();
  });

  it("unlocks the next farms and only reaches finale after the last reveal", () => {
    const startedState = gameReducer(defaultGameState, {
      type: "startGame",
      characterId: "johan",
    });
    const caseState = gameReducer(startedState, {
      type: "enterScene",
      screen: "farm",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
    });
    const revealState = gameReducer(caseState, {
      type: "inspectHideout",
      caseId: "solglantan",
      sceneId: "solglantan-farm",
      hideoutId: "sol-cellar",
    });
    const overworldAfterSol = gameReducer(revealState, {
      type: "completeRevealCutscene",
      cutsceneId: "solglantan-onki-reveal",
    });
    const kvallsvikenState = gameReducer(overworldAfterSol, {
      type: "enterScene",
      screen: "farm",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
    });
    const kvallsvikenReveal = gameReducer(kvallsvikenState, {
      type: "inspectHideout",
      caseId: "kvallsviken",
      sceneId: "kvallsviken-farm",
      hideoutId: "kva-boat-hall",
    });
    const overworldAfterKva = gameReducer(kvallsvikenReveal, {
      type: "completeRevealCutscene",
      cutsceneId: "kvallsviken-onki-reveal",
    });
    const granbackaState = gameReducer(overworldAfterKva, {
      type: "enterScene",
      screen: "farm",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
    });
    const granbackaReveal = gameReducer(granbackaState, {
      type: "inspectHideout",
      caseId: "granbacka",
      sceneId: "granbacka-farm",
      hideoutId: "gra-bastu-barn",
    });
    const finaleState = gameReducer(granbackaReveal, {
      type: "completeRevealCutscene",
      cutsceneId: "granbacka-onki-reveal",
    });

    expect(revealState.screen).toBe("reveal");
    expect(revealState.activeSceneId).toBe("solglantan-reveal");
    expect(revealState.solvedCaseIds).toContain("solglantan");
    expect(revealState.unlockedCaseIds).toContain("kvallsviken");
    expect(overworldAfterSol.screen).toBe("overworld");
    expect(kvallsvikenReveal.activeSceneId).toBe("kvallsviken-reveal");
    expect(kvallsvikenReveal.unlockedCaseIds).toContain("granbacka");
    expect(overworldAfterKva.screen).toBe("overworld");
    expect(granbackaReveal.activeSceneId).toBe("granbacka-reveal");
    expect(finaleState.screen).toBe("finale");
    expect(finaleState.seenCutsceneIds).toContain("solglantan-onki-reveal");
    expect(finaleState.seenCutsceneIds).toContain("kvallsviken-onki-reveal");
    expect(finaleState.seenCutsceneIds).toContain("granbacka-onki-reveal");
    expect(finaleState.solvedCaseIds).toEqual(farmCases.map((farmCase) => farmCase.id));
  });
});

describe("checkpoint recovery and invariant guards", () => {
  const start = () => gameReducer(defaultGameState, { type: "startGame", characterId: "johan" });
  const farm = () =>
    gameReducer(start(), {
      type: "enterScene",
      screen: "farm",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
    });
  it("resumes an unfinished toilet sequence and does not count the mistake twice", () => {
    const wrong = gameReducer(farm(), {
      type: "inspectHideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-net-shed",
    });
    const resumed = createInitialState(toSaveData(wrong));
    expect(resumed.pendingToilet).toEqual(wrong.pendingToilet);
    expect(gameReducer(resumed, { type: "finishToiletSequence" })).toMatchObject({
      screen: "farm",
      activeSceneId: "kvallsviken-farm",
      stats: { wrongGuesses: 1, toiletTrips: 1 },
    });
  });
  it("recovers older v2 toilet saves that never contained pending state", () => {
    const wrong = gameReducer(farm(), {
      type: "inspectHideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-net-shed",
    });
    const save = toSaveData(wrong);
    delete save.pendingToilet;
    const resumed = createInitialState(save);
    expect(resumed).toMatchObject({
      screen: "farm",
      activeSceneId: "kvallsviken-farm",
      pendingToilet: null,
      stats: { wrongGuesses: 1, toiletTrips: 1 },
    });
  });
  it("resumes the last reveal even though every case has been solved", () => {
    const reveal = {
      ...start(),
      screen: "reveal" as const,
      activeSceneId: "granbacka-reveal" as const,
      currentCaseId: "granbacka",
      solvedCaseIds: farmCases.map(({ id }) => id),
    };
    const resumed = createInitialState(toSaveData(reveal));
    expect(resumed.screen).toBe("reveal");
    expect(
      gameReducer(resumed, { type: "completeRevealCutscene", cutsceneId: "granbacka-onki-reveal" })
        .screen,
    ).toBe("finale");
  });
  it("uses authored scene ownership instead of corrupted case id and filters unknown/duplicate solved cases", () => {
    const save = toSaveData(farm());
    save.checkpoint.currentCaseId = "solglantan";
    save.solvedCaseIds = ["does-not-exist", "solglantan", "solglantan"];
    const resumed = createInitialState(save);
    expect(resumed.currentCaseId).toBe("kvallsviken");
    expect(resumed.solvedCaseIds).toEqual(["solglantan"]);
  });
  it("preserves muted preference across a fresh landing reload", () => {
    expect(
      createInitialState(toSaveData({ ...defaultGameState, audioEnabled: false })).audioEnabled,
    ).toBe(false);
  });
  it("rejects stale scene callbacks, invalid destinations, nonexistent hideouts and premature reveal completion", () => {
    const state = farm();
    expect(
      gameReducer(state, {
        type: "setPlayerPosition",
        sceneId: "overworld",
        position: { x: 1, y: 0, z: 0 },
      }),
    ).toBe(state);
    expect(
      gameReducer(state, {
        type: "enterScene",
        screen: "farm",
        sceneId: "granbacka-farm",
        caseId: "solglantan",
      }),
    ).toBe(state);
    expect(
      gameReducer(state, {
        type: "inspectHideout",
        caseId: "kvallsviken",
        sceneId: "kvallsviken-farm",
        hideoutId: "not-a-hideout",
      }),
    ).toBe(state);
    expect(
      gameReducer(state, { type: "completeRevealCutscene", cutsceneId: "kvallsviken-onki-reveal" }),
    ).toBe(state);
  });
});
