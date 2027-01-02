import { AirplaneControls } from "../ui/AirplaneControls";
import { useAirplaneController } from "./useAirplaneController";
import { airplaneTerrain } from "../application/airplaneWorld";
import { airplaneId, airplaneParking } from "../domain/airplane/flight";
import { canDoFarmChores } from "../domain/farmRoles";
import { HomePhoneMenu } from "../ui/menus/HomePhoneMenu";
import { PetCompanionMenu } from "../ui/menus/PetCompanionMenu";
import { farmhouseForTarget, farmhouseReady, farmhouseZone } from "../domain/world/farmhouse";
import { homeSideQuestContext } from "../application/homeSideQuestLocation";
import { isProposalRole } from "../domain/activities/proposal";
import { homeFarmLocationName, homeFarmName } from "../application/homeFarm";
import { nextMorning, seasonAt } from "../domain/season";
import { nearHomeBed } from "../domain/world/sleep";
import { useWorldClock } from "./useWorldClock";
import { rocketSound } from "../domain/rocket/flightSound";
import { MiningDriveHud } from "../ui/mining/MiningDriveHud";
import { useMiningWorld } from "./useMiningWorld";
import type { MiningRuntimeMode } from "../domain/world/miningRuntimePort";
import type { GameTerrainPort } from "../domain/world/gameTerrainPort";
import { VehicleModeHud, ResourcePouch, type ResourceView } from "../ui/modes";
import { useWorldMap } from "./useWorldMap";
import { worldMapKey } from "../domain/world/mapDiscovery";
import { ExplorationMapHud, WorldMapPanel } from "../ui/map";
import {
  GameShell,
  GameModal,
  TitleMenu,
  NewAdventureMenu,
  PauseMenu,
  SettingsMenu,
  WardrobeMenu,
  ControlsMenu,
  SaveStatusMenu,
  ConfirmationMenu,
  ExplorationHud,
  WorldLoadingScreen,
  type OverlayOwner,
  type OverlayIntent,
  type HudAction,
} from "../ui/shell";
import { GameButton } from "../ui/art";
import { ActivityPanel } from "../ui/activities/ActivityPanel";
import { FarmDiary } from "../ui/farmDiary/FarmDiary";
import { buildFarmDiaryView } from "../application/farmDiary";
import { InvestigationOverlay, ConversationOverlay, ConversationPreview } from "../ui/detective";
import { publicAsset } from "../ui/publicAsset";
import { loadDisplayPreferences, saveDisplayPreferences } from "../platform/gameDisplayPreferences";
import type { WorldControlBridge } from "../rendering/WorldViewport";
import { TouchMovement } from "../ui/hud/TouchMovement";
import { useGameTerrain } from "./useGameTerrain";
import { readyFarmVehicleSurface, readyStandingSurface } from "../domain/world/facilitySurface";
import { canReachPlannedInteraction } from "../application/plannedOpenWorldView";
import { useWorldActivities } from "./worldActivities";
import { useFarmVehicleController } from "./useFarmVehicleController";
import { FarmVehicleHud } from "./FarmVehicleHud";
import {
  availableFarmVehicleAssets,
  availableFarmVehicleSite,
  composeFarmVehicleWorldData,
} from "../application/farmVehicleWorld";
import { loadFarmVehicleSession, saveFarmVehicleSession } from "../platform/farmVehiclePersistence";
import { boundsContains } from "../domain/world/spatial";
import {
  boardRocket,
  advanceRocket,
  rocketExit,
  FLIGHT_RADIUS,
  rocketSceneryCell,
  type RocketFlight,
  type RocketAction,
} from "../domain/rocket/flight";
import { resolvePlayerOutfit } from "../domain/wardrobe";
import type { Vector3Like } from "../domain/model";
import { RocketControls, RocketInstruments, useRocketInput } from "../ui/RocketControls";
import "../ui/rocket.css";
import {
  plannedAnimalPlanForChunk,
  animalPlanForChunk,
  animalPopulationPlanFocus,
} from "../application/animalWorldView";
import type {
  OnkiObservation,
  OnkiSoundCue,
  SoundEffect,
  SoundtrackMood,
  VehicleEngineState,
  WorldInteractable,
} from "../domain/model";
import { useGame } from "./GameProvider";
import { getObjectiveText } from "../application/selectors";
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
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { usePropManifest } from "../platform/usePropManifest";
import { dialogueCue, animalCue } from "../platform/audio/vocalEffects";
import { useGameAudio } from "../platform/audio/useGameAudio";
import { isOverlayDebugSourceHidden, parseOverlayDebugParams } from "../rendering/overlayDebug";
import { FinaleScreen } from "../ui/screens/FinaleScreen";
import { WorldViewport } from "../rendering/WorldViewport";

