import {
  startTransition,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { CharacterArt, OnkiArt } from "./ui/GameArt";
import { buildInfiniteOverworldScene } from "./data/infiniteOverworld";
import { farmCases, playerCharacters } from "./data/gameContent";
import { useGame } from "./game/GameProvider";
import {
  buildClueDiscoveryLines,
  buildConversation,
  buildFollowUpConversation,
  buildTrackDiscoveryLines,
  getAvatarConfigByCharacterId,
  getCaseProgress,
  getCharacterById,
  getDiscoveredInteractables,
  getFarmCaseById,
  getObservedOnkiNotes,
  getObjectiveText,
  getWorldLevelById,
} from "./game/selectors";
import { useGameAudio } from "./game/useGameAudio";
import { npcDialogueEnhancements } from "./data/dialogueEnhancements";
import { WorldViewport } from "./three/WorldViewport";
import {
  isOverlayDebugSourceHidden,
  parseOverlayDebugParams,
} from "./three/overlayDebug";
import type {
  DialogueFollowUpOption,
  DialogueLine,
  FarmCase,
  NPCDialogue,
  NpcActorConfig,
  OnkiObservation,
  OnkiSoundCue,
  PlayerCharacter,
  PlayerCharacterId,
  SoundtrackMood,
  VehicleEngineState,
  WorldInteractable,
} from "./game/types";

type SoundEffect =
  | "click"
  | "success"
  | "error"
  | "talk"
  | "travel"
  | "engine"
  | "horn"
  | "shadowRustle"
  | "pigRustle"
  | "pigReveal";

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

function LandingScreen({
  onStart,
}: {
  onStart: (characterId: PlayerCharacterId) => void;
}) {
  const [selectedCharacterId, setSelectedCharacterId] =
    useState<PlayerCharacterId | null>(null);
  const selectedCharacter =
    playerCharacters.find((character) => character.id === selectedCharacterId) ?? null;

  return (
    <section className="hero-card">
      <div className="hero-copy">
        <p className="eyebrow">3D-webbversionen ar har</p>
        <h1>Find the Onki</h1>
        <p className="hero-lead">
          Nu ar spelet ombyggt till ett litet 3D-aventyr i webben. Valj figur,
          ga genom mini-overworlden och utforska Solglantan, Kvallsviken och Granbacka
          med piltangenter eller WASD,
          low poly-miljoer och ett ordentligt oink nar Onki hittas.
        </p>
        <div className="character-grid">
          {playerCharacters.map((character) => {
            const isActive = character.id === selectedCharacterId;
            return (
              <button
                key={character.id}
                type="button"
                className={`character-card ${isActive ? "is-active" : ""}`}
                onClick={() => setSelectedCharacterId(character.id)}
                aria-pressed={isActive}
              >
                <CharacterArt character={character} />
                <span className="character-role">{character.label}</span>
                <strong>{character.name}</strong>
                <span>{character.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="hero-panel">
        <div className="pixel-panel intro-panel">
          <div className="hero-scene hero-scene-simple">
            {selectedCharacter ? (
              <div className="hero-scene-character hero-scene-character-static">
                <CharacterArt character={selectedCharacter} variant="hero" />
              </div>
            ) : (
              <div className="hero-scene-onki">
                <OnkiArt celebrate />
              </div>
            )}
          </div>
          <h2>3D-upplagg</h2>
          {selectedCharacter ? (
            <>
              <h3>{selectedCharacter.name}</h3>
              <p>{selectedCharacter.intro}</p>
            </>
          ) : (
            <p>Valj Johan, Jennie, Hamna, Henny, Stella eller Ture for att starta 3D-slicen.</p>
          )}
          <ul className="compact-list">
            <li>Mini-overworld med alla gardar oppna direkt.</li>
            <li>Dolda ledtradar, pratbara figurer och riktiga 3D-gomstallen i varje gard.</li>
            <li>Tulpanfarmen ar nu en egen plats att resa till for en ren blomexplosion.</li>
            <li>Ga med piltangenter eller WASD, hoppa med Space och tryck Enter for att interagera.</li>
            <li>Tryck F eller anvand forstoringsglaset for att analysera leriga spar.</li>
            <li>Egen dass-sekvens och reveal per gard.</li>
            <li>Reveal-cutscenes med gris-oink nar Onki hittas.</li>
          </ul>
          <button
            type="button"
            className="primary-button"
            disabled={!selectedCharacterId}
            onClick={() => selectedCharacterId && onStart(selectedCharacterId)}
          >
            Borja 3D-resan
          </button>
        </div>
      </aside>
    </section>
  );
}

function TopBar({
  character,
  currentLocation,
  audioEnabled,
  wrongGuesses,
  toiletTrips,
  onToggleAudio,
  onRestart,
}: {
  character: PlayerCharacter | null;
  currentLocation: string;
  audioEnabled: boolean;
  wrongGuesses: number;
  toiletTrips: number;
  onToggleAudio: () => void;
  onRestart: () => void;
}) {
  return (
    <header className="top-bar">
      <div>
        <p className="eyebrow">Find the Onki 3D</p>
        <h2>
          {character ? `${character.name} i ${currentLocation}` : "Valj figur och starta"}
        </h2>
      </div>
      <div className="top-bar-actions">
        <span className="stat-pill">Fel val: {wrongGuesses}</span>
        <span className="stat-pill">Toapanik: {toiletTrips}</span>
        <button type="button" className="secondary-button" onClick={onToggleAudio}>
          {audioEnabled ? "Ljud: pa" : "Ljud: av"}
        </button>
        {character ? (
          <button type="button" className="ghost-button" onClick={onRestart}>
            Borja om
          </button>
        ) : null}
      </div>
    </header>
  );
}

function TranscriptCard({
  character,
  activeCase,
  npcActors,
  lastDialogueNpcId,
  lines,
  onFollowUpChoice,
}: {
  character: PlayerCharacter;
  activeCase: FarmCase | null;
  npcActors: NpcActorConfig[];
  lastDialogueNpcId: string | null;
  lines: DialogueLine[] | null;
  onFollowUpChoice: (npc: NPCDialogue, topic: DialogueFollowUpOption) => void;
}) {
  const dialogueNpc =
    activeCase?.npcs.find((npc) => npc.id === lastDialogueNpcId) ?? null;
  const dialogueNpcActor =
    dialogueNpc
      ? npcActors.find((actor) => actor.npcId === dialogueNpc.id) ?? null
      : null;
  const dialogueMeta = dialogueNpc ? npcDialogueEnhancements[dialogueNpc.id] ?? null : null;

  function getSpeakerFallbackLabel(line: DialogueLine) {
    const base =
      line.tone === "npc" && dialogueNpc
        ? dialogueNpc.name
        : line.tone === "player"
          ? character.name
          : line.speaker;

    return base
      .split(" ")
      .map((part) => part[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }

  function getSpeakerSubtitle(line: DialogueLine) {
    if (line.tone === "npc" && dialogueNpc) {
      return dialogueNpc.role;
    }

    if (line.tone === "player") {
      return character.title;
    }

    return "System";
  }

  return (
    <section className="pixel-panel transcript-panel">
      <h3>{dialogueNpc ? `Samtal med ${dialogueNpc.name}` : "Senaste scen"}</h3>
      {dialogueNpc ? (
        <p className="dialogue-session-copy">
          {activeCase
            ? `${dialogueNpc.role} i ${activeCase.name}. Fortsatt samtalet for mer detaljer, alibin och tidslinjer.`
            : `${dialogueNpc.role}. Fortsatt samtalet for mer detaljer och tydligare riktning.`}
        </p>
      ) : null}
      {lines ? (
        <div className="dialogue-log">
          {lines.map((line, index) => (
            <article key={`${line.speaker}-${index}`} className={`line-card ${line.tone}`}>
              <div className="dialogue-line-head">
                <div
                  className={`dialogue-portrait-shell ${
                    line.tone === "player"
                      ? "is-player"
                      : line.tone === "npc"
                        ? "is-npc"
                        : "is-system"
                  }`}
                  style={
                    line.tone === "npc" && dialogueNpcActor
                      ? {
                          ["--portrait-primary" as string]: dialogueNpcActor.primaryColor,
                          ["--portrait-secondary" as string]: dialogueNpcActor.secondaryColor,
                        }
                      : line.tone === "player"
                        ? {
                            ["--portrait-primary" as string]: character.accent,
                            ["--portrait-secondary" as string]: "#fff2da",
                          }
                        : undefined
                  }
                >
                  {line.tone === "npc" && dialogueMeta?.portraitImage ? (
                    <img
                      className="dialogue-portrait-image"
                      src={dialogueMeta.portraitImage}
                      alt={`${dialogueNpc?.name ?? line.speaker} portratt`}
                    />
                  ) : (
                    <span className="dialogue-portrait-fallback">
                      {getSpeakerFallbackLabel(line)}
                    </span>
                  )}
                </div>
                <div className="dialogue-line-meta">
                  <strong>{line.speaker}</strong>
                  <span>{getSpeakerSubtitle(line)}</span>
                </div>
              </div>
              <p>{line.text}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="placeholder-copy">
          Utforska varlden sa fylls den har panelen med prat, spaningar och konstiga bevis.
        </p>
      )}
      {dialogueNpc && dialogueMeta?.followUpTopics?.length ? (
        <div className="dialogue-choice-panel">
          <strong>Fortsatt samtalet</strong>
          <div className="dialogue-choice-list">
            {dialogueMeta.followUpTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className="dialogue-choice-button"
                onClick={() => onFollowUpChoice(dialogueNpc, topic)}
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function MagnifierButton({
  active,
  onToggle,
}: {
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={`world-tool-button ${active ? "is-active" : ""}`}
      onClick={onToggle}
      aria-pressed={active}
    >
      <span className="world-tool-icon" aria-hidden="true">
        O
      </span>
      <span>{active ? "Forstoringsglas: pa" : "Forstoringsglas: av"}</span>
    </button>
  );
}

function WorldLayout({
  character,
  sceneTitle,
  objective,
  clueTitles,
  talkedNpcIds,
  onkiObservationTitles,
  children,
  transcriptLines,
  onBackToOverworld,
  showBackToOverworld,
  showMagnifier,
  magnifierEnabled,
  onToggleMagnifier,
  activeCase,
  npcActors,
  lastDialogueNpcId,
  onFollowUpChoice,
}: {
  character: PlayerCharacter;
  sceneTitle: string;
  objective: string;
  clueTitles: string[];
  talkedNpcIds: string[];
  onkiObservationTitles: string[];
  children: ReactNode;
  transcriptLines: DialogueLine[] | null;
  onBackToOverworld: () => void;
  showBackToOverworld: boolean;
  showMagnifier: boolean;
  magnifierEnabled: boolean;
  onToggleMagnifier: () => void;
  activeCase: FarmCase | null;
  npcActors: NpcActorConfig[];
  lastDialogueNpcId: string | null;
  onFollowUpChoice: (npc: NPCDialogue, topic: DialogueFollowUpOption) => void;
}) {
  return (
    <section className="world-layout">
      <aside className="pixel-panel world-sidebar">
        <div className="world-sidebar-figure">
          <CharacterArt character={character} />
        </div>
        <h3>{sceneTitle}</h3>
        <p>{objective}</p>
        {showMagnifier ? (
          <div className="world-sidebar-block">
            <strong>Verktyg</strong>
            <MagnifierButton active={magnifierEnabled} onToggle={onToggleMagnifier} />
            <p className="placeholder-copy">
              Sla pa forstoringsglaset, folj de blinkande kryssen till sparen och tryck Enter nar du star nara.
            </p>
          </div>
        ) : null}
        <div className="world-sidebar-block">
          <strong>Ledtradar</strong>
          {clueTitles.length > 0 ? (
            <ul className="compact-list">
              {clueTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Inga ledtradar hittade an.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Pratade med</strong>
          {talkedNpcIds.length > 0 ? (
            <ul className="compact-list">
              {talkedNpcIds.map((npcId) => (
                <li key={npcId}>{npcId}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Ingen an sa lange.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Onki-spaningar</strong>
          {onkiObservationTitles.length > 0 ? (
            <ul className="compact-list">
              {onkiObservationTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Bara ett oskyldigt noff i periferin an sa lange.</p>
          )}
        </div>
        {showBackToOverworld ? (
          <button type="button" className="ghost-button" onClick={onBackToOverworld}>
            Till overworlden
          </button>
        ) : null}
      </aside>

      <div className="world-stage-column">
        <div className="world-stage-frame">{children}</div>
        <TranscriptCard
          character={character}
          activeCase={activeCase}
          npcActors={npcActors}
          lastDialogueNpcId={lastDialogueNpcId}
          lines={transcriptLines}
          onFollowUpChoice={onFollowUpChoice}
        />
      </div>
    </section>
  );
}

function RevealOverlay({
  title,
  text,
  buttonLabel,
  onContinue,
}: {
  title: string;
  text: string;
  buttonLabel: string;
  onContinue: () => void;
}) {
  return (
    <div className="cutscene-overlay pixel-panel">
      <p className="eyebrow">Cutscene klar</p>
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="primary-button" onClick={onContinue}>
        {buttonLabel}
      </button>
    </div>
  );
}

function FinaleScreen({
  character,
  wrongGuesses,
  toiletTrips,
  solvedCount,
  onRestart,
}: {
  character: PlayerCharacter;
  wrongGuesses: number;
  toiletTrips: number;
  solvedCount: number;
  onRestart: () => void;
}) {
  return (
    <section className="finale-layout">
      <div className="pixel-panel finale-panel">
        <div className="finale-visual">
          <OnkiArt celebrate />
        </div>
        <p className="eyebrow">Hela 3D-resan klar</p>
        <h1>Onki ar hemma igen</h1>
        <p>
          {character.name} tog sig genom mini-overworlden, alla tre gardarna,
          dasskriserna och hela reveal-kedjan. Onki ar hemma och gardarna ar genomspelade i 3D.
        </p>
        <p>{character.finaleLine}</p>
        <div className="finale-stats">
          <span>Fel gissningar: {wrongGuesses}</span>
          <span>Toalettkriser: {toiletTrips}</span>
          <span>3D-gardar klara: {solvedCount}</span>
        </div>
        <button type="button" className="primary-button" onClick={onRestart}>
          Spela igen
        </button>
      </div>
    </section>
  );
}

export default function App() {
  const { state, dispatch } = useGame();
  const character = getCharacterById(state.selectedCharacterId);
  const avatarConfig = getAvatarConfigByCharacterId(state.selectedCharacterId);
  const scene = getWorldLevelById(state.activeSceneId);
  const basePlayerPosition =
    (scene && state.activeSceneId
      ? state.playerPositionsByScene[state.activeSceneId]
      : null) ?? scene?.spawnPosition;
  const renderScene =
    scene?.kind === "overworld"
      ? buildInfiniteOverworldScene(
          scene,
          basePlayerPosition ?? scene.spawnPosition,
          state.unlockedCaseIds,
        )
      : scene;
  const activeCase = getFarmCaseById(state.currentCaseId ?? renderScene?.farmCaseId ?? null);
  const activeProgress = activeCase
    ? getCaseProgress(state, activeCase.id)
    : { clues: [], clueIds: [], talkedNpcIds: [], observedOnkiMomentIds: [], isSolved: false };
  const observedOnkiNotes = getObservedOnkiNotes(state, activeCase?.id ?? null);
  const transcriptLines = state.lastDialogue?.lines ?? null;
  const discoveredInteractableIds = getDiscoveredInteractables(state, state.activeSceneId);
  const sceneHasTracks = !!renderScene?.interactables.some(
    (interactable) => interactable.interactionType === "track",
  );
  const playerPosition =
    (renderScene && state.activeSceneId
      ? state.playerPositionsByScene[state.activeSceneId]
      : null) ?? renderScene?.spawnPosition;
  const [revealReady, setRevealReady] = useState(false);
  const [dialogueMomentVersion, setDialogueMomentVersion] = useState(0);
  const soundtrack = renderScene?.soundtrack ?? getSoundtrack(state.screen);
  const { playEffect, signalInteraction, setVehicleEngineState } = useGameAudio(
    state.audioEnabled,
    soundtrack,
  );
  const isLastReveal = state.screen === "reveal" && state.solvedCaseIds.length === farmCases.length;
  const overlayDebugConfig = useMemo(
    () =>
      parseOverlayDebugParams(
        typeof window === "undefined" ? "" : window.location.search,
        import.meta.env.DEV,
      ),
    [],
  );
  const hideCutsceneOverlay = isOverlayDebugSourceHidden(overlayDebugConfig, "cutscene");
  const revealCutscene =
    state.screen === "reveal" ? renderScene?.cutscene ?? null : null;
  const revealOverlayVisible =
    !!revealCutscene && revealReady && !hideCutsceneOverlay;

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
    if (!character || !renderScene) {
      return;
    }

    switch (interactable.interactionType) {
      case "travel": {
        if (interactable.caseId && !state.unlockedCaseIds.includes(interactable.caseId)) {
          runAction(
            {
              type: "showSystemDialogue",
              sceneId: renderScene.sceneId,
              dialogueId: interactable.id,
              lines: [
                {
                  speaker: interactable.label,
                  text: `${interactable.label} ar fortfarande last. Hitta Onki i den forra garden forst sa oppnas vagen hit.`,
                  tone: "system",
                },
              ],
            },
            "click",
          );
          break;
        }

        if (interactable.destinationSceneId === "overworld") {
          runAction({ type: "returnToOverworld" }, "travel");
          break;
        }

        runAction(
          {
            type: "enterScene",
            screen: "farm",
            sceneId: interactable.destinationSceneId ?? "solglantan-farm",
            caseId: interactable.caseId ?? null,
          },
          "travel",
        );
        break;
      }

      case "teaser": {
        const teaserLines =
          interactable.id === "tulip-sommarskuggan-fun"
            ? [
                {
                  speaker: "Sommarskuggan",
                  text: "Sommarskuggan tornar upp sig bland tulpanerna, sa stor att den nastan nar manen. Den kan inte prata tillbaka.",
                  tone: "system" as const,
                },
                {
                  speaker: "Ljud",
                  text: "I stallet kommer ett langt skuggsus och ett torrt prassel, som om vita morrhar drog genom nattluft.",
                  tone: "system" as const,
                },
                {
                  speaker: character.name,
                  text: "Okej. Inga ord. Men den svarade faktiskt.",
                  tone: "player" as const,
                },
              ]
            : [
                {
                  speaker: interactable.label,
                  text:
                    renderScene.kind === "overworld"
                      ? `${interactable.description} Den ligger ute i den oandliga overworlden och fungerar som en avstickare att cruisa forbi just nu.`
                      : interactable.description,
                  tone: "system" as const,
                },
                {
                  speaker: character.name,
                  text:
                    renderScene.kind === "overworld"
                      ? "Bra. Da vet jag att landsvagen faktiskt fortsatter hur langt som helst."
                      : "Det dar var faktiskt ganska mysigt.",
                  tone: "player" as const,
                },
              ];

        runAction(
          {
            type: "showSystemDialogue",
            sceneId: renderScene.sceneId,
            dialogueId: interactable.id,
            lines: teaserLines,
          },
          interactable.id === "tulip-sommarskuggan-fun" ? "shadowRustle" : "click",
        );
        break;
      }

      case "clue": {
        const clue = activeCase?.clues.find((item) => item.id === interactable.clueId);
        if (!clue || !activeCase) {
          return;
        }

        runAction(
          {
            type: "inspectClue",
            caseId: activeCase.id,
            sceneId: renderScene.sceneId,
            clueId: clue.id,
            interactableId: interactable.id,
            lines: buildClueDiscoveryLines(clue.title, clue.text),
          },
          "click",
        );
        break;
      }

      case "track": {
        const clue = activeCase?.clues.find((item) => item.id === interactable.clueId);
        if (!clue || !activeCase) {
          return;
        }

        if (interactable.requiresMagnifier && !state.magnifierEnabled) {
          runAction(
            {
              type: "showSystemDialogue",
              sceneId: renderScene.sceneId,
              dialogueId: interactable.id,
              lines: [
                {
                  speaker: "Spaning",
                  text: `Du ser ${interactable.label.toLowerCase()}, men detaljerna ar for smutsiga utan forstoringsglaset.`,
                  tone: "system",
                },
                {
                  speaker: character.name,
                  text: "Dags att ga narmare med glaset pa.",
                  tone: "player",
                },
              ],
            },
            "click",
          );
          break;
        }

        runAction(
          {
            type: "inspectClue",
            caseId: activeCase.id,
            sceneId: renderScene.sceneId,
            clueId: clue.id,
            interactableId: interactable.id,
            lines: buildTrackDiscoveryLines(clue.title, clue.text),
          },
          "click",
        );
        break;
      }

      case "npc": {
        const npc = activeCase?.npcs.find((item) => item.id === interactable.npcId);
        if (!npc || !activeCase) {
          return;
        }

        const hasTalkedBefore = activeProgress.talkedNpcIds.includes(npc.id);

        runAction(
          {
            type: "talkToNpc",
            caseId: activeCase.id,
            sceneId: renderScene.sceneId,
            npcId: npc.id,
            interactableId: interactable.id,
            revealClueIds: hasTalkedBefore ? [] : npc.revealClueIds,
            lines: buildConversation(character, npc, hasTalkedBefore),
          },
          "talk",
        );
        break;
      }

      case "hideout":
        if (!activeCase || !interactable.hideoutId) {
          return;
        }

        runAction(
          {
            type: "inspectHideout",
            caseId: activeCase.id,
            sceneId: renderScene.sceneId,
            hideoutId: interactable.hideoutId,
          },
          interactable.hideoutId === activeCase.correctHideoutId ? "success" : "error",
        );
        break;

      case "vehicle":
        runAction(
          {
            type: "showSystemDialogue",
            sceneId: renderScene.sceneId,
            dialogueId: interactable.id,
            lines: [
              {
                speaker: interactable.label,
                text: interactable.description,
                tone: "system",
              },
              {
                speaker: character.name,
                text: "Perfekt. In i Volvon, lossa lite grus och se om garden tjanar pa svensk rallydisciplin.",
                tone: "player",
              },
              {
                speaker: "Spaning",
                text: "WASD eller pilar styr. Shift drar handbromsen, H tutar och Enter hoppar ur igen.",
                tone: "system",
              },
            ],
          },
          "engine",
        );
        break;

      case "finishToilet":
        runAction({ type: "finishToiletSequence" }, "travel");
        break;

      default:
        break;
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
        : scene?.title ?? "3D-varlden";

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
