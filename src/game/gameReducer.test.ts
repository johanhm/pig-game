import { farmCases } from "../data/gameContent";
import { defaultGameState, gameReducer } from "./gameReducer";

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