const noProtectedCells = new Set<string>();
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
  const {
    state,
    dispatch,
    runtime,
    terrainRead,
    setTerrainRead,
    saveError,
    saved,
    mapCheckpoint,
    updateMapCheckpoint,
    startWorld,
    continueWorld,
    returnToTitle,
    retrySave,
  } = useGame();
  const [trafficOccupied, setTrafficOccupied] = useState(false);
  const [recoveryVersion, setRecoveryVersion] = useState(0);
  const roadVehicleOccupied = !!state.worldVehicle?.occupied || trafficOccupied;
  const time = useWorldClock(state.gameIdentity);
  const { season, dayPhase, gameDay } = time;
  const [menu, setMenu] = useState<
    | "none"
    | "pause"
    | "settings"
    | "wardrobe"
    | "farmDiary"
    | "companion"
    | "homePhone"
    | "controls"
    | "saveStatus"
    | "replace"
    | "return"
  >("none");
  const [farmDiaryFromHud, setFarmDiaryFromHud] = useState(false);
  const [newAdventure, setNewAdventure] = useState(false);
  const [display, setDisplay] = useState(loadDisplayPreferences);
  const [preferenceError, setPreferenceError] = useState(false);
  const [conversationOpen, setConversationOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [contextLabel, setContextLabel] = useState<string | null>(null);
  const [hasContextAlternatives, setContextAlternatives] = useState(false);
  const updateContext = useCallback((label: string | null, alternatives = false) => {
    setContextLabel(label);
    setContextAlternatives(alternatives);
  }, []);
  const [webGlAvailable, setWebGlAvailable] = useState(true);
  const [cameraPerspective, setCameraPerspective] = useState<"first" | "third">("third");
  const worldControls = useRef<WorldControlBridge | null>(null);
  const installControls = useCallback((controls: WorldControlBridge | null) => {
    worldControls.current = controls;
  }, []);
  const rootPaused = menu !== "none";
  const [rocketFlight, setRocketFlight] = useState<RocketFlight | null>(null);
  const rocketActive = !!rocketFlight;
  const airplane = useAirplaneController(rootPaused);
  const airplaneFlight = airplane.flight;
  const anyFlightActive = rocketActive || airplane.active;
  const rocketInputLease = useRef(false);
  const currentFlight = rocketFlight ?? airplaneFlight;
  const flightCell = currentFlight ? rocketSceneryCell(currentFlight.position) : null;
  const flightCellX = flightCell?.x;
  const flightCellZ = flightCell?.z;
  // Planning is local to the aircraft's ground cell; never persist its pose as
  // a walking discovery or use the airborne altitude for ground interaction.
  const flightFocus = useMemo(() => {
    if (!runtime || flightCellX === undefined || flightCellZ === undefined) return null;
    return {
      x: flightCellX,
      y: runtime.world.authority.surfaceHeight(flightCellX, flightCellZ),
      z: flightCellZ,
    };
  }, [runtime, flightCellX, flightCellZ]);

  const [miningFocus, setMiningFocus] = useState<Vector3Like | null>(null);
  const [miningModeHint, setMiningModeHint] = useState<MiningRuntimeMode>("none");
  const terrain = useGameTerrain(runtime, setTerrainRead);
  const terrainRevision = terrain.status.drawable + terrain.status.revision;
  const view = useMemo(() => {
    void terrainRevision;
    return selectGameView(
      state,
      runtime?.world,
      terrainRead ?? undefined,
      flightFocus ?? miningFocus ?? undefined,
    );
  }, [state, runtime, terrainRead, terrainRevision, miningFocus, flightFocus]);
  const propManifest = usePropManifest(state.screen !== "landing");
  const assets = useMemo(
    () => [...availableEnvironmentAssets, ...availableFarmVehicleAssets, ...propManifest.assets],
    [propManifest.assets],
  );
  const {
    generated,
    activeStageId,
    notebook,
    interviews,
    storyReveal,
    character,
    avatarConfig,
    renderScene,
    worldView,
    activeCase,
    activeProgress,
    transcriptLines,
    discoveredInteractableIds,
    sceneHasTracks,
    playerPosition,
    isLastReveal,
  } = view;
  const worldMap = useWorldMap({
    // The map stays on its last accepted ground pose during flight.
    world: anyFlightActive ? null : generated,
    worldKey: runtime ? worldMapKey(runtime.link.worldId, runtime.link.identity) : null,
    state,
    checkpoint: mapCheckpoint,
    updateCheckpoint: updateMapCheckpoint,
  });
  const farmSite = generated?.farmVehicle.site ?? availableFarmVehicleSite;
  const focus = animalPopulationPlanFocus(flightFocus ?? miningFocus ?? state.worldPosition);
  const animalPlan = useMemo(
    () =>
      propManifest.assets.length
        ? runtime
          ? plannedAnimalPlanForChunk(
              runtime.world,
              { x: focus.x, y: 0, z: focus.z },
              assets,
              activeStageId,
              state.unlockedCaseIds,
            )
          : animalPlanForChunk(
              { x: focus.x, y: 0, z: focus.z },
              assets,
              activeStageId,
              state.unlockedCaseIds,
            )
        : null,
    [
      focus.x,
      focus.z,
      assets,
      activeStageId,
      state.unlockedCaseIds,
      propManifest.assets.length,
      runtime,
    ],
  );
  const rocketInput = useRocketInput(rootPaused ? null : (rocketFlight?.phase ?? null));
  const rocketRead = useRef(rocketInput.read);
  useEffect(() => {
    if (!rocketActive || rootPaused) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - last) / 1000;
      last = now;
      const input = rocketRead.current();
      setRocketFlight((previous) =>
        previous ? advanceRocket(previous, { type: "tick", elapsed, input }) : null,
      );
    }, 32);
    return () => window.clearInterval(timer);
  }, [rocketActive, rootPaused]);
  const sendRocket = (action: RocketAction) => {
    signalInteraction();
    setRocketFlight((previous) => (previous ? advanceRocket(previous, action) : null));
  };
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
  const hadRocketSound = useRef(false);
  useEffect(() => {
    if (rocketFlight || hadRocketSound.current) {
      setVehicleEngineState(rocketSound(rocketFlight, rootPaused));
      hadRocketSound.current = !!rocketFlight;
    }
  }, [rocketFlight, rootPaused, setVehicleEngineState]);
  const previousEvidence = useRef(state.detective.evidenceIds);
  useEffect(() => {
    const cue = evidenceDiscoveryCue(previousEvidence.current, state.detective.evidenceIds);
    previousEvidence.current = state.detective.evidenceIds;
    if (cue) playPassiveEffect(cue);
  }, [state.detective.evidenceIds, playPassiveEffect]);
  const [farmInitial] = useState(() =>
    state.gameIdentity ? loadFarmVehicleSession(farmSite, state.gameIdentity) : null,
  );
  const [farmRecoveryPending, setFarmRecoveryPending] = useState(!!farmInitial?.wasOccupied);
  const [farmStorageError, setFarmStorageError] = useState(false);
  const farmRole = canDoFarmChores(state.selectedCharacterId);
  const farmController = useFarmVehicleController({
    characterId: state.selectedCharacterId,
    initial: farmInitial?.session,
    paused: rootPaused,
    layout: generated?.farmVehicle,
    onBoard: (position) => dispatch({ type: "moveInWorld", position }),
    onExit: (position) => {
      dispatch({ type: "moveInWorld", position });
      setVehicleEngineState({
        active: false,
        speedNormalized: 0,
        throttleAmount: 0,
        slipAmount: 0,
        handbrake: false,
        reversing: false,
        brakeAmount: 0,
      });
      playEffect("travel");
    },
    onSnapshot: (snapshot) => {
      if (state.gameIdentity)
        setFarmStorageError(!saveFarmVehicleSession(farmSite, state.gameIdentity, snapshot));
    },
  });
  const farmOccupied = farmController.session.occupied;
  const ordinaryWorld = state.screen === "farm" || state.screen === "overworld";
  // Initial reload may restore a parked tractor at its validated side standoff.
  // Do not mount the world at the obsolete driver pose before recovery commits.
  useLayoutEffect(() => {
    if (!farmRecoveryPending) return;
    if (state.gameIdentity && farmInitial) {
      const recovery = farmInitial.playerRecoveryPosition;
      if (
        recovery &&
        ordinaryWorld &&
        !roadVehicleOccupied &&
        boundsContains(farmSite.field, state.worldPosition)
      ) {
        dispatch({ type: "moveInWorld", position: recovery });
      }
      setFarmStorageError(
        !saveFarmVehicleSession(farmSite, state.gameIdentity, farmInitial.session),
      );
    }
    setFarmRecoveryPending(false);
  }, [
    farmRecoveryPending,
    farmInitial,
    farmSite,
    ordinaryWorld,
    state.gameIdentity,
    roadVehicleOccupied,
    state.worldPosition,
    dispatch,
  ]);
  const farmWorldView = useMemo(
    () => (worldView ? composeFarmVehicleWorldData(worldView, farmController.worldData) : null),
    [worldView, farmController.worldData],
  );
  const farmScene = useMemo(
    () =>
      renderScene && farmWorldView
        ? {
            ...renderScene,
            navigationNodes: farmWorldView.worldScene.navigationNodes,
            interactables: farmWorldView.worldScene.interactables,
          }
        : renderScene,
    [renderScene, farmWorldView],
  );
  const workshopBuild = useRef<() => boolean>(() => false);
  const onWorkshop = useCallback(() => workshopBuild.current(), []);
  const sideQuestContext =
    isProposalRole(state.selectedCharacterId) &&
    !roadVehicleOccupied &&
    !farmOccupied &&
    !anyFlightActive
      ? homeSideQuestContext(generated, state.worldPosition, terrainRead)
      : null;
  const activities = useWorldActivities({
    characterId: state.selectedCharacterId,
    sideQuestContext,
    onWorkshop,
    gameIdentity: state.gameIdentity,
    worldView: farmWorldView,
    scene: farmScene,
    vehicle: state.worldVehicle,
    playable: ordinaryWorld && !farmRecoveryPending,
    layout: generated?.activities,
    animateOrchard: character?.avatarStyle === "human",
    season,
    ...{ day: gameDay, dayPhase },
    blocked:
      rootPaused ||
      mapOpen ||
      inventoryOpen ||
      notebookOpen ||
      conversationOpen ||
      !!storyReveal ||
      anyFlightActive ||
      farmOccupied ||
      roadVehicleOccupied ||
      miningModeHint !== "none",
  });
  const farmhouseCandidate = farmhouseForTarget(
    activities.runtime?.world.targets.find((target) => target.id === "squeaky-drawer"),
    homeFarmName,
  );
  const farmhouse =
    farmhouseReady(farmhouseCandidate, terrainRead) && farmhouseCandidate
      ? { ...farmhouseCandidate, tractorTrophy: farmController.session.winningRaceMs !== undefined }
      : undefined;
  const room = farmRole
    ? farmhouseZone(
        farmhouse,
        state.worldPosition,
        Boolean(roadVehicleOccupied || farmOccupied || anyFlightActive),
      )
    : undefined;
  const bedNearby =
    farmRole &&
    nearHomeBed(
      farmhouse,
      state.worldPosition,
      Boolean(roadVehicleOccupied || farmOccupied || anyFlightActive),
    );
  const morning = nextMorning(time.clock.current);
  const bedSleepAllowed = morning !== null;
  const bedSleepLabel =
    morning === null
      ? "Sängen · sov när det blir kväll"
      : seasonAt(morning) !== season
        ? "Sov till morgonen · ny årstid"
        : "Sov till morgonen";
  const useBed = () => {
    if (
      !farmRole ||
      rootPaused ||
      mapOpen ||
      inventoryOpen ||
      notebookOpen ||
      conversationOpen ||
      storyReveal ||
      activities.controlsPaused ||
      miningModeHint !== "none"
    )
      return;
    const actual = worldControls.current?.getPlayerPosition?.() ?? state.worldPosition;
    if (
      nearHomeBed(
        farmhouse,
        actual,
        Boolean(roadVehicleOccupied || farmOccupied || anyFlightActive),
      ) &&
      time.sleep()
    )
      playEffect("travel");
  };
  const outfit = resolvePlayerOutfit(
    state.selectedCharacterId,
    state.wardrobeMode,
    state.screen,
    activities.runtime?.activeId,
    dayPhase === "evening" || dayPhase === "night",
    room,
  );
  const miningExternallyPaused =
    rootPaused ||
    mapOpen ||
    inventoryOpen ||
    notebookOpen ||
    conversationOpen ||
    !!storyReveal ||
    anyFlightActive ||
    farmOccupied ||
    activities.controlsPaused;
  const mining = useMiningWorld({
    runtime,
    layout: generated?.mining,
    worldView: activities.worldView,
    assets,
    protectedCellIds: terrain.port?.protectedCellIds ?? noProtectedCells,
    controlsPaused: miningExternallyPaused,
    canAcquire: () =>
      ordinaryWorld &&
      !miningExternallyPaused &&
      !airplane.ownsInput() &&
      !roadVehicleOccupied &&
      !farmController.readSession().occupied &&
      !activities.ownsInput(),
    onExitFeet: (feet) => {
      dispatch({ type: "moveInWorld", position: { x: feet[0], y: feet[1], z: feet[2] } });
      setMiningFocus(null);
    },
    onSessionChange: terrain.refreshSession,
    onControlOwner: setMiningModeHint,
  });
  const openWorkshopBuild = mining.startBuildAim;
  const clearWorkshopTool = terrain.setTool;
  useLayoutEffect(() => {
    workshopBuild.current = () => {
      const opened = openWorkshopBuild();
      if (opened) clearWorkshopTool(null);
      return opened;
    };
    return () => {
      workshopBuild.current = () => false;
    };
  }, [openWorkshopBuild, clearWorkshopTool]);
  const drillFocus = mining.port?.focusOverride;
  useLayoutEffect(() => {
    // The full scenery/obstacle/animal planning view is much more expensive
    // than accepting a 0.25m drill step. Refresh only by small planning cells.
    // Camera, terrain streaming and interaction retain the exact drill pose.
    const cell = drillFocus?.map((coordinate) => Math.floor(coordinate / 4) * 4 + 2);
    setMiningFocus((old) =>
      cell
        ? old && old.x === cell[0] && old.y === cell[1] && old.z === cell[2]
          ? old
          : { x: cell[0], y: cell[1], z: cell[2] }
        : null,
    );
  }, [drillFocus]);
  const terrainPort: GameTerrainPort | null = terrain.port
    ? {
        ...terrain.port,
        pending: terrain.port.pending || !!mining.view?.pending,
        onDig: (origin, cell, tool, ready) => {
          if (!mining.onDig(origin, cell, tool, ready))
            terrain.port?.onToolNotice("Vänta på terrängen…");
          else terrain.invalidateToolTarget();
        },
      }
    : null;
  const renderedWorld = useMemo(() => {
    const world = activities.worldView;
    if (!world?.plannedTerrain || !mining.port?.removedEntityIds.size) return world;
    return {
      ...world,
      plannedTerrain: {
        ...world.plannedTerrain,
        trees: world.plannedTerrain.trees.filter(
          (tree) => !mining.port?.removedEntityIds.has(tree.id),
        ),
      },
    };
  }, [activities.worldView, mining.port?.removedEntityIds]);
  const airplaneBlocker = useRef(mining.port?.walkBlockedCell);
  useLayoutEffect(() => {
    airplaneBlocker.current = mining.port?.walkBlockedCell;
  });
  const airTerrain = useMemo(
    () =>
      runtime && renderedWorld
        ? airplaneTerrain(
            runtime.world.authority,
            terrainRead,
            renderedWorld,
            assets,
            (cell) => !!airplaneBlocker.current?.(cell, airplaneId),
          )
        : null,
    [runtime, terrainRead, renderedWorld, assets],
  );
  useLayoutEffect(() => {
    airplane.environment.current = airTerrain;
  }, [airplane.environment, airTerrain]);
  const planeParking = airplaneFlight ? airplaneParking(airplaneFlight) : null;
  const planeExitReady =
    !!planeParking &&
    !!terrainRead &&
    readyStandingSurface(terrainRead, planeParking.exitPosition) &&
    airTerrain?.groundAt(planeParking.position, planeParking.yaw) === planeParking.position.y;
  const specialActivityActive =
    anyFlightActive || farmOccupied || activities.controlsPaused || mining.mode !== "none";
  const inputPaused = useRef<() => boolean>(() => false);
  useLayoutEffect(() => {
    inputPaused.current = () =>
      rootPaused ||
      mapOpen ||
      inventoryOpen ||
      conversationOpen ||
      notebookOpen ||
      !!storyReveal ||
      state.screen === "toilet" ||
      rocketInputLease.current ||
      airplane.ownsInput() ||
      anyFlightActive ||
      farmOccupied ||
      farmController.readSession().occupied ||
      activities.ownsInput() ||
      mining.ownsInput();
  });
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

  const actualNpcDialogue =
    !!state.lastDialogue?.caseId &&
    !!renderScene?.npcActors.some((n) => n.npcId === state.lastDialogue?.npcId);
  useEffect(() => {
    if (state.lastDialogue) {
      setDialogueMomentVersion((current) => current + 1);
      if (actualNpcDialogue) setConversationOpen(true);
    }
  }, [state.lastDialogue, actualNpcDialogue]);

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

  function runAction(
    action: Parameters<typeof dispatch>[0],
    effect?: SoundEffect | ReturnType<typeof dialogueCue>,
  ) {
    if (effect) {
      playEffect(effect);
    } else {
      signalInteraction();
    }

    // Discrete gameplay transitions must commit before the next navigation/reload.
    dispatch(action);
  }

  function handleRestart() {
    rocketInputLease.current = false;
    setRocketFlight(null);
    airplane.reset();
    signalInteraction();
    returnToTitle();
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

  function handleWorldInteractable(interactable: WorldInteractable, position?: Vector3Like) {
    if (
      runtime &&
      (!position ||
        !terrainRead ||
        !canReachPlannedInteraction(terrainRead, position, interactable))
    )
      return;
    if (mining.ownsInput()) return;
    if (interactable.id === generated?.mining.drill.interactionId) {
      mining.board();
      return;
    }
    if (interactable.id === generated?.mining.construction.interactionId) {
      mining.openBuildAtYard();
      return;
    }
    if (interactable.id === farmController.site.boardId) {
      if (
        position &&
        farmController.board(
          position,
          ordinaryWorld &&
            !roadVehicleOccupied &&
            !specialActivityActive &&
            !airplane.ownsInput() &&
            !notebookOpen &&
            !storyReveal &&
            (!runtime ||
              (!!terrainRead &&
                readyFarmVehicleSurface(
                  terrainRead,
                  farmSite,
                  farmController.session.tractor,
                  farmController.session.delivery,
                ))),
        )
      ) {
        playPassiveEffect("click");
      }
      return;
    }
    if (farmOccupied || activities.controlsPaused) return;
    if (interactable.interactionType === "airplane") {
      const plane = worldView?.airplane;
      if (
        !plane ||
        plane.interactionId !== interactable.id ||
        anyFlightActive ||
        airplane.ownsInput() ||
        rocketInputLease.current ||
        !position ||
        roadVehicleOccupied ||
        farmOccupied ||
        notebookOpen ||
        storyReveal ||
        rootPaused ||
        !ordinaryWorld
      )
        return;
      if (airplane.board(plane.parking, position)) {
        terrain.setTool(null);
        dispatch({ type: "moveInWorld", position });
        playPassiveEffect("click");
      }
      return;
    }
    if (interactable.interactionType === "rocket") {
      const dock = worldView?.rocketDock;
      if (
        !dock ||
        dock.interactionId !== interactable.id ||
        rocketInputLease.current ||
        airplane.ownsInput() ||
        !position ||
        roadVehicleOccupied ||
        anyFlightActive ||
        notebookOpen ||
        storyReveal ||
        (state.screen !== "farm" && state.screen !== "overworld")
      )
        return;
      if (
        runtime &&
        (!terrainRead ||
          !readyStandingSurface(terrainRead, dock.dock.position) ||
          !readyStandingSurface(terrainRead, dock.dock.exitPosition))
      )
        return;
      // Conservatively clear the neighborhood's terrain before allowing horizontal flight.
      let clearance = dock.dock.position.y + 24;
      const authority = terrain.port?.authority;
      if (authority) {
        for (let x = -FLIGHT_RADIUS; x <= FLIGHT_RADIUS; x += 8)
          for (let z = -FLIGHT_RADIUS; z <= FLIGHT_RADIUS; z += 8)
            clearance = Math.max(
              clearance,
              authority.surfaceHeight(
                Math.floor(dock.dock.position.x + x),
                Math.floor(dock.dock.position.z + z),
              ) + 24,
            );
      }
      const flight = boardRocket(dock.dock, position, clearance);
      if (flight) {
        rocketInputLease.current = true;
        dispatch({ type: "moveInWorld", position });
        setRocketFlight(flight);
        playPassiveEffect("click");
      }
      return;
    }
    const command = resolveWorldInteraction(state, view, interactable);
    if (command) {
      playPassiveEffect(
        command.effect === "talk" ? dialogueCue(interactable.npcId) : command.effect,
      );
      dispatch(command.action);
    }
  }

  const locationTitle =
    (generated && !anyFlightActive ? homeFarmLocationName(generated, state.worldPosition) : null) ??
    renderScene?.title ??
    "Önkis landsväg";
  const gameActive =
    state.screen !== "landing" &&
    state.screen !== "finale" &&
    !!character &&
    !!avatarConfig &&
    !!renderScene &&
    !!worldView &&
    !!activities.scene &&
    !!activities.worldView &&
    !farmRecoveryPending &&
    !!playerPosition;
  const title = state.screen === "landing";
  const boardActive = !!activities.board;
  const saveStatus =
    saveError || farmStorageError
      ? "error"
      : terrain.pending || mining.view?.pending
        ? "saving"
        : runtime
          ? "saved"
          : "unknown";
  function recoverHome() {
    // Rebuild only the viewport, not the GameProvider or persisted adventure.
    // This clears renderer-owned movement, vehicle leases and pending targets.
    if (!ordinaryWorld || !generated) return;
    activities.exit();
    mining.recover();
    farmController.recover();
    rocketInputLease.current = false;
    setRocketFlight(null);
    airplane.reset();
    setMiningFocus(null);
    setTrafficOccupied(false);
    setContextLabel(null);
    setContextAlternatives(false);
    terrain.setTool(null);
    setVehicleEngineState({
      active: false,
      speedNormalized: 0,
      throttleAmount: 0,
      slipAmount: 0,
      handbrake: false,
      reversing: false,
      brakeAmount: 0,
    });
    setMenu("none");
    setMapOpen(false);
    setNotebookOpen(false);
    setInventoryOpen(false);
    setConversationOpen(false);
    dispatch({
      type: "moveInWorld",
      position: generated.scene.spawnPosition,
      vehicle: state.worldVehicle?.occupied
        ? { ...state.worldVehicle, occupied: false }
        : undefined,
    });
    setRecoveryVersion((version) => version + 1);
    playEffect("travel");
  }
  function goBack() {
    setMenu(
      title || menu === "homePhone" || (menu === "farmDiary" && farmDiaryFromHud)
        ? "none"
        : "pause",
    );
  }
  function pause() {
    if (activities.controlsPaused) {
      activities.exit();
      return;
    }
    setMenu("pause");
  }
  function shellIntent(intent: OverlayIntent) {
    if (intent === "pause") {
      if (activities.controlsPaused) activities.exit();
      else if (mining.mode === "drill") mining.exit();
      else if (mining.mode === "build-aim") mining.closeModal();
      else if (farmOccupied) farmController.exit();
      else setMenu("pause");
      return;
    }
    if (mining.mode === "scanner" || mining.mode === "build") {
      mining.closeModal();
      return;
    }
    if (boardActive) {
      activities.exit();
      return;
    }
    if (notebookOpen) {
      setNotebookOpen(false);
      return;
    }
    if (conversationOpen) {
      setConversationOpen(false);
      return;
    }
    if (mapOpen) {
      setMapOpen(false);
      return;
    }
    if (inventoryOpen) {
      setInventoryOpen(false);
      return;
    }
    if (menu === "pause" || menu === "replace") setMenu("none");
    else goBack();
  }
  const toggleAudio = () => {
    setEnabledFromGesture(!state.audioEnabled);
    dispatch({ type: "toggleAudio" });
  };
  const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] || 1;
  const [initialSeed] = useState(randomSeed);
  const onNew = () => {
    if (saved) setMenu("replace");
    else setNewAdventure(true);
  };
  let owner: OverlayOwner = "none",
    overlay: ReactNode = null;
  if (gameActive && !webGlAvailable) {
    owner = "recovery";
    overlay = (
      <GameModal
        title="3D-visning saknas"
        motif="pig"
        footer={
          <GameButton variant="primary" onClick={handleRestart}>
            Till huvudmenyn
          </GameButton>
        }
      >
        Den riktiga terrängen behöver WebGL 2. Dina sparade framsteg finns kvar. Prova en annan
        webbläsare eller enhet.
      </GameModal>
    );
  } else if (storyReveal || state.screen === "toilet" || state.screen === "reveal") {
    owner = "reveal";
    if (storyReveal)
      overlay = (
        <GameModal
          title={storyReveal.title}
          motif="pig"
          footer={
            <GameButton
              variant="primary"
              onClick={() => runAction({ type: "dismissStoryReveal" }, "travel")}
            >
              Fortsätt utforska
            </GameButton>
          }
        >
          {storyReveal.text}
        </GameModal>
      );
    else if (state.screen === "toilet")
      overlay = (
        <GameModal
          title="Toalettpaus"
          footer={
            <GameButton
              variant="primary"
              onClick={() => runAction({ type: "finishToiletSequence" }, "travel")}
            >
              Fortsätt
            </GameButton>
          }
        >
          Ta ett djupt andetag och fortsätt undersöka gården.
        </GameModal>
      );
    else if (revealOverlayVisible)
      overlay = (
        <GameModal
          title={revealCutscene?.overlayTitle ?? "Önki hittad"}
          motif="pig"
          footer={
            <GameButton
              variant="primary"
              onClick={() =>
                runAction(
                  {
                    type: "completeRevealCutscene",
                    cutsceneId: revealCutscene?.id ?? "solglantan-onki-reveal",
                  },
                  "travel",
                )
              }
            >
              {isLastReveal ? "Till slutet" : "Fortsätt utforska"}
            </GameButton>
          }
        >
          {revealCutscene?.overlayText}
        </GameModal>
      );
  } else if (mining.mode === "scanner" || mining.mode === "build") {
    owner = mining.mode;
    overlay = (
      <GameModal
        title={mining.mode === "scanner" ? "Grottskanner" : "Byggverkstad"}
        motif="mole"
        onBack={mining.closeModal}
      >
        {mining.overlay}
      </GameModal>
    );
  } else if (boardActive && activities.board) {
    owner = "puzzle";
    overlay = (
      <GameModal title={activities.board.title} motif="hare" onBack={activities.exit}>
        <ActivityPanel view={activities.board} onAction={activities.onBoardAction} />
        {activities.storageError && <p role="alert">Resultatet kunde inte sparas.</p>}
      </GameModal>
    );
  } else if (notebookOpen) {
    owner = "notebook";
    overlay = (
      <InvestigationOverlay
        notebook={notebook}
        issues={state.deductionIssues}
        getHint={(questionId, level) => detectiveHint(state, questionId, level)}
        onClose={() => setNotebookOpen(false)}
        onSubmit={(submission) => {
          const accepted = evaluateDeduction(state, submission);
          runAction({ type: "submitDeduction", submission }, accepted ? "success" : "error");
          if (accepted) setNotebookOpen(false);
        }}
      />
    );
  } else if (conversationOpen && character && renderScene) {
    owner = "conversation";
    const npc = activeCase?.npcs.find((n) => n.id === state.lastDialogue?.npcId);
    const portrait = npc ? dialogueEnhancements[npc.id]?.portraitImage : undefined;
    overlay = (
      <ConversationOverlay
        conversation={{
          speaker: npc?.name,
          role: npc?.role,
          portrait: portrait ? publicAsset(portrait) : undefined,
          lines: transcriptLines ?? [],
          options: interviews,
        }}
        onClose={() => setConversationOpen(false)}
        onSelect={(interviewId) => {
          if (state.activeSceneId && state.lastDialogue)
            runAction(
              {
                type: "interviewEvidence",
                sceneId: state.activeSceneId,
                npcId: state.lastDialogue.npcId,
                interviewId,
              },
              dialogueCue(state.lastDialogue.npcId),
            );
        }}
      />
    );
  } else if (inventoryOpen && runtime) {
    owner = "inventory";
    const counts = new Map<ResourceView["kind"], number>();
    for (const claim of runtime.terrainSession.view.resourceClaims) {
      const kind = runtime.world.authority.classifyClaim(claim);
      if (kind) counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
    const inventory = mining.view?.inventory;
    const resources: ResourceView[] = [...counts].map(([kind, count]) => {
      if ((kind === "wood" || kind === "stone") && inventory)
        return {
          kind,
          count: inventory.earned[kind],
          available: inventory.available[kind],
          used: inventory.used[kind],
        };
      return { kind, count };
    });
    if (inventory)
      for (const kind of ["wood", "stone"] as const)
        if (!counts.has(kind) && inventory.earned[kind])
          resources.push({
            kind,
            count: inventory.earned[kind],
            available: inventory.available[kind],
            used: inventory.used[kind],
          });

    overlay = (
      <GameModal title="Material" motif="mole" onBack={() => setInventoryOpen(false)}>
        <ResourcePouch resources={resources} pending={terrain.pending || mining.view?.pending} />
      </GameModal>
    );
  } else if (mapOpen && worldMap.view) {
    owner = "map";
    overlay = (
      <GameModal title="Karta" motif="hedgehog" wide onBack={() => setMapOpen(false)}>
        <WorldMapPanel view={worldMap.view} onSelectDestination={worldMap.onSelectDestination} />
      </GameModal>
    );
  } else if (menu !== "none") {
    owner = menu === "replace" || menu === "return" ? "pause" : menu;
    if (menu === "pause")
      overlay = (
        <PauseMenu
          onResume={() => setMenu("none")}
          onRecover={ordinaryWorld && generated ? recoverHome : undefined}
          onWardrobe={outfit ? () => setMenu("wardrobe") : undefined}
          onFarmDiary={
            farmRole && generated
              ? () => {
                  setFarmDiaryFromHud(false);
                  setMenu("farmDiary");
                }
              : undefined
          }
          onSettings={() => setMenu("settings")}
          onControls={() => setMenu("controls")}
          saveStatus={saveStatus}
          onSaveStatus={() => setMenu("saveStatus")}
          onReturn={() => {
            if (specialActivityActive || roadVehicleOccupied) setMenu("return");
            else {
              setMenu("none");
              handleRestart();
            }
          }}
        />
      );
    if (menu === "wardrobe" && outfit)
      overlay = (
        <WardrobeMenu
          characterId={state.selectedCharacterId}
          mode={state.wardrobeMode}
          outfit={outfit}
          onChange={(mode) => dispatch({ type: "setWardrobeMode", mode })}
          onBack={goBack}
        />
      );
    if (menu === "farmDiary" && farmRole && generated)
      overlay = (
        <FarmDiary
          view={buildFarmDiaryView(activities.progress, season, gameDay, dayPhase)}
          onBack={goBack}
        />
      );
    if (menu === "homePhone" && farmRole)
      overlay = <HomePhoneMenu onHangUp={() => setMenu("none")} season={season} />;
    if (menu === "companion")
      overlay = (
        <PetCompanionMenu
          pet={state.petCompanion}
          onChange={(pet) => dispatch({ type: "setPetCompanion", pet })}
          onBack={() => setMenu("settings")}
        />
      );
    if (menu === "settings")
      overlay = (
        <SettingsMenu
          audioEnabled={state.audioEnabled}
          onCompanion={ordinaryWorld ? () => setMenu("companion") : undefined}
          onToggleAudio={toggleAudio}
          display={display}
          onDisplayChange={(next) => {
            setDisplay(next);
            setPreferenceError(!saveDisplayPreferences(next));
          }}
          onBack={goBack}
        />
      );
    if (menu === "controls")
      overlay = (
        <ControlsMenu
          onBack={goBack}
          controls={[
            { keys: "WASD / pilar", action: "Gå eller kör" },
            { keys: "Dra med mus eller finger / I J K L", action: "Rotera kameran när du går" },
            { keys: "Mellanslag", action: "Hoppa" },
            { keys: "E / Enter", action: "Interagera eller använd verktyg" },
            { keys: "1 / 2 / 3 / 4", action: "Gå / spade / hacka / bygg" },
            { keys: "F", action: "Förstoringsglas" },
            { keys: "R", action: "Tillbaka till säker plats" },
            { keys: "Skift", action: "Handbroms i Volvon" },
            { keys: "X / Z", action: "Växla upp / ned i Volvon" },
            { keys: "G", action: "Automatväxling i Volvon" },
            { keys: "Esc", action: "Paus / tillbaka" },
          ]}
        />
      );
    if (menu === "saveStatus")
      overlay = (
        <SaveStatusMenu
          status={saveStatus}
          detail={
            saveError ??
            (runtime
              ? `Världsfrö ${runtime.link.identity.seed}. Terräng och framsteg sparas på denna enhet.`
              : undefined)
          }
          onRetry={retrySave}
          onBack={goBack}
        />
      );
    if (menu === "return")
      overlay = (
        <ConfirmationMenu
          title="Till huvudmenyn?"
          detail="Den pågående aktiviteten avslutas. Din sparade värld och dess förändringar finns kvar."
          actionLabel="Till huvudmenyn"
          onConfirm={() => {
            setMenu("none");
            handleRestart();
          }}
          onBack={() => setMenu("pause")}
        />
      );
    if (menu === "replace")
      overlay = (
        <ConfirmationMenu
          title="Nytt äventyr?"
          detail="Du skapar en ny värld. Den tidigare världens sparade data bevaras, men den nya blir ditt aktiva äventyr."
          actionLabel="Skapa ny värld"
          onConfirm={() => {
            setMenu("none");
            setNewAdventure(true);
          }}
          onBack={() => setMenu("none")}
        />
      );
  }
  const buildAimActive = mining.mode === "build-aim";
  const tools: HudAction[] =
    (specialActivityActive && !buildAimActive) || roadVehicleOccupied
      ? []
      : [
          {
            label: "Gå",
            keyHint: "1",
            icon: "tool.hand",
            active: !buildAimActive && terrain.tool === null && !state.magnifierEnabled,
            onAction: () => {
              if (buildAimActive) mining.closeModal();
              terrain.setTool(null);
              if (state.magnifierEnabled) runAction({ type: "toggleMagnifier" });
            },
          },
          {
            label: "Spade",
            keyHint: "2",
            icon: "tool.shovel",
            active: !buildAimActive && terrain.tool === "shovel",
            onAction: () => {
              if (buildAimActive) mining.closeModal();
              terrain.setTool("shovel");
              if (state.magnifierEnabled) runAction({ type: "toggleMagnifier" });
            },
          },
          {
            label: "Hacka",
            keyHint: "3",
            icon: "tool.pickaxe",
            active: !buildAimActive && terrain.tool === "pickaxe",
            onAction: () => {
              if (buildAimActive) mining.closeModal();
              terrain.setTool("pickaxe");
              if (state.magnifierEnabled) runAction({ type: "toggleMagnifier" });
            },
          },
          {
            label: "Bygg",
            keyHint: "4",
            icon: "tool.build",
            active: buildAimActive,
            onAction: () => {
              if (buildAimActive) return;
              if (!mining.startBuildAim()) return;
              terrain.setTool(null);
              if (state.magnifierEnabled) runAction({ type: "toggleMagnifier" });
            },
          },
          { label: "Samla trä", icon: "tool.hand", onAction: mining.harvestNearby },
          ...(runtime && webGlAvailable
            ? [
                {
                  label: "Vissla på bilen",
                  icon: "tool.hand" as const,
                  onAction: () => {
                    terrain.setTool(null);
                    playEffect("playerWhistle");
                    worldControls.current?.whistle?.("car");
                  },
                },
                {
                  label: "Vissla på raketen",
                  icon: "tool.hand" as const,
                  onAction: () => {
                    terrain.setTool(null);
                    playEffect("playerWhistle");
                    worldControls.current?.whistle?.("rocket");
                  },
                },
              ]
            : []),
          ...(state.screen === "farm" && sceneHasTracks
            ? [
                {
                  label: "Förstoringsglas",
                  icon: "tool.magnifier" as const,
                  active: state.magnifierEnabled,
                  onAction: () => {
                    terrain.setTool(null);
                    runAction({ type: "toggleMagnifier" }, "click");
                  },
                },
              ]
            : []),
        ];
  const world =
    gameActive &&
    activities.scene &&
    activities.worldView &&
    character &&
    avatarConfig &&
    playerPosition ? (
      <WorldViewport
        key={recoveryVersion}
        cameraPerspective={cameraPerspective}
        worldClock={time.clock}
        onClockCheckpoint={time.checkpoint}
        terrain={terrainPort}
        miningPort={mining.port}
        miningInputPaused={miningExternallyPaused}
        miningBoardId={generated?.mining.drill.interactionId}
        onControlBridge={installControls}
        onContextPrompt={updateContext}
        canReachInteraction={canReachPlannedInteraction}
        onAvailability={setWebGlAvailable}
        onAcceptedMapPose={worldMap.recordAcceptedPose}
        renderVehicleHud={(props) => <VehicleModeHud {...props} />}
        scene={activities.scene}
        worldView={renderedWorld ?? activities.worldView}
        activityRuntime={activities.runtime}
        farmhouse={farmhouse}
        tryStartNearestActivity={activities.tryStartNearest}
        isWorldControlsPaused={() => inputPaused.current()}
        farmVehicle={{
          site: farmController.site,
          session: farmController.session,
          readSession: farmController.readSession,
          readControls: farmController.input.read,
          commitFrame: farmController.commitFrame,
          canOccupy: runtime
            ? (tractor, delivery) =>
                !!terrainRead && readyFarmVehicleSurface(terrainRead, farmSite, tractor, delivery)
            : undefined,
          paused:
            rootPaused ||
            mapOpen ||
            inventoryOpen ||
            conversationOpen ||
            notebookOpen ||
            !!storyReveal ||
            anyFlightActive ||
            activities.controlsPaused,
        }}
        assets={assets}
        animalPlan={animalPlan}
        petCompanion={state.petCompanion}
        rocketFlight={rocketFlight}
        airplaneFlight={airplaneFlight}
        onParkRocket={(parking) => dispatch({ type: "parkRocket", parking })}
        rocketHud={
          rocketFlight ? (
            <>
              <RocketInstruments flight={rocketFlight} />
              <RocketControls
                phase={rocketFlight.phase}
                input={rocketInput}
                exitReady={
                  !runtime ||
                  (!!terrainRead &&
                    readyStandingSurface(terrainRead, rocketFlight.dock.exitPosition))
                }
                onLaunch={() => sendRocket({ type: "launch" })}
                onClimb={() => sendRocket({ type: "climb" })}
                onReturn={() => sendRocket({ type: "return" })}
                onExit={() => {
                  const position = rocketExit(rocketFlight);
                  if (
                    position &&
                    (!runtime || (terrainRead && readyStandingSurface(terrainRead, position)))
                  ) {
                    dispatch({ type: "moveInWorld", position });
                    rocketInputLease.current = false;
                    setRocketFlight(null);
                    playEffect("travel");
                  }
                }}
              />
            </>
          ) : null
        }
        atmospherePaused={
          rootPaused ||
          mapOpen ||
          inventoryOpen ||
          conversationOpen ||
          notebookOpen ||
          !!storyReveal ||
          activities.controlsPaused
        }
        controlsPaused={
          rootPaused ||
          mapOpen ||
          inventoryOpen ||
          conversationOpen ||
          notebookOpen ||
          !!storyReveal ||
          state.screen === "toilet" ||
          farmOccupied ||
          activities.controlsPaused ||
          mining.mode !== "none"
        }
        onUserGesture={signalInteraction}
        onTrafficPassBy={() => playPassiveEffect("trafficPassBy")}
        onTrainSound={(cue) => (cue === "trainToot" ? playEffect(cue) : playPassiveEffect(cue))}
        onAnimalCall={(species) => {
          const cue = animalCue(species);
          if (cue) playPassiveEffect(cue);
        }}
        onFootstep={(surface) =>
          playPassiveEffect(surface === "grass" ? "footstepGrass" : "footstepGravel")
        }
        worldVehicle={state.worldVehicle}
        onTrafficOccupiedChange={setTrafficOccupied}
        onWorldVehicleChange={(position, vehicle) =>
          dispatch({ type: "moveInWorld", position, vehicle })
        }
        character={character}
        avatarConfig={outfit ? { ...avatarConfig, outfit } : avatarConfig}
        activeCase={activeCase}
        clueIds={activeProgress.clueIds}
        talkedNpcIds={activeProgress.talkedNpcIds}
        discoveredInteractableIds={discoveredInteractableIds}
        playerPosition={playerPosition}
        magnifierEnabled={state.magnifierEnabled}
        observedOnkiMomentIds={activeProgress.observedOnkiMomentIds}
        onPlayerPositionChange={(_sceneId, position) => dispatch({ type: "moveInWorld", position })}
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
    ) : null;
  const hud =
    gameActive && webGlAvailable && character ? (
      <ExplorationHud
        character={character}
        location={locationTitle}
        objective={notebook.stage?.objective ?? renderScene?.objective ?? getObjectiveText(state)}
        showObjective={!specialActivityActive && !roadVehicleOccupied}
        onPause={pause}
        cameraPerspective={cameraPerspective}
        onToggleCamera={() =>
          setCameraPerspective((mode) => (mode === "first" ? "third" : "first"))
        }
        onNotebook={
          specialActivityActive || roadVehicleOccupied ? undefined : () => setNotebookOpen(true)
        }
        tools={buildAimActive ? tools.slice(0, 4) : tools}
        toolKeyboardEnabled={
          owner === "none" &&
          !rootPaused &&
          !mapOpen &&
          !inventoryOpen &&
          !conversationOpen &&
          !notebookOpen &&
          !storyReveal &&
          !roadVehicleOccupied &&
          (buildAimActive || !specialActivityActive)
        }
        context={
          !specialActivityActive && !roadVehicleOccupied && !terrain.tool && bedNearby
            ? {
                label: bedSleepLabel,
                disabled: !bedSleepAllowed,
                onAction: useBed,
              }
            : !specialActivityActive && !roadVehicleOccupied && (contextLabel || terrain.tool)
              ? {
                  label: terrain.tool ? "Gräv" : (contextLabel ?? "Interagera"),
                  disabled: terrain.tool ? !terrain.toolReady || !!mining.view?.pending : false,
                  onAction: () => worldControls.current?.interact(),
                }
              : undefined
        }
        nextContext={
          !bedNearby &&
          !specialActivityActive &&
          !roadVehicleOccupied &&
          !terrain.tool &&
          hasContextAlternatives
            ? () => worldControls.current?.nextTarget()
            : undefined
        }
        onTouchInteract={
          !specialActivityActive && !roadVehicleOccupied
            ? () => worldControls.current?.interact()
            : undefined
        }
        modeHud={
          <>
            {!specialActivityActive && (
              <ExplorationMapHud view={worldMap.view} onOpenMap={() => setMapOpen(true)} />
            )}
            {!specialActivityActive && transcriptLines?.length ? (
              <ConversationPreview
                line={transcriptLines[transcriptLines.length - 1] ?? null}
                onOpen={() => setConversationOpen(true)}
              />
            ) : null}
            {!boardActive && activities.overlay}
            <FarmVehicleHud controller={farmController} />
            {airplaneFlight && (
              <AirplaneControls
                flight={airplaneFlight}
                input={airplane.input}
                height={
                  airplaneFlight.position.y -
                  (airTerrain?.surfaceY(airplaneFlight.position.x, airplaneFlight.position.z) ??
                    airplaneFlight.position.y)
                }
                exitReady={planeExitReady}
                onLand={airplane.requestLanding}
                onExit={() => {
                  const parking = airplane.parking();
                  if (
                    !parking ||
                    !terrainRead ||
                    !readyStandingSurface(terrainRead, parking.exitPosition) ||
                    airTerrain?.groundAt(parking.position, parking.yaw) !== parking.position.y
                  )
                    return false;
                  dispatch({ type: "parkAirplane", parking });
                  dispatch({ type: "moveInWorld", position: parking.exitPosition });
                  airplane.reset();
                  playEffect("travel");
                  return true;
                }}
              />
            )}
            {mining.mode === "drill" && (
              <MiningDriveHud
                mode="drill"
                aim={mining.aim}
                dig={mining.dig}
                paused={miningExternallyPaused}
                notice={mining.notice}
                onAim={mining.changeAim}
                onToggleDig={mining.toggleDig}
                onScanner={mining.openScanner}
                onRecall={mining.requestRecall}
                onExit={mining.exit}
                onDirection={(direction, held) => worldControls.current?.direction(direction, held)}
              />
            )}
            {mining.mode === "build-aim" && (
              <div className="pig-build-aim">
                <GameButton onClick={mining.closeModal}>Avbryt bygge</GameButton>
              </div>
            )}

            {!specialActivityActive && !roadVehicleOccupied && (
              <TouchMovement
                onDirection={(direction, held) => worldControls.current?.direction(direction, held)}
              />
            )}
          </>
        }
        extraActions={
          !specialActivityActive && !roadVehicleOccupied
            ? [
                {
                  label: "Hoppa",
                  icon: "touch.jump",
                  onAction: () => worldControls.current?.jump(),
                },
                { label: "Väska", icon: "inventory.pouch", onAction: () => setInventoryOpen(true) },
                ...(sideQuestContext
                  ? [
                      {
                        label: "Sidouppdrag",
                        icon: "detective.notebook" as const,
                        onAction: () => {
                          activities.openSideQuests();
                        },
                      },
                    ]
                  : []),
                ...(room
                  ? [{ label: "Ring mamma och pappa", onAction: () => setMenu("homePhone") }]
                  : []),
                ...(farmRole && generated && homeFarmLocationName(generated, state.worldPosition)
                  ? [
                      {
                        label: "Gårdsdagbok",
                        icon: "detective.notebook" as const,
                        onAction: () => {
                          setFarmDiaryFromHud(true);
                          setMenu("farmDiary");
                        },
                      },
                    ]
                  : []),
              ]
            : []
        }
      />
    ) : null;
  const notices = gameActive ? (
    <div
      className="pig-game-notice-stack"
      data-terrain-ready={terrain.status.ready}
      data-terrain-revision={terrain.status.revision}
    >
      <p
        className="terrain-tool-hud"
        data-tool-target-revision={!mining.view?.pending ? (terrain.toolTargetRevision ?? "") : ""}
        hidden={
          terrain.status.ready &&
          (mining.mode === "drill" ||
            (mining.mode === "none" &&
              (anyFlightActive ||
                farmOccupied ||
                activities.controlsPaused ||
                roadVehicleOccupied ||
                (!terrain.tool && !mining.notice && !terrain.message))))
        }
      >
        {terrain.status.ready ? (
          <>
            {mining.notice || terrain.message}
            {terrain.tool && mining.mode === "none"
              ? mining.view?.pending || terrain.port?.pending
                ? " · Vänta på att terrängen uppdateras…"
                : terrain.toolReady
                  ? " · Vänsterklicka / tryck på marken för att gräva. E väljer gul ruta."
                  : " · Gå närmare grävbar " + (terrain.tool === "shovel" ? "jord." : "sten.")
              : ""}
          </>
        ) : (
          "Laddar terräng…"
        )}
        {terrain.tool && mining.mode === "none" ? ` · Fynd: ${terrain.claims}` : ""}
      </p>
      {saveError && <p role="alert">{saveError}</p>}
      {farmStorageError && <p>Traktorn kunde inte sparas.</p>}
      {time.storageError && <p>Världens tid kunde inte sparas.</p>}
      {propManifest.error && <p>Detaljmodeller kunde inte läsas in.</p>}
      {preferenceError && <p>Inställningar kunde inte sparas.</p>}
    </div>
  ) : null;
  return (
    <GameShell
      screen={title ? "title" : state.screen === "finale" ? "finale" : "world"}
      world={world}
      hud={hud}
      notices={notices}
      owner={owner}
      overlay={overlay}
      onIntent={shellIntent}
      {...display}
    >
      {title ? (
        newAdventure ? (
          <NewAdventureMenu
            characters={availableCharacters}
            initialSeed={initialSeed}
            onRandomize={randomSeed}
            onStart={(id, seed) => {
              signalInteraction();
              startWorld(id, seed);
            }}
            onBack={() => setNewAdventure(false)}
          />
        ) : (
          <TitleMenu
            saved={saved}
            onContinue={() => {
              signalInteraction();
              continueWorld();
            }}
            onNew={onNew}
            onSettings={() => setMenu("settings")}
            onControls={() => setMenu("controls")}
          />
        )
      ) : state.screen === "finale" && character ? (
        <FinaleScreen
          character={character}
          wrongGuesses={state.stats.wrongGuesses}
          toiletTrips={state.stats.toiletTrips}
          solvedCount={state.solvedCaseIds.length}
          onRestart={handleRestart}
        />
      ) : !world ? (
        <WorldLoadingScreen phase="Förbereder världen…" detail="Laddar den sparade positionen." />
      ) : null}
    </GameShell>
  );
}
