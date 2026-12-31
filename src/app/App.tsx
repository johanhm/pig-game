import type {
  DialogueFollowUpOption,
  NPCDialogue,
  OnkiObservation,
  OnkiSoundCue,
  SoundEffect,
  SoundtrackMood,
  VehicleEngineState,
  WorldInteractable,
} from "../domain/model";
import { useGame } from "./GameProvider";
import { buildFollowUpConversation, getObjectiveText } from "../application/selectors";
import { availableCharacters, dialogueEnhancements, selectGameView } from "../application/gameView";
import { resolveWorldInteraction } from "../application/interaction";
import { type CSSProperties, startTransition, useEffect, useMemo, useState } from "react";
import { useGameAudio } from "../platform/audio/useGameAudio";
import { isOverlayDebugSourceHidden, parseOverlayDebugParams } from "../rendering/overlayDebug";
import { TopBar } from "../ui/TopBar";
import { LandingScreen } from "../ui/screens/LandingScreen";
import { FinaleScreen } from "../ui/screens/FinaleScreen";
import { MagnifierButton, WorldLayout } from "../ui/WorldLayout";
import { WorldViewport } from "../rendering/WorldViewport";
import { RevealOverlay } from "../ui/RevealOverlay";

function getSoundtrack(screen: string): SoundtrackMood {
  switch (screen) {
    case "overworld":
      return "overworld";
    case "farm":
      return "farm";
    case "toilet":
      return "toilet";
    case "reveal":
      return "reveal";
    case "finale":
      return "finale";
    default:
      return "landing";
  }
}

