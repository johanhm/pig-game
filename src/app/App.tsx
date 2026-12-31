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
import {
  availableCharacters,
  availableEnvironmentAssets,
  dialogueEnhancements,
  selectGameView,
  detectiveHint,
  evaluateDeduction,
  evidenceDiscoveryCue,
} from "../application/gameView";
import { resolveWorldInteraction } from "../application/interaction";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { usePropManifest } from "../platform/usePropManifest";
import { useGameAudio } from "../platform/audio/useGameAudio";
import { isOverlayDebugSourceHidden, parseOverlayDebugParams } from "../rendering/overlayDebug";
import { TopBar } from "../ui/TopBar";
import { LandingScreen } from "../ui/screens/LandingScreen";
import { FinaleScreen } from "../ui/screens/FinaleScreen";
import { MagnifierButton, WorldLayout } from "../ui/WorldLayout";
import { WorldViewport } from "../rendering/WorldViewport";
import { RevealOverlay } from "../ui/RevealOverlay";
import { DetectiveNotebook } from "../ui/detective/DetectiveNotebook";
import { DetectiveInterviews } from "../ui/detective/DetectiveInterviews";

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
  const propManifest = usePropManifest(state.screen !== "landing");
  const assets = useMemo(
    () => [...availableEnvironmentAssets, ...propManifest.assets],
    [propManifest.assets],
  );
  const {
    notebook,
    interviews,
    storyReveal,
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
  } = view;
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [revealReady, setRevealReady] = useState(false);
  const [dialogueMomentVersion, setDialogueMomentVersion] = useState(0);
  const soundtrack = renderScene?.soundtrack ?? getSoundtrack(state.screen);
  const {
    playEffect,
    playPassiveEffect,
    setEnabledFromGesture,
    signalInteraction,
    setVehicleEngineState,
  } = useGameAudio(state.audioEnabled, soundtrack);
  const previousEvidence = useRef(state.detective.evidenceIds);
  useEffect(() => {
    const cue = evidenceDiscoveryCue(previousEvidence.current, state.detective.evidenceIds);
    previousEvidence.current = state.detective.evidenceIds;
    if (cue) playPassiveEffect(cue);
  }, [state.detective.evidenceIds, playPassiveEffect]);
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

    // Discrete gameplay transitions must commit before the next navigation/reload.
    dispatch(action);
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
    playPassiveEffect(soundCue === "pig-reveal" ? "pigReveal" : "pigRustle");
  }

  function handleOnkiObservation(observation: OnkiObservation) {
    if (!activeCase) {
      return;
    }

    if (activeProgress.observedOnkiMomentIds.includes(observation.id)) {
      return;
    }

    signalInteraction();
    dispatch({
      type: "recordOnkiObservation",
      caseId: activeCase.id,
      observationId: observation.id,
      lines: observation.lines,
    });
  }

  function handleWorldInteractable(interactable: WorldInteractable) {
    const command = resolveWorldInteraction(state, view, interactable);
    if (command) {
      playPassiveEffect(command.effect);
      dispatch(command.action);
    }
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
        onToggleAudio={() => {
          setEnabledFromGesture(!state.audioEnabled);
          dispatch({ type: "toggleAudio" });
        }}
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
      worldView &&
      playerPosition ? (
        <WorldLayout
          character={character}
          sceneTitle={renderScene.title}
          objective={notebook.stage?.objective ?? renderScene.objective ?? getObjectiveText(state)}
          clueTitles={notebook.evidence.map((card) => card.title)}
          talkedNpcIds={activeProgress.talkedNpcIds.map((npcId) => {
            const npc = activeCase?.npcs.find((item) => item.id === npcId);
            return npc?.name ?? npcId;
          })}
          onkiObservationTitles={observedOnkiNotes.map((observation) => observation.title)}
          transcriptLines={transcriptLines}
          showMagnifier={state.screen === "farm" && sceneHasTracks}
          magnifierEnabled={state.magnifierEnabled}
          onToggleMagnifier={() => runAction({ type: "toggleMagnifier" }, "click")}
          activeCase={activeCase}
          dialogueEnhancements={dialogueEnhancements}
          npcActors={renderScene.npcActors}
          lastDialogueNpcId={state.lastDialogue?.npcId ?? null}
          onFollowUpChoice={handleDialogueFollowUp}
          showLegacyFollowups={false}
          extraTranscript={
            <DetectiveInterviews
              options={interviews}
              onSelect={(interviewId) => {
                if (state.activeSceneId && state.lastDialogue)
                  runAction(
                    {
                      type: "interviewEvidence",
                      sceneId: state.activeSceneId,
                      npcId: state.lastDialogue.npcId,
                      interviewId,
                    },
                    "talk",
                  );
              }}
            />
          }
          notebookButton={
            <button type="button" className="ghost-button" onClick={() => setNotebookOpen(true)}>
              Anteckningsboken
            </button>
          }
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
            worldView={worldView}
            assets={assets}
            controlsPaused={notebookOpen || !!storyReveal || state.screen === "toilet"}
            onUserGesture={signalInteraction}
            onFootstep={(surface) =>
              playPassiveEffect(surface === "grass" ? "footstepGrass" : "footstepGravel")
            }
            worldVehicle={state.worldVehicle}
            onWorldVehicleChange={(position, vehicle) =>
              dispatch({ type: "moveInWorld", position, vehicle })
            }
            character={character}
            avatarConfig={avatarConfig}
            activeCase={activeCase}
            clueIds={activeProgress.clueIds}
            talkedNpcIds={activeProgress.talkedNpcIds}
            discoveredInteractableIds={discoveredInteractableIds}
            playerPosition={playerPosition}
            magnifierEnabled={state.magnifierEnabled}
            observedOnkiMomentIds={activeProgress.observedOnkiMomentIds}
            onPlayerPositionChange={(_sceneId, position) =>
              dispatch({ type: "moveInWorld", position })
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
          {propManifest.error ? (
            <p role="status" className="placeholder-copy">
              Detaljmodeller kunde inte läsas in. Utredningen fungerar ändå.
            </p>
          ) : null}
          {notebookOpen ? (
            <div className="detective-notebook-overlay">
              <DetectiveNotebook
                notebook={notebook}
                issues={state.deductionIssues}
                getHint={(questionId, level) => detectiveHint(state, questionId, level)}
                onClose={() => setNotebookOpen(false)}
                onSubmit={(submission) => {
                  const accepted = evaluateDeduction(state, submission);
                  runAction(
                    { type: "submitDeduction", submission },
                    accepted ? "success" : "error",
                  );
                  if (accepted) setNotebookOpen(false);
                }}
              />
            </div>
          ) : null}
          {storyReveal ? (
            <RevealOverlay
              title={storyReveal.title}
              text={storyReveal.text}
              buttonLabel="Fortsätt utforska"
              onContinue={() => runAction({ type: "dismissStoryReveal" }, "travel")}
            />
          ) : null}
          {state.screen === "toilet" ? (
            <RevealOverlay
              title="Toalettpaus"
              text="Fel gömställe. Ta ett djupt andetag och fortsätt undersöka gården."
              buttonLabel="Fortsätt"
              onContinue={() => runAction({ type: "finishToiletSequence" }, "travel")}
            />
          ) : null}
          {revealOverlayVisible ? (
            <RevealOverlay
              title={revealCutscene?.overlayTitle ?? "Onki hittad"}
              text={revealCutscene?.overlayText ?? ""}
              buttonLabel={isLastReveal ? "Till slutet" : "Fortsätt utforska"}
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