export default function App() {
  const { state, dispatch } = useGame();
  const view = useMemo(() => selectGameView(state), [state]);
  const {
    character,
    avatarConfig,
    scene,
    renderScene,
    activeCase,
    activeProgress,
    observedOnkiNotes,
    transcriptLines,
    discoveredInteractableIds,
    sceneHasTracks,
    playerPosition,
    isLastReveal,
  } = view;
  const [revealReady, setRevealReady] = useState(false);
  const [dialogueMomentVersion, setDialogueMomentVersion] = useState(0);
  const soundtrack = renderScene?.soundtrack ?? getSoundtrack(state.screen);
  const { playEffect, signalInteraction, setVehicleEngineState } = useGameAudio(
    state.audioEnabled,
    soundtrack,
  );
  const overlayDebugConfig = useMemo(
    () =>
      parseOverlayDebugParams(
        typeof window === "undefined" ? "" : window.location.search,
        import.meta.env.DEV,
      ),
    [],
  );
  const hideCutsceneOverlay = isOverlayDebugSourceHidden(overlayDebugConfig, "cutscene");
  const revealCutscene = state.screen === "reveal" ? (renderScene?.cutscene ?? null) : null;
  const revealOverlayVisible = !!revealCutscene && revealReady && !hideCutsceneOverlay;

  useEffect(() => {
    if (state.screen !== "reveal") {
      setRevealReady(false);
    }
  }, [state.activeSceneId, state.screen]);

  useEffect(() => {
    if (state.lastDialogue) {
      setDialogueMomentVersion((current) => current + 1);
    }
  }, [state.lastDialogue]);

  useEffect(() => {
    if (state.screen === "landing" || state.screen === "finale") {
      setVehicleEngineState({
        active: false,
        speedNormalized: 0,
        throttleAmount: 0,
        slipAmount: 0,
        handbrake: false,
        reversing: false,
        brakeAmount: 0,
      } satisfies VehicleEngineState);
    }
  }, [setVehicleEngineState, state.screen]);

  const shellStyle = {
    ["--player-accent" as string]: character?.accent ?? "#c96b3f",
  } as CSSProperties;

  function runAction(action: Parameters<typeof dispatch>[0], effect?: SoundEffect) {
    if (effect) {
      playEffect(effect);
    } else {
      signalInteraction();
    }

    startTransition(() => {
      dispatch(action);
    });
  }

  function handleRestart() {
    signalInteraction();
    const confirmed = window.confirm("Vill du borja om och nollstalla den lokala 3D-sparfilen?");
    if (!confirmed) {
      return;
    }

    runAction({ type: "restartGame" }, "travel");
  }

  function playOnkiCue(soundCue: OnkiSoundCue) {
    playEffect(soundCue === "pig-reveal" ? "pigReveal" : "pigRustle");
  }

  function handleOnkiObservation(observation: OnkiObservation) {
    if (!activeCase) {
      return;
    }

    if (activeProgress.observedOnkiMomentIds.includes(observation.id)) {
      return;
    }

    signalInteraction();
    startTransition(() => {
      dispatch({
        type: "recordOnkiObservation",
        caseId: activeCase.id,
        observationId: observation.id,
        lines: observation.lines,
      });
    });
  }

  function handleWorldInteractable(interactable: WorldInteractable) {
    const command = resolveWorldInteraction(state, view, interactable);
    if (command) runAction(command.action, command.effect);
  }

  function handleDialogueFollowUp(npc: NPCDialogue, topic: DialogueFollowUpOption) {
    if (!character || !renderScene) {
      return;
    }

    runAction(
      {
        type: "showSystemDialogue",
        sceneId: renderScene.sceneId,
        dialogueId: npc.id,
        lines: buildFollowUpConversation(character, npc.name, topic),
      },
      "talk",
    );
  }

  const locationTitle =
    state.screen === "landing"
      ? "Start"
      : state.screen === "finale"
        ? "Final"
        : (scene?.title ?? "3D-varlden");

  return (
    <main className="app-shell" style={shellStyle}>
      <TopBar
        character={character}
        currentLocation={locationTitle}
        audioEnabled={state.audioEnabled}
        wrongGuesses={state.stats.wrongGuesses}
        toiletTrips={state.stats.toiletTrips}
        onToggleAudio={() => runAction({ type: "toggleAudio" }, "click")}
        onRestart={handleRestart}
      />

      {state.screen === "landing" ? (
        <LandingScreen
          characters={availableCharacters}
          onStart={(characterId) => runAction({ type: "startGame", characterId }, "travel")}
        />
      ) : null}

      {state.screen === "finale" && character ? (
        <FinaleScreen
          character={character}
          wrongGuesses={state.stats.wrongGuesses}
          toiletTrips={state.stats.toiletTrips}
          solvedCount={state.solvedCaseIds.length}
          onRestart={handleRestart}
        />
      ) : null}

      {state.screen !== "landing" &&
      state.screen !== "finale" &&
      character &&
      avatarConfig &&
      renderScene &&
      playerPosition ? (
        <WorldLayout
          character={character}
          sceneTitle={renderScene.title}
          objective={renderScene.objective ?? getObjectiveText(state)}
          clueTitles={activeProgress.clues.map((clue) => clue.title)}
          talkedNpcIds={activeProgress.talkedNpcIds.map((npcId) => {
            const npc = activeCase?.npcs.find((item) => item.id === npcId);
            return npc?.name ?? npcId;
          })}
          onkiObservationTitles={observedOnkiNotes.map((observation) => observation.title)}
          transcriptLines={transcriptLines}
          onBackToOverworld={() => runAction({ type: "returnToOverworld" }, "travel")}
          showBackToOverworld={state.screen === "farm" || state.screen === "toilet"}
          showMagnifier={state.screen === "farm" && sceneHasTracks}
          magnifierEnabled={state.magnifierEnabled}
          onToggleMagnifier={() => runAction({ type: "toggleMagnifier" }, "click")}
          activeCase={activeCase}
          dialogueEnhancements={dialogueEnhancements}
          npcActors={renderScene.npcActors}
          lastDialogueNpcId={state.lastDialogue?.npcId ?? null}
          onFollowUpChoice={handleDialogueFollowUp}
        >
          {state.screen === "farm" && sceneHasTracks ? (
            <div className="world-floating-tool">
              <MagnifierButton
                active={state.magnifierEnabled}
                onToggle={() => runAction({ type: "toggleMagnifier" }, "click")}
              />
            </div>
          ) : null}
          <WorldViewport
            scene={renderScene}
            character={character}
            avatarConfig={avatarConfig}
            activeCase={activeCase}
            clueIds={activeProgress.clueIds}
            talkedNpcIds={activeProgress.talkedNpcIds}
            discoveredInteractableIds={discoveredInteractableIds}
            playerPosition={playerPosition}
            magnifierEnabled={state.magnifierEnabled}
            observedOnkiMomentIds={activeProgress.observedOnkiMomentIds}
            onPlayerPositionChange={(sceneId, position) =>
              dispatch({ type: "setPlayerPosition", sceneId, position })
            }
            onInteractable={handleWorldInteractable}
            onOnkiObservation={handleOnkiObservation}
            onOnkiSoundCue={playOnkiCue}
            onVehicleAudioChange={setVehicleEngineState}
            onVehicleHorn={() => playEffect("horn")}
            onRevealReady={() => setRevealReady(true)}
            onToggleMagnifier={() => runAction({ type: "toggleMagnifier" }, "click")}
            cutsceneOverlayVisible={revealOverlayVisible}
            activeDialogueId={state.lastDialogue?.npcId ?? null}
            activeDialogueVersion={dialogueMomentVersion}
          />
          {revealOverlayVisible ? (
            <RevealOverlay
              title={revealCutscene?.overlayTitle ?? "Onki hittad"}
              text={revealCutscene?.overlayText ?? ""}
              buttonLabel={isLastReveal ? "Till slutet" : "Till overworlden"}
              onContinue={() =>
                runAction(
                  {
                    type: "completeRevealCutscene",
                    cutsceneId: revealCutscene?.id ?? "solglantan-onki-reveal",
                  },
                  "travel",
                )
              }
            />
          ) : null}
        </WorldLayout>
      ) : null}
    </main>
  );
}
