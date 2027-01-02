import { airplaneId, airplaneFootprint } from "../../domain/airplane/flight";
import { AirplaneActor, GrassAirstrip } from "../actors/airplane/AirplaneActor";
import {
  whistleSites,
  whistleCarRoute,
  whistleRocketFrame,
  horizontalDistance,
  type WhistleTarget,
} from "../../domain/world/whistle";
import { miningDriveInput } from "../simulation/miningDriveInput";
import {
  flatTerrainFootprintSupported,
  readyStandingSurface,
} from "../../domain/world/facilitySurface";
import type { RocketParking } from "../../domain/model";
import { orchardPickMode, type OrchardRemovedFruit } from "../../domain/activities/orchardPicking";
import {
  orchardAppleId,
  orchardBlocksStep,
  orchardLadderBaseZ,
  orchardLadderTopZ,
  orchardLadderHeight,
  orchardApproachZ,
  orchardTreeX,
  orchardWorld,
} from "../../domain/activities/orchard";
import { orchardPickFrame, type OrchardPickFrame } from "../shared/orchardAnimation";
import { petRadius, petTerrainGround } from "../../domain/world/petFollow";
import { PetCompanionActor } from "./PetCompanionActor";
import {
  farmhouseLocal,
  farmhouseObstacles,
  farmhouseObstacleId,
  farmhouseBlocksStep,
} from "../../domain/world/farmhouse";
import { farmFootprint } from "../../domain/farmActivity/worldSession";
import { animalSpeciesSpecs, type AnimalRenderView } from "../../domain/world/animals";
import type { MiningObstacleVolume } from "../../domain/world/miningRuntimePort";
import { MiningWorldLayer } from "./MiningWorldLayer";
import type { DrillInput } from "../../domain/mining";
import {
  findVolvoExit,
  solveVolvoGround,
  sweepVolvoGround,
  type VolvoGroundPose,
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
  VOLVO_CLEARANCE_HEIGHT,
} from "../../domain/world/volvoSurface";
import { placementColliderFootprints, boundsContains } from "../../domain/world/spatial";
import { TerrainWorldLayer, TerrainWorldRenderController } from "./TerrainWorldLayer";
import { aimedCell, validDigTarget, TerrainAimCache } from "./terrainAiming";
import {
  advanceTerrainAvatar,
  createTerrainAvatar,
  avatarStandStatus,
  recallTerrainAvatar,
  terrainCellFromFace,
} from "../../domain/world/terrainCollision";
import { FarmLightingLayer } from "../scenery/FarmLightingLayer";
import { WorldAtmosphere } from "../scenery/WorldAtmosphere";
import type { MutableRefObject } from "react";
import { CHUNK_SIZE, TerrainMaterial, type CellCoord } from "../../domain/terrain";
import type { CoordinateTuple } from "../../domain/world/types";
import { WorldActivities } from "./WorldActivities";
import { ScenicSteamRailway } from "./ScenicSteamRailway";
import {
  canBoardTraffic,
  pedestrianTrafficStep,
  initialPedestrianTrafficYield,
  trafficGroundObstacles,
  trafficVehicle,
  TRAFFIC_SCALE,
  TRAFFIC_VEHICLE_ID,
  type LiveTrafficCar,
} from "../shared/trafficDrive";
import { RoadTraffic, DrivenTrafficCar } from "./RoadTraffic";
import { FarmVehicleLayer } from "./FarmVehicleLayer";
import {
  attachWalkingCameraInput,
  constrainTerrainCamera,
  followCameraPosition,
  type FollowAnchor,
  initialWalkingCameraOrbit,
  rotateWalkingCamera,
  rotateWalkingVector,
  walkingCameraOffset,
} from "../simulation/walkingCamera";
import { advanceFootsteps, initialFootstepState } from "../simulation/footsteps";
import { initialVolvoGearbox, shiftVolvoGear } from "../../domain/volvoGear";
import { stepVehicle } from "../simulation/vehicleDynamics";
import type { WorldViewportProps } from "../shared/viewportTypes";
import { isOverlayDebugSourceHidden, type OverlayDebugConfig } from "../overlayDebug";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  distanceBetweenPosition,
  faceGroupUpright,
  findNearbyInteractable,
  getSafeScenePosition,
  lerpAngle,
  smoothStep,
  toVectorLike,
  vec3,
} from "../shared/math";
import type { Vector3Like, VehicleActorConfig, WorldInteractable } from "../../domain/model";
import {
  applyYawToOffset,
  createVehicleStateMap,
  getVehicleCameraYawTarget,
  inactiveVehicleEngineState,
  type VehicleActorState,
} from "../shared/vehicleState";
import {
  getOverlayAuditViewport,
  type OverlayAuditCounts,
  OverlayAuditPanel,
  type OverlayAuditSnapshot,
} from "../overlays/OverlayAudit";
import {
  getVisibleGenericLabelCount,
  getVisibleNpcLabelCount,
  getVisibleStaticStructureLabelCount,
  shouldShowNpcLabel,
} from "../overlays/visibility";
import {
  clampPositionToBounds,
  findNearestNodeId,
  findShortestPath,
} from "../../domain/navigation";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { DockedRocket } from "../actors/rocket/DockedRocket";
import { WorldAnimals } from "../actors/animals/WorldAnimals";
import { Volvo240 } from "../actors/Volvo240";
import { ActorFigure } from "../actors/ActorFigure";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import { getSceneBaseColors } from "../scenery/palette";
import { GroundPlane } from "../scenery/Nature";
import { OpenWorldScenery } from "../scenery/OpenWorldScenery";
import { OnkiActorEntity } from "../actors/OnkiActorEntity";
import { InteractiveLabels } from "../overlays/InteractiveLabels";
import { ScreenSpaceHtml } from "../overlays/ScreenSpaceHtml";
import { MagnifierFocusOverlay } from "../overlays/MagnifierFocusOverlay";
import { TulipCuddleMoment } from "../scenery/TulipCuddleMoment";

export function SceneRenderer({
  scene,
  worldView,
  terrain,
  cameraPerspective = "third",
  miningPort,
  miningInputPaused,
  miningBoardId,
  onControlBridge,
  onContextPrompt,
  canReachInteraction,
  onAcceptedMapPose,
  renderVehicleHud,
  assets,
  animalPlan,
  petCompanion,
  activityRuntime,
  farmhouse,
  tryStartNearestActivity,
  farmVehicle,
  rocketFlight,
  airplaneFlight,
  onParkRocket,
  onAnimalPopulation,
  onAnimalCall,
  onTrafficPassBy,
  onTrafficOccupiedChange,
  onTrainSound,
  controlsPaused,
  atmospherePaused,
  onSeasonChange,
  onDayPhaseChange,
  onGameDayChange,
  onClockCheckpoint,
  atmosphereClock,
  isWorldControlsPaused,
  onUserGesture,
  onFootstep,
  worldVehicle,
  onWorldVehicleChange,
  character,
  avatarConfig,
  discoveredInteractableIds,
  playerPosition,
  magnifierEnabled,
  observedOnkiMomentIds,
  onPlayerPositionChange,
  onInteractable,
  onOnkiObservation,
  onOnkiSoundCue,
  onVehicleAudioChange,
  onVehicleHorn,
  onRevealReady,
  onToggleMagnifier,
  cutsceneOverlayVisible,
  activeDialogueId,
  activeDialogueVersion,
  overlayDebugConfig,
}: WorldViewportProps & {
  overlayDebugConfig: OverlayDebugConfig;
  atmosphereClock: MutableRefObject<number>;
}) {
  const playerGroupRef = useRef<THREE.Group>(null);
  const orchardPickRef = useRef<OrchardPickFrame | null>(null);
  const orchardThanksRef = useRef(0);
  const orchardThankingRef = useRef(false);
  const [orchardThanking, setOrchardThanking] = useState(false);
  const orchardHelperRef = useRef<THREE.Group>(null);
  const orchardStartRef = useRef<Vector3Like | null>(null);
  const orchardRunRef = useRef(-1);
  const orchardFinishedRef = useRef(false);
  const orchardRemovedRef = useRef<OrchardRemovedFruit>(false);
  const [orchardAppleRemoved, setOrchardAppleRemoved] = useState<OrchardRemovedFruit>(false);
  const currentPositionRef = useRef(vec3(playerPosition));
  const [terrainController, setTerrainController] = useState<TerrainWorldRenderController | null>(
    null,
  );
  const terrainAuthority = terrain?.authority,
    terrainDescriptor = terrain?.descriptor,
    terrainOnRead = terrain?.onRead;
  useEffect(() => {
    if (!terrainAuthority || !terrainDescriptor) return;
    const controller = new TerrainWorldRenderController(terrainAuthority, terrainDescriptor);
    setTerrainController(controller);
    terrainOnRead?.(controller.read);
    return () => {
      terrainOnRead?.(null);
      controller.dispose();
    };
  }, [terrainAuthority, terrainDescriptor, terrainOnRead]);
  const terrainAvatar = useRef(
    createTerrainAvatar([playerPosition.x, playerPosition.y, playerPosition.z]),
  );
  const terrainInitialReady = useRef(false);
  const lastMapPoseAt = useRef(-1);
  const terrainLastTick = useRef(-1),
    terrainLastEmit = useRef(-1);
  const terrainHeading = useRef<CoordinateTuple>([0, 0, -1]);
  const terrainAim = useRef<THREE.Mesh>(null);
  const terrainTarget = useRef<CellCoord | null>(null);
  const terrainAimCache = useRef(new TerrainAimCache());
  const terrainGroundTarget = useRef<THREE.Vector3 | null>(null);
  const terrainRecall = useRef(false);
  const cameraFollowAnchor = useRef<FollowAnchor | null>(null);
  const walkingOrbit = useRef(initialWalkingCameraOrbit);
  const lastWalkingRotation = useRef(0);
  const canvas = useThree((state) => state.gl.domElement);
  const walkingOrbitEnabled = useRef(false);

  const movementTargetRef = useRef<THREE.Vector3 | null>(null);
  const pendingInteractionRef = useRef<WorldInteractable | null>(null);
  const footstepRef = useRef(initialFootstepState);
  const revealStartedRef = useRef<number | null>(null);
  const revealSoundPlayedRef = useRef(false);
  const revealDoneRef = useRef(false);
  const [waypoints, setWaypoints] = useState<string[]>([]);
  const [focusedInteractableId, setFocusedInteractableId] = useState<string | null>(null);
  const focusedInteractableRef = useRef<string | null>(null);
  const keyStateRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
    handbrake: false,
  });
  const interactionRequestedRef = useRef(false);
  const jumpRequestedRef = useRef(false);
  const jumpVelocityRef = useRef(0);
  const jumpHeightRef = useRef(0);
  const lastPersistedPositionRef = useRef<Vector3Like>(playerPosition);
  const lastPersistedAtRef = useRef(0);
  const [isKeyboardMoving, setIsKeyboardMoving] = useState(false);
  const selectedContextRef = useRef<string | null>(null);
  const contextCycleRequested = useRef(false);
  const [contextAlternatives, setContextAlternatives] = useState(false);
  const alternativesRef = useRef(false);
  const [nearbyInteractableId, setNearbyInteractableId] = useState<string | null>(null);
  const nodeMap = useMemo(
    () => new Map(scene.navigationNodes.map((node) => [node.id, node])),
    [scene.navigationNodes],
  );
  const vehicleActors = useMemo(() => scene.vehicleActors ?? [], [scene.vehicleActors]);
  const airplaneOccupied = !!airplaneFlight;
  const terrainObstacles = useMemo(() => {
    const catalog = new Map(assets.map((a) => [a.assetId, a]));
    const props = worldView.placements.flatMap((p) => {
      const asset = catalog.get(p.assetId);
      return asset
        ? placementColliderFootprints(asset, p).map((bounds) => ({
            bounds,
            groundY: p.pose.position[1],
          }))
        : [];
    });
    const trees = (worldView.plannedTerrain?.trees ?? []).map((t) => ({
      bounds: {
        minX: t.position[0] - 0.38,
        maxX: t.position[0] + 0.38,
        minZ: t.position[2] - 0.38,
        maxZ: t.position[2] + 0.38,
      },
      groundY: t.position[1],
    }));
    return [
      ...props,
      ...trees,
      ...(worldView.airplane && !airplaneOccupied
        ? [
            {
              bounds: airplaneFootprint(
                worldView.airplane.parking.position,
                worldView.airplane.parking.yaw,
              ),
              groundY: worldView.airplane.parking.position.y,
            },
          ]
        : []),
      ...(farmhouse ? [{ bounds: farmhouse.bounds, groundY: farmhouse.origin.y }] : []),
    ];
  }, [
    assets,
    worldView.placements,
    worldView.plannedTerrain?.trees,
    worldView.airplane,
    airplaneOccupied,
    farmhouse,
  ]);
  function vehicleGroundPose(vehicle: VehicleActorState): VolvoGroundPose {
    return {
      position: toVectorLike(vehicle.position),
      yaw: vehicle.rotationY,
      pitch: vehicle.terrainPitch ?? 0,
      roll: vehicle.terrainRoll ?? 0,
    };
  }
  function applyVehicleGround(vehicle: VehicleActorState, ground: VolvoGroundPose) {
    vehicle.position.set(ground.position.x, ground.position.y, ground.position.z);
    vehicle.rotationY = ground.yaw;
    vehicle.terrainPitch = ground.pitch;
    vehicle.terrainRoll = ground.roll;
  }

  const hasTrackInteractables = scene.interactables.some(
    (interactable) => interactable.interactionType === "track",
  );
  const [temporaryTraffic, setTemporaryTraffic] = useState<VehicleActorConfig | null>(null);
  const trafficVehicleRef = useRef<VehicleActorConfig | null>(null);
  const trafficCars = useRef<readonly LiveTrafficCar[]>([]);
  const trafficPedestrianYield = useRef(initialPedestrianTrafficYield);
  const trafficClaimed = useRef<string | null>(null);
  const trafficCandidate = useRef<LiveTrafficCar | null>(null);
  const [trafficNearbyId, setTrafficNearbyId] = useState<string | null>(null);
  const trafficNearbyIdRef = useRef<string | null>(null);
  const vehicleById = useMemo(
    () =>
      new Map(
        [...vehicleActors, ...(temporaryTraffic ? [temporaryTraffic] : [])].map((vehicle) => [
          vehicle.id,
          vehicle,
        ]),
      ),
    [vehicleActors, temporaryTraffic],
  );
  const vehicleByInteractableId = useMemo(
    () => new Map(vehicleActors.map((vehicle) => [vehicle.interactableId, vehicle])),
    [vehicleActors],
  );
  const vehicleStatesRef = useRef<Record<string, VehicleActorState>>(
    createVehicleStateMap(scene.vehicleActors),
  );
  const initialVehicleId = worldVehicle?.occupied
    ? (worldVehicle.vehicleId ?? scene.vehicleActors?.[0]?.id ?? null)
    : null;
  const [volvoTelemetry, setVolvoTelemetry] = useState({ gear: 1, rpm: 900, automatic: true });
  const lastVolvoHud = useRef(-Infinity);
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(initialVehicleId);
  const [tulipCuddleActive, setTulipCuddleActive] = useState(false);
  const activeVehicleIdRef = useRef<string | null>(initialVehicleId);
  const vehicleCameraYawRef = useRef(0);
  const nearbyInteractable =
    scene.interactables.find((item) => item.id === nearbyInteractableId) ?? null;
  const activeVehicle = activeVehicleId ? (vehicleById.get(activeVehicleId) ?? null) : null;
  const vehicleAudioChangeRef = useRef(onVehicleAudioChange);
  const trafficOccupiedCallback = useRef(onTrafficOccupiedChange);
  trafficOccupiedCallback.current = onTrafficOccupiedChange;
  useEffect(() => () => trafficOccupiedCallback.current?.(false), []);
  const activityFocusRef = useRef<Vector3Like | null>(null);
  const farmYawRef = useRef(0);
  const farmOccupied = !!farmVehicle?.session.occupied;
  const miningOccupied = !!miningPort?.drill.occupied;
  const animalPositions = useRef<readonly AnimalRenderView[]>([]);
  const lastMiningYaw = useRef(0);
  const miningKeys = useRef({ up: false, down: false, left: false, right: false });
  const miningKeyboard = useRef(new Set<string>());
  const previousMiningOccupied = useRef(miningOccupied);
  useLayoutEffect(() => {
    if (previousMiningOccupied.current && !miningOccupied) {
      currentPositionRef.current.copy(vec3(playerPosition));
      terrainAvatar.current = createTerrainAvatar([
        playerPosition.x,
        playerPosition.y,
        playerPosition.z,
      ]);
      lastPersistedPositionRef.current = playerPosition;
    }
    previousMiningOccupied.current = miningOccupied;
  }, [miningOccupied, playerPosition]);
  useLayoutEffect(() => {
    if (miningPort?.mode !== "drill" || miningInputPaused) {
      miningKeys.current = { up: false, down: false, left: false, right: false };
      miningKeyboard.current.clear();
    }
  }, [miningPort?.mode, miningInputPaused]);
  const flightPosition = rocketFlight?.position ?? airplaneFlight?.position;
  const flightOccupied = !!flightPosition;
  const whistleRun = useRef<
    | null
    | {
        kind: "car";
        id: string;
        path: readonly VolvoGroundPose[];
        elapsed: number;
        original: VolvoGroundPose;
        start: Vector3Like;
      }
    | { kind: "rocket"; parking: RocketParking; start: Vector3Like; highY: number; elapsed: number }
  >(null);
  const rocketMotion = useRef<Vector3Like | null>(null);
  const [rocketCalling, setRocketCalling] = useState(false);
  const previousFlightOccupied = useRef(flightOccupied);
  useLayoutEffect(() => {
    if (previousFlightOccupied.current !== flightOccupied) {
      // A ground command must never reappear after the flight input lease.
      terrainGroundTarget.current = null;
      movementTargetRef.current = null;
      pendingInteractionRef.current = null;
      setWaypoints([]);
      keyStateRef.current = { up: false, down: false, left: false, right: false, handbrake: false };
      interactionRequestedRef.current = false;
      jumpRequestedRef.current = false;
      contextCycleRequested.current = false;
      jumpHeightRef.current = 0;
      jumpVelocityRef.current = 0;
      setIsKeyboardMoving(false);
    }
    if (previousFlightOccupied.current && !flightOccupied) {
      currentPositionRef.current.copy(vec3(playerPosition));
      terrainAvatar.current = createTerrainAvatar([
        playerPosition.x,
        playerPosition.y,
        playerPosition.z,
      ]);
      lastPersistedPositionRef.current = playerPosition;
      lastPersistedAtRef.current = 0;
      movementTargetRef.current = null;
      pendingInteractionRef.current = null;
    }
    previousFlightOccupied.current = flightOccupied;
  }, [flightOccupied, playerPosition]);
  const previousFarmOccupied = useRef(farmOccupied);
  useLayoutEffect(() => {
    if (previousFarmOccupied.current !== farmOccupied) {
      // A route/held control belonging to the former owner must not resume.
      terrainGroundTarget.current = null;
      movementTargetRef.current = null;
      pendingInteractionRef.current = null;
      setWaypoints([]);
      keyStateRef.current = { up: false, down: false, left: false, right: false, handbrake: false };
      interactionRequestedRef.current = false;
      jumpRequestedRef.current = false;
      contextCycleRequested.current = false;
      jumpHeightRef.current = 0;
      jumpVelocityRef.current = 0;
      setIsKeyboardMoving(false);
    }
    if (previousFarmOccupied.current && !farmOccupied) {
      currentPositionRef.current.copy(vec3(playerPosition));
      terrainAvatar.current = createTerrainAvatar([
        playerPosition.x,
        playerPosition.y,
        playerPosition.z,
      ]);
      lastPersistedPositionRef.current = playerPosition;
      lastPersistedAtRef.current = 0;
      vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
    }
    previousFarmOccupied.current = farmOccupied;
  }, [farmOccupied, playerPosition]);
  const hideGenericLabels = isOverlayDebugSourceHidden(overlayDebugConfig, "generic");
  const hideStaticLabels = isOverlayDebugSourceHidden(overlayDebugConfig, "static");
  const hideNpcLabels = isOverlayDebugSourceHidden(overlayDebugConfig, "npc");
  const hideHud = isOverlayDebugSourceHidden(overlayDebugConfig, "hud");
  const hideMagnifierOverlay = isOverlayDebugSourceHidden(overlayDebugConfig, "magnifier");
  const hideVehicleHud = isOverlayDebugSourceHidden(overlayDebugConfig, "vehicle");
  const hideCutsceneOverlay = isOverlayDebugSourceHidden(overlayDebugConfig, "cutscene");
  const [overlayViewport, setOverlayViewport] = useState(() => getOverlayAuditViewport());
  const magnifierFocusTrack =
    magnifierEnabled && nearbyInteractable?.interactionType === "track" ? nearbyInteractable : null;
  const magnifierFocusPoint = magnifierFocusTrack
    ? new THREE.Vector3(
        magnifierFocusTrack.position.x,
        magnifierFocusTrack.trackSurface === "wall"
          ? (magnifierFocusTrack.position.y ?? 0.74)
          : magnifierFocusTrack.position.y + 0.08,
        magnifierFocusTrack.position.z,
      )
    : null;

  useEffect(() => {
    vehicleAudioChangeRef.current = onVehicleAudioChange;
  }, [onVehicleAudioChange]);

  useEffect(() => {
    if (
      worldView.currentRegionId !== "tulpanfarmen" ||
      activeDialogueId !== "tulip-sommarskuggan-fun"
    ) {
      setTulipCuddleActive(false);
      return;
    }

    setTulipCuddleActive(true);
    const timeoutId = window.setTimeout(() => {
      setTulipCuddleActive(false);
    }, 3000);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [activeDialogueId, activeDialogueVersion, worldView.currentRegionId]);

  useEffect(() => {
    if (!overlayDebugConfig.enabled) {
      return;
    }

    function syncOverlayViewport() {
      setOverlayViewport(getOverlayAuditViewport());
    }

    syncOverlayViewport();
    window.addEventListener("resize", syncOverlayViewport);
    window.visualViewport?.addEventListener("resize", syncOverlayViewport);

    return () => {
      window.removeEventListener("resize", syncOverlayViewport);
      window.visualViewport?.removeEventListener("resize", syncOverlayViewport);
    };
  }, [overlayDebugConfig.enabled]);

  const overlayCounts = useMemo<OverlayAuditCounts>(
    () => ({
      genericLabels: getVisibleGenericLabelCount({
        scene,
        interactables: scene.interactables,
        discoveredInteractableIds,
        focusedInteractableId,
        nearbyInteractable,
        magnifierEnabled,
        hidden: hideGenericLabels,
      }),
      staticStructureLabels: getVisibleStaticStructureLabelCount({
        scene,
        interactables: scene.interactables,
        focusedInteractableId,
        nearbyInteractableId,
        hidden: hideStaticLabels,
      }),
      npcLabels: getVisibleNpcLabelCount({
        scene,
        interactables: scene.interactables,
        focusedInteractableId,
        nearbyInteractableId,
        hidden: hideNpcLabels,
      }),
      bottomHud: scene.kind === "reveal" || hideHud ? 0 : 1,
      magnifierOverlay:
        magnifierEnabled && scene.kind === "farm" && !activeVehicleId && !hideMagnifierOverlay
          ? 1
          : 0,
      vehicleHud: activeVehicle && !hideVehicleHud ? 1 : 0,
      cutsceneOverlay: cutsceneOverlayVisible && !hideCutsceneOverlay ? 1 : 0,
    }),
    [
      activeVehicle,
      activeVehicleId,
      cutsceneOverlayVisible,
      discoveredInteractableIds,
      focusedInteractableId,
      hideCutsceneOverlay,
      hideGenericLabels,
      hideHud,
      hideMagnifierOverlay,
      hideNpcLabels,
      hideStaticLabels,
      hideVehicleHud,
      magnifierEnabled,
      nearbyInteractableId,
      nearbyInteractable,
      scene,
    ],
  );
  const overlayAuditSnapshot = useMemo<OverlayAuditSnapshot>(
    () => ({
      sceneId: scene.sceneId,
      viewport: overlayViewport,
      nearbyInteractable: nearbyInteractable?.id ?? null,
      focusedInteractable: focusedInteractableId,
      magnifierEnabled,
      activeVehicle: activeVehicle?.id ?? null,
      hiddenSources: overlayDebugConfig.hiddenSources,
      counts: overlayCounts,
    }),
    [
      activeVehicle,
      focusedInteractableId,
      magnifierEnabled,
      nearbyInteractable,
      overlayCounts,
      overlayDebugConfig.hiddenSources,
      overlayViewport,
      scene.sceneId,
    ],
  );
  const overlayAuditFingerprint = useMemo(
    () => JSON.stringify(overlayAuditSnapshot),
    [overlayAuditSnapshot],
  );

  useEffect(() => {
    if (!overlayDebugConfig.enabled) {
      return;
    }

    console.info("[overlay-audit]", overlayAuditSnapshot);
  }, [overlayAuditFingerprint, overlayAuditSnapshot, overlayDebugConfig.enabled]);

  function syncFootMovementState() {
    if (activeVehicleIdRef.current) {
      setIsKeyboardMoving(false);
      return;
    }

    setIsKeyboardMoving(
      keyStateRef.current.up ||
        keyStateRef.current.down ||
        keyStateRef.current.left ||
        keyStateRef.current.right,
    );
  }

  function syncActiveVehicleId(nextVehicleId: string | null) {
    activeVehicleIdRef.current = nextVehicleId;
    setActiveVehicleId(nextVehicleId);
  }

  function worldControlsPaused() {
    // The controller releases its live lease synchronously on exit, while this
    // renderer still has the old occupied pose until its commit/layout effect.
    // Keep walking/persistence paused over that gap (and on the way in).
    return (
      !!whistleRun.current ||
      // App and the R3F canvas commit independently. When flight releases its
      // live input lease, the canvas may still hold the old occupied pose;
      // never let that stale frame persist the boarding position on exit.
      flightOccupied ||
      farmOccupied ||
      !!farmVehicle?.readSession().occupied ||
      (isWorldControlsPaused?.() ?? controlsPaused)
    );
  }
  function whistleVehicleClear(p: Vector3Like, radius: number, exclude?: string) {
    return (
      Object.entries(vehicleStatesRef.current).every(
        ([id, v]) =>
          id === exclude || horizontalDistance(p, toVectorLike(v.position)) > radius + 2.6,
      ) &&
      trafficCars.current.every((v) => horizontalDistance(p, v.position) > radius + 2) &&
      animalPositions.current.every(
        (a) => horizontalDistance(p, a.position) > radius + animalSpeciesSpecs[a.species].radius,
      )
    );
  }
  function summon(target: WhistleTarget) {
    if (
      !terrainController ||
      !terrain ||
      !terrainAvatar.current.grounded ||
      worldControlsPaused() ||
      activeVehicleIdRef.current ||
      flightOccupied
    )
      return;
    const player = toVectorLike(currentPositionRef.current);
    const read = terrainController.read;
    const notice = (message: string) => terrain.onToolNotice(message);
    if (target === "car") {
      const id = worldVehicle?.vehicleId ?? "ow-volvo";
      const config = vehicleById.get(id),
        car = vehicleStatesRef.current[id];
      if (!config || !car) {
        notice("Ingen parkerad bil att vissla på.");
        return;
      }
      const old = vehicleGroundPose(car);
      if (horizontalDistance(player, old.position) < 5) {
        notice("Bilen står redan alldeles i närheten.");
        return;
      }
      const solve = (p: Vector3Like, yaw: number, previous: VolvoGroundPose) => {
        if (
          horizontalDistance(p, player) < 3.8 ||
          !whistleVehicleClear(p, 1.4, id) ||
          (worldView.rocketDock && horizontalDistance(p, worldView.rocketDock.dock.position) < 3.6)
        )
          return null;
        return sweepVolvoGround(
          read,
          previous,
          { position: p, yaw },
          terrainObstacles,
          (cell) => !!miningPort?.walkBlockedCell(cell, id),
          config.clearanceHeight,
          vehicleScale(id),
        );
      };
      for (const site of whistleSites(player)) {
        if (
          !boundsContains(scene.bounds, site.position) ||
          !whistleVehicleClear(site.position, 1.5, id)
        )
          continue;
        let origin = old;
        const local = horizontalDistance(old.position, player) <= 24;
        if (!local) {
          // Off-screen car travels to the edge of the loaded neighborhood; its entire visible arrival is supported and unobstructed.
          const dx = site.position.x - player.x,
            dz = site.position.z - player.z,
            len = Math.hypot(dx, dz);
          const entry = {
            x: site.position.x + (dx / len) * 5,
            y: site.position.y,
            z: site.position.z + (dz / len) * 5,
          };
          if (!boundsContains(scene.bounds, entry) || !whistleVehicleClear(entry, 1.5, id))
            continue;
          const ground = solveVolvoGround(
            read,
            { position: entry, yaw: site.yaw },
            entry.y,
            terrainObstacles,
            (cell) => !!miningPort?.walkBlockedCell(cell, id),
            config.clearanceHeight,
            vehicleScale(id),
          );
          if (!ground) continue;
          origin = ground;
        }
        const path = whistleCarRoute(origin, site.position, solve);
        if (!path) continue;
        whistleRun.current = { kind: "car", id, path, elapsed: 0, original: old, start: player };
        applyVehicleGround(car, path[0]!);
        notice("Vissel! Bilen kommer och parkerar i närheten.");
        break;
      }
    } else {
      const dock = worldView.rocketDock;
      if (!dock || !onParkRocket) return;
      if (horizontalDistance(dock.dock.position, player) < 5) {
        notice("Raketen står redan alldeles i närheten.");
        return;
      }
      for (const site of whistleSites(player)) {
        const p = site.position;
        if (!boundsContains(scene.bounds, p) || !whistleVehicleClear(p, 1.8)) continue;
        const exit = {
          x: p.x + Math.sin(site.yaw) * 2.5,
          y: p.y,
          z: p.z + Math.cos(site.yaw) * 2.5,
        };
        const b = { minX: p.x - 1.6, maxX: p.x + 1.6, minZ: p.z - 1.6, maxZ: p.z + 1.6 };
        if (
          !readyStandingSurface(read, exit) ||
          !flatTerrainFootprintSupported(read, b, Math.round(p.y), 6)
        )
          continue;
        if (
          terrainObstacles.some(
            (o) =>
              o.bounds.minX < b.maxX &&
              o.bounds.maxX > b.minX &&
              o.bounds.minZ < b.maxZ &&
              o.bounds.maxZ > b.minZ,
          )
        )
          continue;
        let blocked = false;
        for (let x = Math.floor(b.minX); x < Math.ceil(b.maxX); x++)
          for (let z = Math.floor(b.minZ); z < Math.ceil(b.maxZ); z++)
            for (let y = Math.round(p.y); y < Math.round(p.y) + 6; y++)
              if (miningPort?.walkBlockedCell([x, y, z], dock.dock.entityId)) blocked = true;
        if (blocked) continue;
        const start = dock.dock.position;
        let highY = Math.max(start.y, p.y) + 32;
        for (let i = 0; i <= 32; i++)
          highY = Math.max(
            highY,
            terrain.authority.surfaceHeight(
              Math.floor(start.x + ((p.x - start.x) * i) / 32),
              Math.floor(start.z + ((p.z - start.z) * i) / 32),
            ) + 32,
          );
        whistleRun.current = {
          kind: "rocket",
          parking: {
            position: { ...p, y: Math.round(p.y) },
            exitPosition: { ...exit, y: Math.round(exit.y) },
            yaw: site.yaw,
          },
          start,
          highY,
          elapsed: 0,
        };
        rocketMotion.current = start;
        setRocketCalling(true);
        notice("Vissel! Stjärnbärsraketen kommer ned och landar i närheten.");
        break;
      }
    }
    if (!whistleRun.current) {
      notice("Ingen säker plats att parkera här. Prova på en öppen yta.");
      return;
    }
    setWaypoints([]);
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    clearDirectionalControls();
    setIsKeyboardMoving(false);
  }
  function requestJump() {
    if (worldControlsPaused() || scene.kind === "reveal" || activeVehicleIdRef.current) {
      return;
    }

    if (terrain && !terrainAvatar.current.grounded) return;
    if (jumpHeightRef.current > 0.02 || jumpVelocityRef.current > 0.02) {
      return;
    }

    jumpRequestedRef.current = true;
  }

  function shiftGear(command: -1 | 1 | "automatic") {
    const id = activeVehicleIdRef.current;
    const current = id ? vehicleStatesRef.current[id] : undefined;
    if (!current || worldControlsPaused()) return;
    current.gearbox = shiftVolvoGear(current.gearbox ?? initialVolvoGearbox, command);
    setVolvoTelemetry({ ...current.gearbox, rpm: current.rpm ?? 900 });
    onUserGesture?.();
  }

  function vehicleScale(id: string) {
    return id === TRAFFIC_VEHICLE_ID ? TRAFFIC_SCALE : 1;
  }
  function enterVehicle(vehicle: VehicleActorConfig): boolean {
    if (whistleRun.current) return false;
    const vehicleState = vehicleStatesRef.current[vehicle.id];
    if (!vehicleState) {
      return false;
    }
    if (terrain) {
      const ground =
        terrainController &&
        solveVolvoGround(
          terrainController.read,
          vehicleGroundPose(vehicleState),
          vehicleState.position.y,
          terrainObstacles,
          (cell) => !!miningPort?.walkBlockedCell(cell, vehicle.id),
          vehicle.clearanceHeight,
          vehicleScale(vehicle.id),
        );
      if (!ground) return false;
      applyVehicleGround(vehicleState, ground);
    }

    setWaypoints([]);
    setFocusedInteractableId(null);
    setNearbyInteractableId(null);
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    jumpRequestedRef.current = false;
    jumpVelocityRef.current = 0;
    jumpHeightRef.current = 0;
    currentPositionRef.current.copy(vehicleState.position);
    lastPersistedPositionRef.current = toVectorLike(vehicleState.position);
    vehicleCameraYawRef.current = vehicleState.rotationY;
    vehicleState.gearbox = initialVolvoGearbox;
    vehicleState.rpm = 900;
    setVolvoTelemetry({ ...initialVolvoGearbox, rpm: 900 });
    syncActiveVehicleId(vehicle.id);
    setIsKeyboardMoving(false);
    if (vehicle.id === TRAFFIC_VEHICLE_ID) onTrafficOccupiedChange?.(true);
    else
      onWorldVehicleChange(toVectorLike(vehicleState.position), {
        position: toVectorLike(vehicleState.position),
        rotationY: vehicleState.rotationY,
        occupied: true,
        ...fleetVehicleId(vehicle.id),
      });
    vehicleAudioChangeRef.current?.({
      active: true,
      engineProfile: vehicle.engineProfile,
      speedNormalized: 0,
      throttleAmount: 0.12,
      slipAmount: 0,
      handbrake: false,
      reversing: false,
      brakeAmount: 0,
    });
    return true;
  }

  function exitVehicle(vehicle: VehicleActorConfig) {
    const vehicleState = vehicleStatesRef.current[vehicle.id];
    if (!vehicleState) {
      syncActiveVehicleId(null);
      return;
    }

    vehicleState.speed = 0;
    vehicleState.steerAngle = 0;
    vehicleState.velocity.set(0, 0, 0);
    vehicleState.bodyRoll = 0;
    vehicleState.driftAmount = 0;
    vehicleState.handbrakeAmount = 0;
    vehicleState.brakeLightAmount = 0;
    vehicleState.reverseLightAmount = 0;
    const exitPositionVector = vehicleState.position
      .clone()
      .add(applyYawToOffset(vehicle.exitOffset, vehicleState.rotationY));
    const terrainExit =
      terrain && terrainController
        ? findVolvoExit(
            terrainController.read,
            vehicleGroundPose(vehicleState),
            vehicle.exitOffset,
            (cell) => !!miningPort?.walkBlockedCell(cell),
            vehicleScale(vehicle.id),
          )
        : null;
    if (terrain && !terrainExit) return;
    const clampedExitPosition = clampPositionToBounds(
      terrainExit ?? toVectorLike(exitPositionVector),
      scene.bounds,
    );
    currentPositionRef.current.set(
      clampedExitPosition.x,
      clampedExitPosition.y,
      clampedExitPosition.z,
    );
    terrainAvatar.current = createTerrainAvatar([
      clampedExitPosition.x,
      clampedExitPosition.y,
      clampedExitPosition.z,
    ]);
    lastPersistedPositionRef.current = clampedExitPosition;
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    clearDirectionalControls();
    syncActiveVehicleId(null);
    if (vehicle.id === TRAFFIC_VEHICLE_ID) {
      onTrafficOccupiedChange?.(false);
      onPlayerPositionChange(scene.sceneId, clampedExitPosition);
    } else
      onWorldVehicleChange(clampedExitPosition, {
        position: toVectorLike(vehicleState.position),
        rotationY: vehicleState.rotationY,
        occupied: false,
        ...fleetVehicleId(vehicle.id),
      });
    vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
  }

  function parkedTraffic(): LiveTrafficCar | null {
    const v = trafficVehicleRef.current,
      state = vehicleStatesRef.current[TRAFFIC_VEHICLE_ID];
    return v && state && !activeVehicleIdRef.current
      ? {
          id: TRAFFIC_VEHICLE_ID,
          position: toVectorLike(state.position),
          yaw: state.rotationY,
          color: v.bodyColor,
          stopped: true,
        }
      : null;
  }
  function updateTrafficCandidate(car: LiveTrafficCar | null) {
    trafficCandidate.current = car;
    const parked = parkedTraffic(),
      p = toVectorLike(currentPositionRef.current);
    const near = canBoardTraffic(parked, p)
      ? parked.id
      : !trafficVehicleRef.current
        ? (car?.id ?? null)
        : null;
    if (trafficNearbyIdRef.current !== near) {
      trafficNearbyIdRef.current = near;
      setTrafficNearbyId(near);
    }
  }
  function boardTraffic(): boolean {
    if (
      !terrainController ||
      activeVehicleIdRef.current ||
      farmOccupied ||
      miningOccupied ||
      flightOccupied ||
      terrain?.tool ||
      worldControlsPaused() ||
      !terrainAvatar.current.grounded
    )
      return false;
    const position = toVectorLike(currentPositionRef.current),
      parked = parkedTraffic();
    if (canBoardTraffic(parked, position) && trafficVehicleRef.current)
      return enterVehicle(trafficVehicleRef.current);
    const candidate = trafficCandidate.current,
      base = vehicleActors[0];
    if (trafficVehicleRef.current || !base || !canBoardTraffic(candidate, position)) return false;
    const config = trafficVehicle(base, candidate);
    vehicleStatesRef.current[config.id] = createVehicleStateMap([config])[config.id]!;
    if (!enterVehicle(config)) {
      delete vehicleStatesRef.current[config.id];
      return false;
    }
    trafficClaimed.current = candidate.id;
    trafficVehicleRef.current = config;
    setTemporaryTraffic(config);
    updateTrafficCandidate(null);
    return true;
  }
  function handleSceneInteractable(interactable: WorldInteractable) {
    if (
      terrain &&
      (!terrainController ||
        !terrainAvatar.current.grounded ||
        Math.abs(interactable.position.y - currentPositionRef.current.y) > 1.4)
    )
      return;
    if (interactable.id === farmVehicle?.site.boardId && jumpHeightRef.current > 0.1) return;
    if (interactable.interactionType !== "vehicle") {
      onInteractable(interactable, toVectorLike(currentPositionRef.current));
      return;
    }

    const vehicle = vehicleByInteractableId.get(interactable.id);
    if (!vehicle) {
      onInteractable(interactable, toVectorLike(currentPositionRef.current));
      return;
    }

    if (activeVehicleIdRef.current === vehicle.id) {
      exitVehicle(vehicle);
      return;
    }

    enterVehicle(vehicle);
    onInteractable(interactable, toVectorLike(currentPositionRef.current));
  }

  function setDirectionalControl(
    direction: "up" | "down" | "left" | "right" | "handbrake",
    active: boolean,
  ) {
    keyStateRef.current[direction] = active;
    if (!activeVehicleIdRef.current) {
      syncFootMovementState();
    }
  }

  function clearDirectionalControls() {
    setDirectionalControl("up", false);
    setDirectionalControl("down", false);
    setDirectionalControl("left", false);
    setDirectionalControl("right", false);
    setDirectionalControl("handbrake", false);
  }

  // This component is keyed by sceneId in WorldViewport: the mount snapshot is
  // authoritative, while subsequent position updates must not reset movement.
  const initialSceneRef = useRef({
    playerPosition,
    scene,
    onPlayerPositionChange,
    initialVehicleId,
  });
  useEffect(() => {
    const { playerPosition, scene, onPlayerPositionChange, initialVehicleId } =
      initialSceneRef.current;
    const initialPosition = getSafeScenePosition(playerPosition, scene.bounds, scene.spawnPosition);
    currentPositionRef.current = vec3(initialPosition);
    terrainAvatar.current = createTerrainAvatar([
      initialPosition.x,
      initialPosition.y,
      initialPosition.z,
    ]);
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    vehicleStatesRef.current = createVehicleStateMap(scene.vehicleActors);
    activeVehicleIdRef.current = initialVehicleId;
    setActiveVehicleId(initialVehicleId);
    setWaypoints([]);
    setFocusedInteractableId(null);
    setNearbyInteractableId(null);
    focusedInteractableRef.current = null;
    revealDoneRef.current = false;
    revealSoundPlayedRef.current = false;
    vehicleCameraYawRef.current = 0;
    jumpRequestedRef.current = false;
    jumpVelocityRef.current = 0;
    jumpHeightRef.current = 0;
    lastPersistedPositionRef.current = initialPosition;
    lastPersistedAtRef.current = 0;
    revealStartedRef.current = scene.kind === "reveal" ? null : revealStartedRef.current;
    keyStateRef.current.handbrake = false;
    vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
    if (distanceBetweenPosition(initialPosition, playerPosition) > 0.001) {
      onPlayerPositionChange(scene.sceneId, initialPosition);
    }
  }, []);

  const cutsceneId = scene.cutscene?.id;
  useEffect(() => {
    revealStartedRef.current = null;
    revealSoundPlayedRef.current = false;
    revealDoneRef.current = false;
    if (cutsceneId) {
      keyStateRef.current = { up: false, down: false, left: false, right: false, handbrake: false };
      movementTargetRef.current = null;
      pendingInteractionRef.current = null;
      setWaypoints([]);
    }
  }, [cutsceneId]);

  useEffect(() => {
    return () => {
      vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
    };
  }, []);

  useLayoutEffect(() => {
    walkingOrbitEnabled.current =
      scene.kind !== "reveal" &&
      !worldControlsPaused() &&
      !activeVehicleIdRef.current &&
      !farmOccupied &&
      !miningOccupied &&
      !activityRuntime?.activeId &&
      !magnifierEnabled;
  });
  useEffect(
    () =>
      attachWalkingCameraInput(
        canvas,
        () => walkingOrbitEnabled.current,
        (yaw, tilt) => {
          walkingOrbit.current = rotateWalkingCamera(walkingOrbit.current, yaw, tilt);
        },
      ),
    [canvas],
  );

  const inputHandlersRef = useRef({
    requestJump,
    summon,
    shiftGear,
    setDirectionalControl,
    syncFootMovementState,
    onVehicleHorn,
    onUserGesture,
    onToggleMagnifier,
    kind: scene.kind,
    hasTrackInteractables,
    controlsPaused,
    worldControlsPaused,
    miningPort,
    miningInputPaused,
  });
  useLayoutEffect(() => {
    inputHandlersRef.current = {
      requestJump,
      summon,
      shiftGear,
      setDirectionalControl,
      syncFootMovementState,
      onVehicleHorn,
      onUserGesture,
      onToggleMagnifier,
      kind: scene.kind,
      hasTrackInteractables,
      controlsPaused,
      worldControlsPaused,
      miningPort,
      miningInputPaused,
    };
  });
  useLayoutEffect(() => {
    if (!onControlBridge) return;
    onControlBridge({
      getPlayerPosition: () => toVectorLike(currentPositionRef.current),
      whistle: (target) => inputHandlersRef.current.summon(target),
      direction: (direction, held) => {
        if (inputHandlersRef.current.miningPort?.mode === "drill") {
          if (!inputHandlersRef.current.miningInputPaused || !held)
            miningKeys.current[direction] = held;
          return;
        }
        if (!inputHandlersRef.current.worldControlsPaused() || !held) {
          inputHandlersRef.current.setDirectionalControl(direction, held);
          inputHandlersRef.current.syncFootMovementState();
        }
      },
      jump: () => inputHandlersRef.current.requestJump(),
      nextTarget: () => {
        if (!inputHandlersRef.current.worldControlsPaused()) contextCycleRequested.current = true;
      },
      interact: () => {
        if (!inputHandlersRef.current.worldControlsPaused()) interactionRequestedRef.current = true;
      },
    });
    return () => onControlBridge(null);
  }, [onControlBridge]);
  const contextPrompt =
    nearbyInteractable && !activeVehicleId && !farmOccupied && !activityRuntime?.activeId
      ? nearbyInteractable.prompt
      : trafficNearbyId &&
          !activeVehicleId &&
          !farmOccupied &&
          !activityRuntime?.activeId &&
          !terrain?.tool
        ? "Hoppa in i trafikbilen"
        : null;
  useLayoutEffect(() => {
    onContextPrompt?.(contextPrompt, contextAlternatives);
    return () => onContextPrompt?.(null);
  }, [onContextPrompt, contextPrompt, contextAlternatives]);
  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (
        inputHandlersRef.current.miningPort?.mode === "drill" &&
        !inputHandlersRef.current.miningInputPaused &&
        !event.altKey &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        const direction =
          key === "w" || key === "arrowup"
            ? "up"
            : key === "s" || key === "arrowdown"
              ? "down"
              : key === "a" || key === "arrowleft"
                ? "left"
                : key === "d" || key === "arrowright"
                  ? "right"
                  : null;
        if (direction) {
          event.preventDefault();
          miningKeyboard.current.add(key);
          return;
        }
      }
      if (
        inputHandlersRef.current.kind === "reveal" ||
        inputHandlersRef.current.worldControlsPaused()
      )
        return;
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName) ||
            (event.target.tagName === "BUTTON" && (key === " " || key === "enter"))))
      )
        return;

      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          "e",
          "enter",
          "f",
          " ",
          "h",
        ].includes(key) &&
        !event.repeat
      )
        inputHandlersRef.current.onUserGesture?.();
      if (walkingOrbitEnabled.current && ["i", "j", "k", "l"].includes(key)) {
        event.preventDefault();
        walkingOrbit.current = rotateWalkingCamera(
          walkingOrbit.current,
          key === "j" ? 0.12 : key === "l" ? -0.12 : 0,
          key === "i" ? 0.08 : key === "k" ? -0.08 : 0,
        );
        return;
      }

      if (key === "arrowup" || key === "w") {
        event.preventDefault();
        inputHandlersRef.current.setDirectionalControl("up", true);
        inputHandlersRef.current.syncFootMovementState();
        return;
      }

      if (key === "arrowdown" || key === "s") {
        event.preventDefault();
        inputHandlersRef.current.setDirectionalControl("down", true);
        inputHandlersRef.current.syncFootMovementState();
        return;
      }

      if (key === "arrowleft" || key === "a") {
        event.preventDefault();
        inputHandlersRef.current.setDirectionalControl("left", true);
        inputHandlersRef.current.syncFootMovementState();
        return;
      }

      if (key === "arrowright" || key === "d") {
        event.preventDefault();
        inputHandlersRef.current.setDirectionalControl("right", true);
        inputHandlersRef.current.syncFootMovementState();
        return;
      }

      if (key === "shift") {
        event.preventDefault();
        inputHandlersRef.current.setDirectionalControl("handbrake", true);
        return;
      }

      if (activeVehicleIdRef.current && !event.repeat && ["x", "z", "g"].includes(key)) {
        event.preventDefault();
        inputHandlersRef.current.shiftGear(key === "x" ? 1 : key === "z" ? -1 : "automatic");
        return;
      }

      if (key === "h" && activeVehicleIdRef.current && !event.repeat) {
        event.preventDefault();
        inputHandlersRef.current.onVehicleHorn?.();
        return;
      }

      if (key === " " && !event.repeat) {
        event.preventDefault();

        if (activeVehicleIdRef.current) {
          interactionRequestedRef.current = true;
        } else {
          inputHandlersRef.current.requestJump();
        }
        return;
      }

      if (key === "r" && !event.repeat) {
        terrainRecall.current = true;
        return;
      }
      if (key === "q" && !event.repeat) {
        event.preventDefault();
        contextCycleRequested.current = true;
        return;
      }

      if (key === "enter" || key === "e") {
        event.preventDefault();
        interactionRequestedRef.current = true;
        return;
      }

      if (
        key === "f" &&
        !event.repeat &&
        inputHandlersRef.current.kind === "farm" &&
        inputHandlersRef.current.hasTrackInteractables &&
        !activeVehicleIdRef.current
      ) {
        event.preventDefault();
        inputHandlersRef.current.onToggleMagnifier();
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      miningKeyboard.current.delete(key);

      if (key === "arrowup" || key === "w") {
        inputHandlersRef.current.setDirectionalControl("up", false);
      }

      if (key === "arrowdown" || key === "s") {
        inputHandlersRef.current.setDirectionalControl("down", false);
      }

      if (key === "arrowleft" || key === "a") {
        inputHandlersRef.current.setDirectionalControl("left", false);
      }

      if (key === "arrowright" || key === "d") {
        inputHandlersRef.current.setDirectionalControl("right", false);
      }

      if (key === "shift") {
        inputHandlersRef.current.setDirectionalControl("handbrake", false);
      }

      inputHandlersRef.current.syncFootMovementState();
    }

    function clearHeldKeys() {
      miningKeys.current = { up: false, down: false, left: false, right: false };
      miningKeyboard.current.clear();
      keyStateRef.current = {
        up: false,
        down: false,
        left: false,
        right: false,
        handbrake: false,
      };
      interactionRequestedRef.current = false;
      setIsKeyboardMoving(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", clearHeldKeys);
    document.addEventListener("visibilitychange", clearHeldKeys);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", clearHeldKeys);
      document.removeEventListener("visibilitychange", clearHeldKeys);
      clearHeldKeys();
    };
  }, []);
  useLayoutEffect(() => {
    if (scene.kind === "reveal" || controlsPaused) {
      keyStateRef.current = { up: false, down: false, left: false, right: false, handbrake: false };
      interactionRequestedRef.current = false;
      jumpRequestedRef.current = false;
      contextCycleRequested.current = false;
      setIsKeyboardMoving(false);
    }
    if (farmOccupied || activityRuntime?.activeId || miningOccupied) {
      movementTargetRef.current = null;
      pendingInteractionRef.current = null;
      setWaypoints([]);
    }
  }, [scene.kind, controlsPaused, farmOccupied, activityRuntime?.activeId, miningOccupied]);

  function queueMovement(destinationNodeId: string, interaction?: WorldInteractable) {
    if (worldControlsPaused() || scene.kind === "reveal" || activeVehicleIdRef.current) {
      return;
    }

    terrainGroundTarget.current = null;
    const startNodeId = findNearestNodeId(
      scene.navigationNodes,
      toVectorLike(currentPositionRef.current),
    );
    const path = findShortestPath(scene.navigationNodes, startNodeId, destinationNodeId);
    const pathWithoutStart = path.nodeIds.slice(1);
    const reachedDestinationDirectly = startNodeId === destinationNodeId;

    if (pathWithoutStart.length === 0) {
      if (!reachedDestinationDirectly) return;
      const target = nodeMap.get(destinationNodeId);
      // A nearest graph node is not proof that the actor is actually there.
      // Walk the remaining local distance before entering a physical activity.
      if (
        target &&
        distanceBetweenPosition(toVectorLike(currentPositionRef.current), target.position) > 0.2
      ) {
        movementTargetRef.current = null;
        pendingInteractionRef.current = interaction ?? null;
        setWaypoints([destinationNodeId]);
        setFocusedInteractableId(interaction?.id ?? null);
      } else if (interaction) {
        handleSceneInteractable(interaction);
      }
      return;
    }

    movementTargetRef.current = null;
    pendingInteractionRef.current = interaction ?? null;
    setWaypoints(pathWithoutStart);
    setFocusedInteractableId(interaction?.id ?? null);
  }

  function handleGroundClick(position: Vector3Like) {
    if (worldControlsPaused() || scene.kind === "reveal" || activeVehicleIdRef.current) {
      return;
    }

    const clampedPosition = clampPositionToBounds(position, scene.bounds);
    const targetNodeId = findNearestNodeId(scene.navigationNodes, clampedPosition);
    pendingInteractionRef.current = null;
    setFocusedInteractableId(null);
    queueMovement(targetNodeId);
  }

  function handleTerrainPointer(event: ThreeEvent<MouseEvent>) {
    if (
      !terrainController ||
      !terrain ||
      activeVehicleIdRef.current ||
      event.nativeEvent.button !== 0 ||
      event.delta > 6
    )
      return;
    if (miningPort?.mode === "build-aim" && event.face) {
      event.stopPropagation();
      const cell = terrainCellFromFace(event.point.toArray(), event.face.normal.toArray());
      if (cell) {
        const p = currentPositionRef.current;
        const n = event.face.normal;
        miningPort.onTerrainTarget({
          origin: [p.x, p.y + 1.08, p.z],
          cell: [cell[0] + Math.round(n.x), cell[1] + Math.round(n.y), cell[2] + Math.round(n.z)],
          readyRevisions: terrainController.readyRevisions,
        });
      }
      return;
    }
    if (worldControlsPaused()) return;
    event.stopPropagation();
    if (terrain.tool && event.face) {
      if (terrain.pending) {
        terrain.onToolNotice("Vänta på att terrängen uppdateras…");
        return;
      }
      const target = terrainCellFromFace(event.point.toArray(), event.face.normal.toArray());
      if (
        target &&
        validDigTarget(
          terrainController.read,
          terrainAvatar.current.feet,
          target,
          terrain.authority,
          terrain.protectedCellIds,
          terrain.tool,
          miningPort?.handTargetAccess(terrainController.readyRevisions),
        )
      ) {
        terrainAimCache.current.clear();
        const feet = terrainAvatar.current.feet;
        terrain.onDig(
          [feet[0], feet[1] + 1.08, feet[2]],
          target,
          terrain.tool,
          terrainController.readyRevisions,
        );
      } else
        terrain.onToolNotice(
          "Vänsterklicka på jord med spaden eller sten med hackan. Gå närmare om du inte når.",
        );
      return;
    }
    const target = event.point.toArray();
    if (
      event.face &&
      event.face.normal.y > 0.5 &&
      avatarStandStatus(terrainController.read, target) === "safe"
    ) {
      terrainGroundTarget.current = event.point.clone();
      setWaypoints([]);
      pendingInteractionRef.current = null;
      movementTargetRef.current = null;
    }
  }
  function moveTerrain(x: number, z: number, delta: number) {
    if (!terrainController) return;
    const p = currentPositionRef.current;
    if (
      Math.hypot(
        p.x - terrainAvatar.current.feet[0],
        p.y - terrainAvatar.current.feet[1],
        p.z - terrainAvatar.current.feet[2],
      ) > 0.15
    )
      terrainAvatar.current = createTerrainAvatar([p.x, p.y, p.z]);
    if (x || z) {
      const d = Math.hypot(x, z);
      terrainHeading.current = [x / d, 0, z / d];
    }
    const before = terrainAvatar.current;
    const moved = advanceTerrainAvatar(
      (cell) => {
        const raw = terrainController.read(cell);
        // The construction envelope is intentionally solid for building/vehicles.
        // Walking has precise continuous walls and furniture below.
        return raw === TerrainMaterial.Air && miningPort?.walkBlockedCell(cell, farmhouseObstacleId)
          ? TerrainMaterial.Stone
          : raw;
      },
      terrainAvatar.current,
      { x, z, jump: jumpRequestedRef.current },
      delta,
    );
    jumpRequestedRef.current = false;
    const from = { x: before.feet[0], y: before.feet[1], z: before.feet[2] };
    const to = { x: moved.avatar.feet[0], y: moved.avatar.feet[1], z: moved.avatar.feet[2] };
    const parked = parkedTraffic();
    const trafficStep = pedestrianTrafficStep(
      trafficPedestrianYield.current,
      parked ? [...trafficCars.current, parked] : trafficCars.current,
      from,
      to,
      !!(x || z),
      delta,
    );
    trafficPedestrianYield.current = trafficStep.yield;
    terrainAvatar.current =
      farmhouseBlocksStep(farmhouse, from, to) ||
      orchardBlocksStep(
        activityRuntime?.world.targets.find((t) => t.id === orchardAppleId),
        from,
        to,
      ) ||
      trafficStep.blocked
        ? before
        : moved.avatar;
    if (terrainRecall.current) {
      terrainRecall.current = false;
      const recalled = recallTerrainAvatar(terrainController.read, terrainAvatar.current);
      if (recalled) terrainAvatar.current = recalled;
    }
    p.set(...terrainAvatar.current.feet);
  }

  useFrame(({ camera, clock }, delta) => {
    if (!playerGroupRef.current) {
      return;
    }
    const run = whistleRun.current;
    if (run && !controlsPaused && !document.hidden) {
      run.elapsed += Math.min(Math.max(0, delta), 0.12);
      if (run.kind === "car") {
        const state = vehicleStatesRef.current[run.id];
        const index = Math.min(run.path.length - 1, Math.floor(run.elapsed * 14));
        const p = run.path[index]!;
        if (!state || !whistleVehicleClear(p.position, 1.4, run.id)) {
          whistleRun.current = null;
          if (state)
            onWorldVehicleChange(toVectorLike(currentPositionRef.current), {
              position: toVectorLike(state.position),
              rotationY: state.rotationY,
              occupied: false,
              ...fleetVehicleId(run.id),
            });
          terrain?.onToolNotice("Bilen stannade tryggt när vägen blockerades.");
          return;
        }
        if (state) {
          applyVehicleGround(state, p);
          state.wheelSpin += delta * 5;
        }
        if (index === run.path.length - 1) {
          whistleRun.current = null;
          onWorldVehicleChange(toVectorLike(currentPositionRef.current), {
            position: p.position,
            rotationY: p.yaw,
            occupied: false,
            ...fleetVehicleId(run.id),
          });
          terrain?.onToolNotice("Bilen har kommit! Du kan gå fram och hoppa in.");
        }
      } else {
        const t = Math.min(1, run.elapsed / 5.5);
        rocketMotion.current = whistleRocketFrame(run.start, run.parking.position, t, run.highY);
        if (t === 1) {
          if (!whistleVehicleClear(run.parking.position, 1.8)) {
            whistleRun.current = null;
            rocketMotion.current = null;
            setRocketCalling(false);
            terrain?.onToolNotice(
              "Landningsplatsen blev blockerad. Raketen återvänder till sin tidigare plats.",
            );
            return;
          }
          onParkRocket?.(run.parking);
          whistleRun.current = null;
          setRocketCalling(false);
          terrain?.onToolNotice("Raketen har landat! Gå fram och stig ombord.");
        }
      }
    }
    const parked = parkedTraffic();
    if (
      parked &&
      distanceBetweenPosition(parked.position, toVectorLike(currentPositionRef.current)) > 10
    ) {
      delete vehicleStatesRef.current[TRAFFIC_VEHICLE_ID];
      trafficVehicleRef.current = null;
      trafficClaimed.current = null;
      setTemporaryTraffic(null);
    }

    if (terrain) {
      if (!terrainController) return;
      const p = currentPositionRef.current;
      const feet: CoordinateTuple = [p.x, p.y, p.z];
      if (clock.elapsedTime - terrainLastTick.current >= 0.1) {
        terrainLastTick.current = clock.elapsedTime;
        const flightGround = flightPosition
          ? ([
              flightPosition.x,
              terrain.authority.surfaceHeight(
                Math.floor(flightPosition.x),
                Math.floor(flightPosition.z),
              ),
              flightPosition.z,
            ] as const)
          : null;
        const focus = flightGround ?? miningPort?.focusOverride ?? feet;
        terrain.onNeedChunks(terrainController.requiredKeys(focus));
        terrainController.update(focus, terrain.subset, terrain.dirtyChunks, {
          complete: terrain.editedColumnsComplete,
          editedColumns: terrain.editedColumns,
          excludedBounds: terrain.excludedBounds,
        });
        if (miningPort)
          for (
            let x = Math.floor((focus[0] - 8) / CHUNK_SIZE);
            x <= Math.floor((focus[0] + 8) / CHUNK_SIZE);
            x++
          )
            for (
              let y = Math.floor((focus[1] - 8) / CHUNK_SIZE);
              y <= Math.floor((focus[1] + 8) / CHUNK_SIZE);
              y++
            )
              for (
                let z = Math.floor((focus[2] - 8) / CHUNK_SIZE);
                z <= Math.floor((focus[2] + 8) / CHUNK_SIZE);
                z++
              )
                terrainController.read([x * CHUNK_SIZE, y * CHUNK_SIZE, z * CHUNK_SIZE]);
      }
      if (miningPort) {
        const keyboard = miningKeyboard.current;
        const drive = miningDriveInput(
          {
            up: miningKeys.current.up || keyboard.has("w") || keyboard.has("arrowup"),
            down: miningKeys.current.down || keyboard.has("s") || keyboard.has("arrowdown"),
            left: miningKeys.current.left || keyboard.has("a") || keyboard.has("arrowleft"),
            right: miningKeys.current.right || keyboard.has("d") || keyboard.has("arrowright"),
          },
          miningPort.drill.heading,
          lastMiningYaw.current,
        );
        lastMiningYaw.current = drive.planarYaw;
        const input: DrillInput | null =
          miningPort.mode === "drill" && !miningInputPaused ? drive.input : null;
        const volumes: MiningObstacleVolume[] = [];
        const actorVolume = (
          entityId: string,
          p: Vector3Like,
          hx: number,
          hz: number,
          height: number,
          kind: MiningObstacleVolume["kind"],
        ) =>
          volumes.push({
            entityId,
            kind,
            min: [p.x - hx, p.y, p.z - hz],
            max: [p.x + hx, p.y + height, p.z + hz],
          });
        for (const [id, vehicle] of Object.entries(vehicleStatesRef.current)) {
          const c = Math.abs(Math.cos(vehicle.rotationY)),
            s = Math.abs(Math.sin(vehicle.rotationY));
          actorVolume(
            id,
            toVectorLike(vehicle.position),
            (VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s) * vehicleScale(id),
            (VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s) * vehicleScale(id),
            vehicleById.get(id)?.clearanceHeight ?? VOLVO_CLEARANCE_HEIGHT,
            "vehicle",
          );
        }
        if (worldView.rocketDock && !rocketFlight && !rocketCalling)
          actorVolume(
            worldView.rocketDock.dock.entityId,
            worldView.rocketDock.dock.position,
            1.25,
            1.25,
            3.8,
            "vehicle",
          );
        if (worldView.airplane && (!airplaneFlight || airplaneFlight.phase === "taxi")) {
          const p = airplaneFlight?.position ?? worldView.airplane.parking.position;
          const yaw = airplaneFlight?.yaw ?? worldView.airplane.parking.yaw;
          const b = airplaneFootprint(p, yaw);
          volumes.push({
            entityId: airplaneId,
            kind: "vehicle",
            min: [b.minX, p.y, b.minZ],
            max: [b.maxX, p.y + 1.8, b.maxZ],
          });
        }
        if (farmVehicle) {
          const farm = farmVehicle.readSession();
          for (const [id, pose, kind] of [
            [farmVehicle.site.vehicleId, farm.tractor, "tractor"],
            [farmVehicle.site.vehicleId + ".trailer", farm.delivery.trailer.pose, "trailer"],
          ] as const) {
            const b = farmFootprint(pose, kind);
            volumes.push({
              entityId: id,
              kind: "vehicle",
              min: [b.minX, pose.position.y, b.minZ],
              max: [b.maxX, pose.position.y + 3, b.maxZ],
            });
          }
        }
        // Workshop and furnished farmhouse are genuine scene volumes, so
        // new construction cannot overlap their walls or workbench.
        for (const target of activityRuntime?.world.targets ?? []) {
          if (target.id === orchardAppleId) {
            for (const [i, x] of orchardTreeX.entries()) {
              actorVolume(
                `${target.nodeId}.tree-${i}`,
                orchardWorld(target, { x, y: 0, z: 0 }),
                0.3,
                0.3,
                [6.2, 5.3, 4.2][i]!,
                "world",
              );
              // Reserve the narrow ladder's working footprint without closing
              // the entire orchard clearing to pedestrians or the approach.
              if (i === 0)
                actorVolume(
                  `${target.nodeId}.ladder-${i}`,
                  orchardWorld(target, {
                    x,
                    y: 0,
                    z: (orchardLadderBaseZ + orchardLadderTopZ) / 2,
                  }),
                  0.25,
                  0.25,
                  orchardLadderHeight,
                  "world",
                );
            }
            continue;
          }
          if (target.id !== "woodshop" || !target.reserved) continue;
          const b = target.reserved;
          volumes.push({
            entityId: target.nodeId,
            kind: "world",
            min: [b.minX, target.position.y, b.minZ],
            max: [b.maxX, target.position.y + 1.5, b.maxZ],
          });
        }
        if (farmhouse) {
          const b = farmhouse.bounds,
            p = farmhouse.origin;
          volumes.push({
            entityId: farmhouseObstacleId,
            kind: "world",
            min: [b.minX, p.y, b.minZ],
            max: [b.maxX, p.y + 2.7, b.maxZ],
          });
        }
        for (const animal of animalPositions.current) {
          const r = animalSpeciesSpecs[animal.species].radius;
          actorVolume(animal.id, animal.position, r, r, Math.max(0.7, r * 1.6), "actor");
        }
        miningPort.onFrame({
          dt: delta,
          feet,
          readyRevisions: terrainController.readyRevisions,
          input,
          dynamicObstacles: volumes,
        });
      }
      if (clock.elapsedTime - terrainLastEmit.current >= 0.2) {
        terrainLastEmit.current = clock.elapsedTime;
        const occupiedVehicle = activeVehicleIdRef.current
          ? vehicleStatesRef.current[activeVehicleIdRef.current]
          : null;
        const stand = avatarStandStatus(terrainController.read, feet);
        const vehicleSupported = occupiedVehicle
          ? !!solveVolvoGround(
              terrainController.read,
              vehicleGroundPose(occupiedVehicle),
              occupiedVehicle.position.y,
              terrainObstacles,
              (cell) =>
                !!miningPort?.walkBlockedCell(cell, activeVehicleIdRef.current ?? undefined),
              vehicleById.get(activeVehicleIdRef.current ?? "")?.clearanceHeight,
              vehicleScale(activeVehicleIdRef.current ?? ""),
            )
          : false;
        if (occupiedVehicle ? vehicleSupported : stand === "safe")
          terrainInitialReady.current = true;
        terrain.onReady(
          terrainInitialReady.current &&
            (airplaneFlight
              ? terrainController.status.drawable > 0
              : miningOccupied && miningPort
                ? typeof terrainController.read(
                    miningPort.drill.position.map(Math.floor) as [number, number, number],
                  ) === "number"
                : occupiedVehicle
                  ? vehicleSupported
                  : stand !== "unready"),
          terrain.subset?.journal.revision ?? -1,
          terrainController.status.drawable,
        );
      }
    }
    if (terrain && terrainController) {
      const feet = terrainAvatar.current.feet;
      const tool = terrain.tool;
      const revision = terrain.subset?.journal.revision ?? -1;
      const target =
        tool &&
        !terrain.pending &&
        revision >= 0 &&
        !activeVehicleIdRef.current &&
        !worldControlsPaused()
          ? terrainAimCache.current.get(
              clock.elapsedTime,
              tool,
              () =>
                aimedCell(
                  terrainController.read,
                  feet,
                  terrainHeading.current,
                  terrain.authority,
                  terrain.protectedCellIds,
                  tool,
                  miningPort?.handTargetAccess(terrainController.readyRevisions),
                ),
              false,
              revision,
            )
          : terrainAimCache.current.clear();
      terrainTarget.current = target;
      terrain.onToolTarget(!!target, revision, tool);
      if (terrainAim.current) {
        terrainAim.current.visible = !!target;
        if (target)
          terrainAim.current.position.set(target[0] + 0.5, target[1] + 0.5, target[2] + 0.5);
      }
    }
    const safeCurrentPosition = getSafeScenePosition(
      toVectorLike(currentPositionRef.current),
      scene.bounds,
      scene.spawnPosition,
    );
    currentPositionRef.current.set(
      safeCurrentPosition.x,
      safeCurrentPosition.y,
      safeCurrentPosition.z,
    );

    const beforeX = currentPositionRef.current.x,
      beforeZ = currentPositionRef.current.z;
    const wasOccupied = !!activeVehicleIdRef.current;
    if (
      !terrain &&
      jumpRequestedRef.current &&
      !controlsPaused &&
      scene.kind !== "reveal" &&
      !activeVehicleIdRef.current
    ) {
      jumpRequestedRef.current = false;
      jumpVelocityRef.current = 4.9;
    }

    if (!terrain && (jumpHeightRef.current > 0 || jumpVelocityRef.current !== 0)) {
      jumpVelocityRef.current -= delta * 13.8;
      jumpHeightRef.current = Math.max(0, jumpHeightRef.current + jumpVelocityRef.current * delta);

      if (jumpHeightRef.current === 0 && jumpVelocityRef.current < 0) {
        jumpVelocityRef.current = 0;
      }
    }

    if (scene.kind === "reveal" && scene.cutscene) {
      if (revealStartedRef.current === null) {
        revealStartedRef.current = clock.elapsedTime * 1000;
      }

      const elapsed = clock.elapsedTime * 1000 - revealStartedRef.current;
      const progress = Math.min(1, elapsed / scene.cutscene.durationMs);
      const easedProgress = smoothStep(progress);
      const cameraPosition = vec3(scene.cutscene.cameraStart)
        .lerp(vec3(scene.cutscene.cameraEnd), easedProgress)
        .add(
          new THREE.Vector3(
            Math.sin(progress * Math.PI * 2) * 0.16,
            Math.sin(progress * Math.PI) * 0.14,
            Math.cos(progress * Math.PI * 1.5) * 0.08,
          ),
        );
      const focusPoint = vec3(scene.cutscene.focusStart).lerp(
        vec3(scene.cutscene.focusEnd),
        easedProgress,
      );

      if (
        !revealSoundPlayedRef.current &&
        progress >= (scene.cutscene.soundTriggerProgress ?? 0.62)
      ) {
        revealSoundPlayedRef.current = true;
        onOnkiSoundCue("pig-reveal");
      }

      cameraFollowAnchor.current = null;
      camera.position.lerp(cameraPosition, scene.camera.lerp);
      camera.lookAt(focusPoint);
      // Camera moves independently. Never teleport the player for a reveal.

      if (progress >= 1 && !revealDoneRef.current) {
        revealDoneRef.current = true;
        onRevealReady();
      }
    } else if (!worldControlsPaused()) {
      const keyboardVector = vec3(
        rotateWalkingVector(
          {
            x: Number(keyStateRef.current.right) - Number(keyStateRef.current.left),
            y: 0,
            z: Number(keyStateRef.current.down) - Number(keyStateRef.current.up),
          },
          walkingOrbit.current.yaw,
        ),
      );
      const hasKeyboardInput = keyboardVector.lengthSq() > 0;

      if (activeVehicleIdRef.current) {
        const vehicle = vehicleById.get(activeVehicleIdRef.current) ?? trafficVehicleRef.current;
        const vehicleState = vehicle ? vehicleStatesRef.current[activeVehicleIdRef.current] : null;

        if (!vehicle || !vehicleState) {
          syncActiveVehicleId(null);
          vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
        } else {
          const beforeGround = vehicleGroundPose(vehicleState);
          const beforeState = {
            ...vehicleState,
            position: vehicleState.position.clone(),
            velocity: vehicleState.velocity.clone(),
          };
          let engineState = stepVehicle(
            vehicleState,
            vehicle,
            keyStateRef.current,
            scene.bounds,
            delta,
          );
          if (terrain) {
            const ground =
              terrainController &&
              sweepVolvoGround(
                terrainController.read,
                beforeGround,
                vehicleGroundPose(vehicleState),
                [
                  ...terrainObstacles,
                  ...trafficGroundObstacles(
                    trafficCars.current.filter((c) => c.id !== trafficClaimed.current),
                  ),
                ],
                (cell) => !!miningPort?.walkBlockedCell(cell, vehicle.id),
                vehicle.clearanceHeight,
                vehicleScale(vehicle.id),
              );
            if (ground) applyVehicleGround(vehicleState, ground);
            else {
              Object.assign(vehicleState, beforeState);
              vehicleState.velocity.set(0, 0, 0);
              vehicleState.speed = 0;
              vehicleState.rpm = 900;
              engineState = {
                ...inactiveVehicleEngineState,
                active: true,
                engineProfile: vehicle.engineProfile,
                brakeAmount: 1,
                gear: vehicleState.gearbox?.gear ?? 1,
                rpm: 900,
              };
            }
          }
          currentPositionRef.current.copy(vehicleState.position);
          playerGroupRef.current.position.copy(vehicleState.position);
          playerGroupRef.current.rotation.set(0, vehicleState.rotationY, 0);

          if (interactionRequestedRef.current) {
            interactionRequestedRef.current = false;
            exitVehicle(vehicle);
          } else {
            vehicleAudioChangeRef.current?.(engineState);
            if (clock.elapsedTime - lastVolvoHud.current > 0.14) {
              lastVolvoHud.current = clock.elapsedTime;
              const telemetry = {
                gear: vehicleState.gearbox?.gear ?? 1,
                automatic: vehicleState.gearbox?.automatic ?? true,
                rpm: Math.round((vehicleState.rpm ?? 900) / 50) * 50,
              };
              setVolvoTelemetry((old) =>
                old.gear === telemetry.gear &&
                old.automatic === telemetry.automatic &&
                old.rpm === telemetry.rpm
                  ? old
                  : telemetry,
              );
            }

            const currentPosition = toVectorLike(vehicleState.position);
            const movedSincePersist =
              distanceBetweenPosition(lastPersistedPositionRef.current, currentPosition) > 0.65;
            const enoughTimePassed = clock.elapsedTime - lastPersistedAtRef.current > 0.14;

            if (movedSincePersist && enoughTimePassed) {
              if (vehicle.id === TRAFFIC_VEHICLE_ID) {
                // A temporary traffic car never enters the parked-fleet save.
                // Resume as a walker at a positively supported nearby exit.
                const safe =
                  terrainController &&
                  findVolvoExit(
                    terrainController.read,
                    vehicleGroundPose(vehicleState),
                    vehicle.exitOffset,
                    (cell) => !!miningPort?.walkBlockedCell(cell),
                    TRAFFIC_SCALE,
                  );
                if (safe) onPlayerPositionChange(scene.sceneId, safe);
              } else
                onWorldVehicleChange(currentPosition, {
                  position: currentPosition,
                  rotationY: vehicleState.rotationY,
                  occupied: true,
                  ...fleetVehicleId(vehicle.id),
                });
              lastPersistedPositionRef.current = currentPosition;
              lastPersistedAtRef.current = clock.elapsedTime;
            }
          }
        }
      } else if (hasKeyboardInput) {
        if (waypoints.length > 0) {
          setWaypoints([]);
        }

        movementTargetRef.current = null;
        pendingInteractionRef.current = null;

        keyboardVector.normalize();
        terrainGroundTarget.current = null;
        if (terrain) moveTerrain(keyboardVector.x, keyboardVector.z, delta);
        else {
          const nextPosition = currentPositionRef.current
            .clone()
            .add(keyboardVector.multiplyScalar(delta * 4.8));
          const clampedPosition = clampPositionToBounds(toVectorLike(nextPosition), scene.bounds);
          currentPositionRef.current.set(clampedPosition.x, clampedPosition.y, clampedPosition.z);
        }
        faceGroupUpright(
          playerGroupRef.current,
          new THREE.Vector3(keyboardVector.x, 0, keyboardVector.z),
          Math.min(1, delta * 14),
        );
      } else if (terrain && terrainGroundTarget.current) {
        const dir = terrainGroundTarget.current.clone().sub(currentPositionRef.current).setY(0);
        if (dir.length() < 0.18) {
          terrainGroundTarget.current = null;
          moveTerrain(0, 0, delta);
        } else {
          dir.normalize();
          moveTerrain(dir.x, dir.z, delta);
          faceGroupUpright(playerGroupRef.current, dir, Math.min(1, delta * 10));
        }
      } else if (waypoints.length > 0) {
        const nextNode = nodeMap.get(waypoints[0]);
        if (nextNode) {
          if (!movementTargetRef.current) {
            movementTargetRef.current = vec3(nextNode.position);
          }

          const direction = movementTargetRef.current.clone().sub(currentPositionRef.current);
          const distance = terrain ? Math.hypot(direction.x, direction.z) : direction.length();

          if (distance <= (terrain ? 0.18 : 0.12) && (!terrain || Math.abs(direction.y) <= 1.2)) {
            if (!terrain) currentPositionRef.current.copy(movementTargetRef.current);
            const reached = toVectorLike(currentPositionRef.current);
            onPlayerPositionChange(scene.sceneId, reached);
            lastPersistedPositionRef.current = reached;
            lastPersistedAtRef.current = clock.elapsedTime;
            movementTargetRef.current = null;

            const remaining = waypoints.slice(1);
            setWaypoints(remaining);
            if (remaining.length === 0 && pendingInteractionRef.current) {
              const readyInteraction = pendingInteractionRef.current;
              pendingInteractionRef.current = null;
              handleSceneInteractable(readyInteraction);
            }
          } else {
            if (terrain) {
              direction.setY(0).normalize();
              moveTerrain(direction.x, direction.z, delta);
            } else {
              direction.normalize();
              currentPositionRef.current.add(direction.multiplyScalar(delta * 3.5));
            }
          }
        }

        const heading = movementTargetRef.current ?? vec3(scene.spawnPosition);
        faceGroupUpright(
          playerGroupRef.current,
          heading.clone().sub(currentPositionRef.current).setY(0),
          Math.min(1, delta * 10),
        );
      } else {
        if (terrain) moveTerrain(0, 0, delta);
        if (lastWalkingRotation.current !== walkingOrbit.current.revision) {
          const direction = rotateWalkingVector({ x: 0, y: 0, z: -1 }, walkingOrbit.current.yaw);
          faceGroupUpright(playerGroupRef.current, vec3(direction), 1);
          terrainHeading.current = [direction.x, 0, direction.z];
        }
      }
      lastWalkingRotation.current = walkingOrbit.current.revision;

      const currentFeet = toVectorLike(currentPositionRef.current);
      const reachable = activeVehicleIdRef.current
        ? []
        : scene.interactables
            .filter((item) =>
              terrain && terrainController && canReachInteraction
                ? canReachInteraction(terrainController.read, currentFeet, item)
                : findNearbyInteractable([item], currentFeet) !== null,
            )
            .sort(
              (a, b) =>
                distanceBetweenPosition(currentFeet, a.position) -
                  distanceBetweenPosition(currentFeet, b.position) || a.id.localeCompare(b.id),
            );
      let selected = reachable.findIndex((item) => item.id === selectedContextRef.current);
      if (contextCycleRequested.current) {
        contextCycleRequested.current = false;
        selected = (Math.max(0, selected) + 1) % Math.max(1, reachable.length);
        selectedContextRef.current = reachable[selected]?.id ?? null;
      } else if (selected < 0) {
        selected = 0;
        selectedContextRef.current = null;
      }
      const nearby = reachable[selected] ?? null;
      if (alternativesRef.current !== reachable.length > 1) {
        alternativesRef.current = reachable.length > 1;
        setContextAlternatives(alternativesRef.current);
      }
      const nextFocusedId = nearby?.id ?? null;

      if (focusedInteractableRef.current !== nextFocusedId) {
        focusedInteractableRef.current = nextFocusedId;
        setFocusedInteractableId(nextFocusedId);
        setNearbyInteractableId(nextFocusedId);
      }

      if (interactionRequestedRef.current) {
        interactionRequestedRef.current = false;

        if (terrain?.tool && terrainController && !activeVehicleIdRef.current) {
          if (terrain.pending) {
            terrainAimCache.current.clear();
            terrain.onToolNotice("Vänta på att terrängen uppdateras…");
            return;
          }
          const feet = terrainAvatar.current.feet;
          const selected = terrainTarget.current;
          const access = miningPort?.handTargetAccess(terrainController.readyRevisions);
          const target =
            selected &&
            validDigTarget(
              terrainController.read,
              feet,
              selected,
              terrain.authority,
              terrain.protectedCellIds,
              terrain.tool,
              access,
            )
              ? selected
              : aimedCell(
                  terrainController.read,
                  feet,
                  terrainHeading.current,
                  terrain.authority,
                  terrain.protectedCellIds,
                  terrain.tool,
                  access,
                );
          terrainAimCache.current.clear();
          if (target)
            terrain.onDig(
              [feet[0], feet[1] + 1.08, feet[2]],
              target,
              terrain.tool,
              terrainController.readyRevisions,
            );
          else terrain.onToolNotice("Ingen grävbar yta inom räckhåll.");
        } else if (nearby) {
          const positionSnapshot = toVectorLike(currentPositionRef.current);
          onPlayerPositionChange(scene.sceneId, positionSnapshot);
          lastPersistedPositionRef.current = positionSnapshot;
          lastPersistedAtRef.current = clock.elapsedTime;
          handleSceneInteractable(nearby);
        } else if (jumpHeightRef.current < 0.1) {
          if (boardTraffic()) return;
          const positionSnapshot = toVectorLike(currentPositionRef.current);
          if (tryStartNearestActivity?.(positionSnapshot, !!activeVehicleIdRef.current)) {
            onPlayerPositionChange(scene.sceneId, positionSnapshot);
            lastPersistedPositionRef.current = positionSnapshot;
            lastPersistedAtRef.current = clock.elapsedTime;
          }
        }
      }

      const currentPosition = toVectorLike(currentPositionRef.current);
      const movedSincePersist = terrain
        ? Math.hypot(
            currentPosition.x - lastPersistedPositionRef.current.x,
            currentPosition.y - lastPersistedPositionRef.current.y,
            currentPosition.z - lastPersistedPositionRef.current.z,
          ) > (terrainAvatar.current.grounded ? 0.08 : 0.45)
        : distanceBetweenPosition(lastPersistedPositionRef.current, currentPosition) > 0.45;
      const enoughTimePassed = clock.elapsedTime - lastPersistedAtRef.current > 0.2;

      if (
        !activeVehicleIdRef.current &&
        (terrain || hasKeyboardInput || waypoints.length > 0) &&
        movedSincePersist &&
        enoughTimePassed
      ) {
        onPlayerPositionChange(scene.sceneId, currentPosition);
        lastPersistedPositionRef.current = currentPosition;
        lastPersistedAtRef.current = clock.elapsedTime;
      }
    }

    if (
      terrain &&
      terrainController &&
      !flightOccupied &&
      onAcceptedMapPose &&
      clock.elapsedTime - lastMapPoseAt.current >= 0.3
    ) {
      lastMapPoseAt.current = clock.elapsedTime;
      const p =
          miningOccupied && miningPort
            ? {
                x: miningPort.drill.position[0],
                y: miningPort.drill.position[1],
                z: miningPort.drill.position[2],
              }
            : toVectorLike(currentPositionRef.current),
        x = Math.floor(p.x),
        z = Math.floor(p.z),
        nominal = terrain.authority.surfaceHeight(x, z);
      let surfaceY: number | null = null;
      if (
        terrain.editedColumnsComplete &&
        !terrain.editedColumns.has(`${Math.floor(x / CHUNK_SIZE)},${Math.floor(z / CHUNK_SIZE)}`)
      )
        surfaceY = nominal;
      else
        for (let y = nominal + 4; y >= nominal - 8; y--) {
          const a = terrainController.read([x, y - 1, z]),
            b = terrainController.read([x, y, z]);
          if (typeof a !== "number" || typeof b !== "number") break;
          if (a !== TerrainMaterial.Air && b === TerrainMaterial.Air) {
            surfaceY = y;
            break;
          }
        }
      const carId = activeVehicleIdRef.current,
        car = carId ? vehicleStatesRef.current[carId] : null;
      const region = worldView.regions.find(
        (r) => boundsContains(r.bounds, p) && Math.abs(p.y - r.origin.y) <= 3.5,
      );
      onAcceptedMapPose({
        position: p,
        surfaceY,
        movingMode: miningOccupied
          ? "drill"
          : activityRuntime?.activeId
            ? "activity"
            : car
              ? "vehicle"
              : farmOccupied
                ? "tractor"
                : "walk",
        yaw:
          car?.rotationY ?? (farmOccupied ? farmYawRef.current : playerGroupRef.current.rotation.y),
        read: terrainController.read,
        currentRegionId: region?.id ?? null,
      });
    }
    const horizontalDistance = Math.hypot(
      currentPositionRef.current.x - beforeX,
      currentPositionRef.current.z - beforeZ,
    );
    const step = advanceFootsteps(
      footstepRef.current,
      horizontalDistance,
      clock.elapsedTime,
      !controlsPaused &&
        scene.kind !== "reveal" &&
        !wasOccupied &&
        !activeVehicleIdRef.current &&
        jumpHeightRef.current === 0 &&
        (!terrain || terrainAvatar.current.grounded) &&
        horizontalDistance > 0,
    );
    footstepRef.current = step.state;
    if (step.emit) onFootstep?.(worldView.currentRegionId ? "grass" : "gravel");
    let orchardVisualPosition: Vector3Like | null = null;
    const orchardTarget = activityRuntime?.world.targets.find((t) => t.id === orchardAppleId);
    if (
      activityRuntime?.activeId === orchardAppleId &&
      activityRuntime.isInputOwner(orchardAppleId) &&
      orchardTarget
    ) {
      if (orchardRunRef.current !== activityRuntime.resetVersion) {
        orchardRunRef.current = activityRuntime.resetVersion;
        orchardThanksRef.current = 0;
        if (orchardThankingRef.current) {
          orchardThankingRef.current = false;
          setOrchardThanking(false);
        }
        orchardStartRef.current = null;
        orchardPickRef.current = null;
        orchardFinishedRef.current = false;
      }
      if (!orchardStartRef.current) {
        const standing = toVectorLike(currentPositionRef.current);
        if (
          !terrainController ||
          !terrainAvatar.current.grounded ||
          avatarStandStatus(terrainController.read, [standing.x, standing.y, standing.z]) !== "safe"
        )
          activityRuntime.onExit();
        else {
          const mode = activityRuntime.orchardMode ?? orchardPickMode(character.id);
          orchardStartRef.current =
            mode === "johan-help"
              ? orchardWorld(orchardTarget, { x: -0.88, y: 0, z: orchardApproachZ })
              : standing;
          orchardPickRef.current = orchardPickFrame(0, mode);
          orchardFinishedRef.current = false;
        }
      }
      if (orchardStartRef.current && orchardPickRef.current && !orchardFinishedRef.current) {
        const elapsed =
          orchardPickRef.current.elapsed +
          (typeof document !== "undefined" && document.hidden
            ? 0
            : Math.min(Math.max(0, delta), 0.12));
        const pick = orchardPickFrame(elapsed, orchardPickRef.current.mode);
        orchardPickRef.current = pick;
        const climb = orchardWorld(orchardTarget, { x: 0, y: pick.footY, z: pick.localZ });
        const start = orchardStartRef.current;
        orchardVisualPosition = {
          x: start.x + (climb.x - start.x) * pick.approachMix,
          y: start.y + (climb.y - start.y) * pick.approachMix,
          z: start.z + (climb.z - start.z) * pick.approachMix,
        };
        if (pick.mode === "johan-help") {
          orchardHelperRef.current?.position.copy(vec3(orchardVisualPosition));
          orchardHelperRef.current?.rotation.set(0, (orchardTarget.yaw ?? 0) + Math.PI, 0);
          orchardThanksRef.current = pick.thanks;
          const thanking = pick.thanks > 0.08;
          if (orchardThankingRef.current !== thanking) {
            orchardThankingRef.current = thanking;
            setOrchardThanking(thanking);
          }
          if (pick.thanks > 0)
            playerGroupRef.current.rotation.set(0, (orchardTarget.yaw ?? 0) - Math.PI / 2, 0);
        } else playerGroupRef.current.rotation.set(0, (orchardTarget.yaw ?? 0) + Math.PI, 0);
        const removed: OrchardRemovedFruit = pick.removed
          ? pick.mode === "low"
            ? "low"
            : "high"
          : false;
        if (orchardRemovedRef.current !== removed) {
          orchardRemovedRef.current = removed;
          setOrchardAppleRemoved(removed);
        }
        if (pick.done) {
          orchardFinishedRef.current = true;
          activityRuntime.onOrchardComplete?.(orchardRunRef.current);
        }
      }
    } else {
      orchardPickRef.current = null;
      orchardThanksRef.current = 0;
      if (orchardThankingRef.current) {
        orchardThankingRef.current = false;
        setOrchardThanking(false);
      }
      orchardStartRef.current = null;
      orchardRunRef.current = -1;
      orchardFinishedRef.current = false;
      if (orchardRemovedRef.current) {
        orchardRemovedRef.current = false;
        setOrchardAppleRemoved(false);
      }
    }
    const helping = orchardPickRef.current?.mode === "johan-help";
    const thanksOffset =
      helping && orchardTarget
        ? applyYawToOffset(
            { x: -0.1 * orchardThanksRef.current, y: 0, z: 0 },
            orchardTarget.yaw ?? 0,
          )
        : new THREE.Vector3();
    playerGroupRef.current.position.set(
      (helping
        ? currentPositionRef.current.x
        : (orchardVisualPosition?.x ?? currentPositionRef.current.x)) + thanksOffset.x,
      helping
        ? currentPositionRef.current.y
        : (orchardVisualPosition?.y ?? currentPositionRef.current.y + jumpHeightRef.current),
      (helping
        ? currentPositionRef.current.z
        : (orchardVisualPosition?.z ?? currentPositionRef.current.z)) + thanksOffset.z,
    );
    const firstPersonWalking =
      cameraPerspective === "first" &&
      !flightOccupied &&
      !activeVehicleIdRef.current &&
      !farmOccupied &&
      !miningOccupied &&
      !tulipCuddleActive &&
      !orchardVisualPosition &&
      !magnifierEnabled &&
      !activityFocusRef.current &&
      scene.kind !== "reveal";
    playerGroupRef.current.visible =
      !firstPersonWalking &&
      !flightOccupied &&
      !activeVehicleIdRef.current &&
      !farmOccupied &&
      !miningOccupied &&
      !tulipCuddleActive;

    const activeVehicleState = activeVehicleIdRef.current
      ? vehicleStatesRef.current[activeVehicleIdRef.current]
      : null;
    const activeVehicleCameraYaw = activeVehicleState
      ? (vehicleCameraYawRef.current = lerpAngle(
          vehicleCameraYawRef.current,
          getVehicleCameraYawTarget(activeVehicleState),
          Math.min(1, delta * 4.8),
        ))
      : null;
    const activityCameraTarget = miningPort?.focusOverride
      ? new THREE.Vector3(...miningPort.focusOverride)
      : activityFocusRef.current;
    const drillCameraTarget =
      miningOccupied && miningPort ? new THREE.Vector3(...miningPort.drill.position) : null;
    const cameraTarget =
      scene.kind === "reveal" && scene.cutscene
        ? vec3(scene.cutscene.focusEnd)
        : activeVehicleState
          ? activeVehicleState.position
          : drillCameraTarget
            ? drillCameraTarget
            : farmOccupied
              ? currentPositionRef.current
              : orchardVisualPosition && orchardTarget
                ? vec3(orchardTarget.position)
                : activityCameraTarget
                  ? vec3(activityCameraTarget)
                  : (magnifierFocusPoint ?? currentPositionRef.current);
    const safeCameraTarget = getSafeScenePosition(
      toVectorLike(cameraTarget),
      scene.bounds,
      scene.spawnPosition,
    );
    const zoomFactor =
      magnifierEnabled &&
      scene.kind === "farm" &&
      !activeVehicleState &&
      !farmOccupied &&
      !activityCameraTarget
        ? magnifierFocusTrack
          ? 0.5
          : 0.64
        : 1;
    const cameraOffset = activeVehicleState
      ? applyYawToOffset(
          {
            x: activeVehicleState.steerAngle * -1.2 - activeVehicleState.driftAmount * 0.9,
            y: 4.6 + activeVehicleState.handbrakeAmount * 0.14,
            z:
              8.9 +
              Math.min(Math.abs(activeVehicleState.speed), 4.8) * 0.42 +
              activeVehicleState.driftAmount * 0.95,
          },
          (activeVehicleCameraYaw ?? activeVehicleState.rotationY) + Math.PI,
        )
      : drillCameraTarget
        ? applyYawToOffset({ x: 0, y: 5.2, z: 9.2 }, lastMiningYaw.current + Math.PI)
        : farmOccupied
          ? applyYawToOffset({ x: 0, y: 6.1, z: 10.4 }, farmYawRef.current + Math.PI)
          : orchardVisualPosition && orchardTarget
            ? applyYawToOffset(
                orchardPickRef.current?.mode === "low"
                  ? { x: -2.6, y: 3.3, z: 6 }
                  : { x: 1.9, y: 4.7, z: 7.6 },
                orchardTarget.yaw ?? 0,
              )
            : vec3(
                walkingCameraOffset(
                  (terrain && !magnifierEnabled ? 6.8 : scene.camera.height) * zoomFactor,
                  (terrain && !magnifierEnabled ? 12.5 : scene.camera.distance) * zoomFactor,
                  activityCameraTarget || magnifierFocusPoint
                    ? initialWalkingCameraOrbit
                    : walkingOrbit.current,
                ),
              );
    const followTargetOffset = scene.camera.targetOffset ?? {
      x: 0,
      y: 0.55,
      z: -Math.max(4.8, scene.camera.distance * 0.72),
    };

    let cameraTerrainOccluded = false;
    const firstPersonRide =
      cameraPerspective === "first" &&
      (activeVehicleState || farmOccupied || drillCameraTarget || flightOccupied);
    if (firstPersonWalking || firstPersonRide) {
      // The first-person camera is at eye level (or just above the bonnet for
      // solid, low-poly vehicle bodies). The player model never blocks it.
      let anchorPosition = safeCameraTarget;
      let eye = new THREE.Vector3(0, 1.65 + jumpHeightRef.current, 0);
      let forward = vec3(
        rotateWalkingVector(
          {
            x: 0,
            y: -Math.sin(walkingOrbit.current.tilt),
            z: -Math.cos(walkingOrbit.current.tilt),
          },
          walkingOrbit.current.yaw,
        ),
      );
      if (rocketFlight) {
        anchorPosition = rocketFlight.position;
        eye = applyYawToOffset({ x: 0, y: 4.8, z: 2.2 }, rocketFlight.orbitAngle);
        forward = applyYawToOffset({ x: 0, y: -0.12, z: 1 }, rocketFlight.orbitAngle);
      } else if (airplaneFlight) {
        anchorPosition = airplaneFlight.position;
        eye = applyYawToOffset({ x: 0, y: 1.85, z: 0.65 }, airplaneFlight.yaw);
        forward = applyYawToOffset(
          { x: 0, y: Math.sin(airplaneFlight.pitch), z: 1 },
          airplaneFlight.yaw,
        );
      } else if (activeVehicleState) {
        const config = activeVehicleIdRef.current
          ? (vehicleById.get(activeVehicleIdRef.current) ?? trafficVehicleRef.current)
          : null;
        const height = config?.model === "scania-v8" ? 3.2 : 1.8;
        eye = applyYawToOffset({ x: 0, y: height, z: 1.6 }, activeVehicleState.rotationY);
        forward = applyYawToOffset({ x: 0, y: -0.08, z: 1 }, activeVehicleState.rotationY);
      } else if (farmOccupied) {
        eye = applyYawToOffset({ x: 0, y: 3.1, z: 1.35 }, farmYawRef.current);
        forward = applyYawToOffset({ x: 0, y: -0.12, z: 1 }, farmYawRef.current);
      } else if (drillCameraTarget && miningPort) {
        eye.set(0, 0.1, 0);
        forward.set(...miningPort.drill.heading).normalize();
      } else {
        const kind = character.avatarStyle;
        eye.y = (kind === "hen" ? 1.4 : kind === "trex" ? 2 : 1.65) + jumpHeightRef.current;
      }
      camera.position.copy(vec3(anchorPosition).add(eye));
      camera.lookAt(camera.position.clone().addScaledVector(forward, 10));
      // Switching perspective must never drag the camera through the avatar's
      // head or opaque vehicle geometry.
      cameraFollowAnchor.current = null;
      if (canvas.dataset.cameraPerspective !== "first") canvas.dataset.cameraPerspective = "first";
    } else if (rocketFlight) {
      if (canvas.dataset.cameraPerspective !== "third") canvas.dataset.cameraPerspective = "third";
      const target = vec3(rocketFlight.position);
      const anchor = { mode: "rocket", position: toVectorLike(target) };
      camera.position.copy(
        followCameraPosition(
          camera.position,
          cameraFollowAnchor.current,
          anchor,
          { x: 12, y: 14, z: 14 },
          0.13,
          delta,
        ),
      );
      cameraFollowAnchor.current = anchor;
      camera.lookAt(target.clone().add(new THREE.Vector3(0, -5, 0)));
    } else if (airplaneFlight) {
      if (canvas.dataset.cameraPerspective !== "third") canvas.dataset.cameraPerspective = "third";
      const target = vec3(airplaneFlight.position);
      const anchor = { mode: "airplane", position: toVectorLike(target) };
      const offset = applyYawToOffset({ x: 0, y: 5.2, z: -10.5 }, airplaneFlight.yaw);
      const wantedCamera = followCameraPosition(
        camera.position,
        cameraFollowAnchor.current,
        anchor,
        offset,
        0.2,
        delta,
      );
      // Preserve the published smooth camera and terrain boom sweep. Keep
      // low takeoff/taxi/landing framing above the known base surface even
      // during stream latency; nearby ready terrain also constrains the boom.
      const surfaceY = terrain?.authority.surfaceHeight(
        Math.floor(wantedCamera.x),
        Math.floor(wantedCamera.z),
      );
      const surfaceCamera =
        surfaceY !== undefined &&
        airplaneFlight.phase !== "airborne" &&
        wantedCamera.y < surfaceY + 1
          ? { ...wantedCamera, y: surfaceY + 1 }
          : wantedCamera;
      const nearTerrain =
        airplaneFlight.phase !== "airborne" ||
        (surfaceY !== undefined && surfaceCamera.y - surfaceY <= CHUNK_SIZE);
      const safeCamera =
        nearTerrain && terrainController
          ? constrainTerrainCamera(terrainController.read, airplaneFlight.position, surfaceCamera)
          : surfaceCamera;
      cameraTerrainOccluded = safeCamera !== wantedCamera;
      camera.position.copy(safeCamera);
      cameraFollowAnchor.current = anchor;
      camera.lookAt(target.clone().add(new THREE.Vector3(0, 1.3, 0)));
    } else if (scene.kind !== "reveal") {
      if (canvas.dataset.cameraPerspective !== "third") canvas.dataset.cameraPerspective = "third";
      const anchor = {
        mode: activeVehicleIdRef.current
          ? `vehicle:${activeVehicleIdRef.current}`
          : drillCameraTarget
            ? "drill"
            : farmOccupied
              ? "farm"
              : orchardVisualPosition && orchardTarget
                ? "orchard"
                : activityCameraTarget
                  ? "activity"
                  : magnifierFocusPoint
                    ? "magnifier"
                    : "walking",
        position: safeCameraTarget,
      };
      const wantedCamera = followCameraPosition(
        camera.position,
        cameraFollowAnchor.current,
        anchor,
        cameraOffset,
        scene.camera.lerp,
        delta,
      );
      const safeCamera =
        anchor.mode === "walking" && terrainController
          ? constrainTerrainCamera(terrainController.read, safeCameraTarget, wantedCamera)
          : wantedCamera;
      cameraTerrainOccluded = safeCamera !== wantedCamera;
      camera.position.copy(safeCamera);
      cameraFollowAnchor.current = anchor;
      if (activeVehicleState) {
        const lookAhead = vec3(safeCameraTarget).add(
          applyYawToOffset(
            {
              x: activeVehicleState.steerAngle * -0.75,
              y: 0.84 + activeVehicleState.handbrakeAmount * 0.16,
              z: 3.7 + activeVehicleState.driftAmount * 1.15,
            },
            activeVehicleCameraYaw ?? activeVehicleState.rotationY,
          ),
        );
        camera.lookAt(lookAhead);
      } else if (drillCameraTarget) {
        camera.lookAt(
          vec3(safeCameraTarget).add(
            applyYawToOffset({ x: 0, y: 1, z: 1.5 }, lastMiningYaw.current),
          ),
        );
      } else if (farmOccupied) {
        camera.lookAt(
          vec3(safeCameraTarget).add(
            applyYawToOffset({ x: 0, y: 1.0, z: 3.2 }, farmYawRef.current),
          ),
        );
      } else if (orchardVisualPosition && orchardTarget) {
        camera.lookAt(
          vec3(orchardTarget.position).add(
            new THREE.Vector3(0, orchardPickRef.current?.mode === "low" ? 1.8 : 2.7, 0),
          ),
        );
      } else if (activityCameraTarget) {
        camera.lookAt(vec3(activityCameraTarget));
      } else {
        const lookTarget = magnifierFocusPoint
          ? new THREE.Vector3(magnifierFocusPoint.x, magnifierFocusPoint.y, magnifierFocusPoint.z)
          : vec3(safeCameraTarget).add(
              vec3(
                rotateWalkingVector(
                  {
                    x: followTargetOffset.x,
                    y: terrain && !magnifierEnabled ? 1.65 : followTargetOffset.y,
                    z: terrain && !magnifierEnabled ? -9 : followTargetOffset.z,
                  },
                  walkingOrbit.current.yaw,
                ),
              ),
            );
        camera.lookAt(lookTarget);
      }
    }
    const occlusion = String(cameraTerrainOccluded);
    if (canvas.dataset.cameraTerrainOccluded !== occlusion)
      canvas.dataset.cameraTerrainOccluded = occlusion;
  });

  const vehicleActorsRendered = vehicleActors.map((vehicle) => {
    const state = vehicleStatesRef.current[vehicle.id];
    const interactable = scene.interactables.find((item) => item.id === vehicle.interactableId);

    if (!state || !interactable) {
      return null;
    }

    return (
      <Volvo240
        key={vehicle.id}
        vehicle={vehicle}
        state={state}
        occupied={activeVehicleId === vehicle.id}
        driverColor={avatarConfig.primaryColor}
        onClick={(event) => {
          event.stopPropagation();
          if (activeVehicleId === vehicle.id) {
            exitVehicle(vehicle);
            return;
          }

          if (!activeVehicleId) {
            queueMovement(interactable.navigationNodeId, interactable);
          }
        }}
      />
    );
  });

  const npcActors = scene.npcActors
    .filter(
      (npc) =>
        distanceBetweenPosition(npc.position, scene.cutscene?.focusEnd ?? playerPosition) < 52,
    )
    .map((npc) => {
      const interactable = scene.interactables.find((item) => item.npcId === npc.npcId);

      return (
        <group
          key={npc.npcId}
          position={[npc.position.x, npc.position.y, npc.position.z]}
          onClick={(event) => {
            event.stopPropagation();
            if (interactable) {
              queueMovement(interactable.navigationNodeId, interactable);
            }
          }}
          onPointerOver={() => setFocusedInteractableId(interactable?.id ?? null)}
          onPointerOut={() =>
            setFocusedInteractableId((current) => (current === interactable?.id ? null : current))
          }
        >
          <ActorFigure
            primaryColor={npc.primaryColor}
            characterId={npc.npcId}
            secondaryColor={npc.secondaryColor}
            isWalking={false}
            avatarStyle="human"
          />
          <WorldHtmlLabel
            hidden={
              hideNpcLabels ||
              !shouldShowNpcLabel(interactable?.id, focusedInteractableId, nearbyInteractableId)
            }
            position={[0, npc.bubbleOffsetY, 0]}
            className="world-chip"
          >
            {npc.displayName}
          </WorldHtmlLabel>
        </group>
      );
    });

  return (
    <>
      {terrain ? (
        <WorldAtmosphere
          clock={atmosphereClock}
          paused={!!atmospherePaused || scene.kind === "reveal"}
          onSeasonChange={onSeasonChange}
          onDayPhaseChange={onDayPhaseChange}
          onGameDayChange={onGameDayChange}
          onClockCheckpoint={onClockCheckpoint}
          onTerrainSeason={(season) => terrainController?.setSeasonVisual(season)}
          getFocus={() => flightPosition ?? toVectorLike(currentPositionRef.current)}
        />
      ) : (
        <>
          <color attach="background" args={[getSceneBaseColors(scene).sky]} />
          <hemisphereLight
            intensity={scene.kind === "reveal" ? 0.22 : 0.38}
            color={scene.kind === "reveal" ? "#dbe5ff" : "#fff5d8"}
            groundColor={getSceneBaseColors(scene).ground}
          />
          <ambientLight intensity={scene.ambientIntensity * 0.76} />
          <directionalLight
            castShadow
            intensity={scene.sunIntensity}
            shadow-camera-left={-42}
            shadow-camera-right={42}
            shadow-camera-top={42}
            shadow-camera-bottom={-42}
            position={[scene.sunPosition.x, scene.sunPosition.y, scene.sunPosition.z]}
            shadow-mapSize-width={1536}
            shadow-mapSize-height={1536}
            shadow-bias={-0.0004}
          />
        </>
      )}
      {terrain ? (
        terrainController && (
          <TerrainWorldLayer controller={terrainController} onClick={handleTerrainPointer} />
        )
      ) : (
        <GroundPlane
          scene={worldView.worldScene}
          onGroundClick={handleGroundClick}
          focusPosition={scene.cutscene?.focusEnd ?? toVectorLike(currentPositionRef.current)}
        />
      )}
      {terrain && (
        <mesh ref={terrainAim} visible={false} name="actual-tool-target">
          <boxGeometry args={[1.012, 1.012, 1.012]} />
          <meshBasicMaterial color="#fbe9a0" wireframe depthWrite={false} />
        </mesh>
      )}
      {miningPort && (
        <MiningWorldLayer
          port={miningPort}
          hideDrillModel={cameraPerspective === "first" && miningOccupied}
          focus={
            miningPort.focusOverride ?? [
              currentPositionRef.current.x,
              currentPositionRef.current.y,
              currentPositionRef.current.z,
            ]
          }
          onDrillInteraction={() => {
            const item = scene.interactables.find((i) => i.id === miningBoardId);
            if (item) queueMovement(item.navigationNodeId, item);
          }}
        />
      )}
      <OpenWorldScenery
        terrainVisualSupport={terrainController?.visualCoverage}
        terrainRead={terrainController?.read}
        worldView={worldView}
        assets={assets}
        discoveredInteractableIds={discoveredInteractableIds}
        magnifierEnabled={magnifierEnabled}
        focusPosition={
          flightPosition ?? scene.cutscene?.focusEnd ?? toVectorLike(currentPositionRef.current)
        }
        focusedInteractableId={focusedInteractableId}
        nearbyInteractableId={nearbyInteractableId}
        hideStaticLabels={hideStaticLabels}
        hideGenericLabels={hideGenericLabels}
        tulipCuddleActive={tulipCuddleActive}
        onInteractableClick={(interactable) =>
          queueMovement(interactable.navigationNodeId, interactable)
        }
      />
      {worldView.plannedTerrain && (
        <FarmLightingLayer
          view={worldView}
          house={farmhouse}
          coverage={terrainController?.visualCoverage}
          clock={atmosphereClock}
          getFocus={() => flightPosition ?? toVectorLike(currentPositionRef.current)}
        />
      )}
      {worldView.plannedTerrain?.scenicRailway && (
        <ScenicSteamRailway
          railway={worldView.plannedTerrain.scenicRailway}
          getFocus={() => flightPosition ?? toVectorLike(currentPositionRef.current)}
          paused={() => controlsPaused || !!isWorldControlsPaused?.() || flightOccupied}
          coverage={terrainController?.visualCoverage}
          editedColumns={terrain?.editedColumns}
          editedColumnsComplete={terrain?.editedColumnsComplete}
          onSound={onTrainSound}
        />
      )}
      {worldView.plannedTerrain && (
        <RoadTraffic
          view={worldView}
          getFocus={() => flightPosition ?? toVectorLike(currentPositionRef.current)}
          paused={() => controlsPaused || !!isWorldControlsPaused?.() || flightOccupied}
          onPassBy={onTrafficPassBy}
          read={terrainController?.read}
          coverage={terrainController?.visualCoverage}
          cars={trafficCars}
          claimed={trafficClaimed}
          walking={() =>
            !activeVehicleIdRef.current &&
            !farmOccupied &&
            !miningOccupied &&
            !flightOccupied &&
            !activityRuntime?.activeId
          }
          onCandidate={updateTrafficCandidate}
          parkedCar={parkedTraffic}
        />
      )}
      <OnkiActorEntity
        key={scene.cutscene?.id ?? worldView.currentRegionId ?? "road"}
        scene={scene}
        playerPositionRef={currentPositionRef}
        observedOnkiMomentIds={observedOnkiMomentIds}
        onOnkiObservation={onOnkiObservation}
        onOnkiSoundCue={onOnkiSoundCue}
      />
      {rocketFlight ? (
        <DockedRocket
          position={rocketFlight.position}
          yaw={rocketFlight.orbitAngle}
          onInteract={() => undefined}
          airborne={
            rocketFlight.phase === "cruise" ||
            rocketFlight.phase === "orbit" ||
            rocketFlight.phase === "return"
          }
        />
      ) : worldView.rocketDock ? (
        <DockedRocket
          position={worldView.rocketDock.dock.position}
          yaw={worldView.rocketDock.yaw}
          motion={rocketCalling ? rocketMotion : undefined}
          airborne={rocketCalling}
          onInteract={() => {
            if (whistleRun.current) return;
            const item = scene.interactables.find(
              (item) => item.id === worldView.rocketDock?.interactionId,
            );
            if (item) queueMovement(item.navigationNodeId, item);
          }}
        />
      ) : null}
      {worldView.airplane && (
        <>
          {terrainController?.visualCoverage.supports([
            worldView.airplane.strip.position.x,
            worldView.airplane.strip.position.y,
            worldView.airplane.strip.position.z,
          ]) && <GrassAirstrip strip={worldView.airplane.strip} />}
          {(airplaneFlight ||
            terrainController?.visualCoverage.supports([
              worldView.airplane.parking.position.x,
              worldView.airplane.parking.position.y,
              worldView.airplane.parking.position.z,
            ])) && (
            <AirplaneActor
              parking={worldView.airplane.parking}
              flight={airplaneFlight ?? undefined}
              onInteract={() => {
                if (!flightOccupied) {
                  const item = scene.interactables.find(
                    (i) => i.id === worldView.airplane?.interactionId,
                  );
                  if (item) queueMovement(item.navigationNodeId, item);
                }
              }}
            />
          )}
        </>
      )}
      {activityRuntime ? (
        <WorldActivities
          orchardAppleRemoved={orchardAppleRemoved}
          {...activityRuntime}
          farmhouse={farmhouse}
          spaCharacterId={character.id}
          spaOutfit={avatarConfig.outfit}
          getPlayerPosition={() => ({
            ...toVectorLike(currentPositionRef.current),
            y: currentPositionRef.current.y + jumpHeightRef.current,
          })}
          isVehicleOccupied={() => !!activeVehicleIdRef.current || farmOccupied}
          onApproach={(nodeId) => queueMovement(nodeId)}
          onStart={(id, position, occupied, asksJohan) => {
            if (!activityRuntime.onStart(id, position, occupied, asksJohan)) return false;
            onPlayerPositionChange(scene.sceneId, toVectorLike(currentPositionRef.current));
            return true;
          }}
          focusRef={activityFocusRef}
        />
      ) : null}
      {farmVehicle ? (
        <FarmVehicleLayer
          {...farmVehicle}
          focusPosition={toVectorLike(currentPositionRef.current)}
          interaction={scene.interactables.find((item) => item.id === farmVehicle.site.boardId)}
          onInteractableClick={(item) => queueMovement(item.navigationNodeId, item)}
          onLocalPose={(position, yaw, engine) => {
            currentPositionRef.current.copy(vec3(position));
            farmYawRef.current = yaw;
            playerGroupRef.current?.rotation.set(0, yaw, 0);
            vehicleAudioChangeRef.current?.(engine ?? inactiveVehicleEngineState);
          }}
        />
      ) : null}
      {petCompanion &&
      (scene.kind === "farm" || scene.kind === "overworld") &&
      !activeVehicleId &&
      !farmOccupied &&
      !flightOccupied &&
      !miningOccupied &&
      !activityRuntime?.activeId ? (
        <PetCompanionActor
          key={petCompanion.species}
          pet={petCompanion}
          paused={() => worldControlsPaused()}
          getPlayer={() => ({
            position: toVectorLike(currentPositionRef.current),
            yaw: playerGroupRef.current?.rotation.y ?? 0,
          })}
          ground={{
            canStep: (from, to) => !farmhouseBlocksStep(farmhouse, from, to),
            ground: (x, z, referenceY) => {
              const radius = petRadius(petCompanion.species);
              const y = terrain
                ? terrainController
                  ? petTerrainGround(
                      terrainController.read,
                      (cell) => !!miningPort?.walkBlockedCell(cell, farmhouseObstacleId),
                      petCompanion.species,
                      x,
                      z,
                      referenceY,
                    )
                  : null
                : 0;
              if (y === null || !boundsContains(scene.bounds, { x, y, z })) return null;
              if (
                terrainObstacles.some(
                  (o) =>
                    o.bounds !== farmhouse?.bounds &&
                    Math.abs(o.groundY - y) < 1.5 &&
                    x + radius > o.bounds.minX &&
                    x - radius < o.bounds.maxX &&
                    z + radius > o.bounds.minZ &&
                    z - radius < o.bounds.maxZ,
                )
              )
                return null;
              if (
                Object.values(vehicleStatesRef.current).some(
                  (v) =>
                    Math.abs(v.position.y - y) < 2 &&
                    Math.hypot(v.position.x - x, v.position.z - z) < 2.9 + radius,
                )
              )
                return null;
              if (farmhouse) {
                const local = farmhouseLocal(farmhouse, { x, y, z });
                if (
                  Math.abs(local.y) < 1.5 &&
                  farmhouseObstacles.some(
                    (o) =>
                      Math.abs(local.x - o.x) < o.width / 2 + radius &&
                      Math.abs(local.z - o.z) < o.depth / 2 + radius,
                  )
                )
                  return null;
              }
              return y;
            },
          }}
        />
      ) : null}
      {animalPlan ? (
        <WorldAnimals
          plan={animalPlan}
          getFocus={() =>
            flightOccupied
              ? {
                  x: flightPosition.x,
                  y:
                    terrain?.authority.surfaceHeight(
                      Math.floor(flightPosition.x),
                      Math.floor(flightPosition.z),
                    ) ?? flightPosition.y,
                  z: flightPosition.z,
                }
              : miningPort?.focusOverride
                ? {
                    x: miningPort.focusOverride[0],
                    y: miningPort.focusOverride[1],
                    z: miningPort.focusOverride[2],
                  }
                : toVectorLike(currentPositionRef.current)
          }
          getAvoidances={() => [
            { position: toVectorLike(currentPositionRef.current), radius: 0.6 },
            ...Object.values(vehicleStatesRef.current).map((vehicle) => ({
              position: toVectorLike(vehicle.position),
              radius: 3,
            })),
          ]}
          onPopulation={onAnimalPopulation}
          onCall={onAnimalCall}
          callsPaused={() => controlsPaused || !!isWorldControlsPaused?.()}
          onPositions={(views) => {
            animalPositions.current = views;
          }}
        />
      ) : null}
      {vehicleActorsRendered}
      {temporaryTraffic && vehicleStatesRef.current[TRAFFIC_VEHICLE_ID] ? (
        <DrivenTrafficCar
          state={vehicleStatesRef.current[TRAFFIC_VEHICLE_ID]!}
          color={temporaryTraffic.bodyColor}
        />
      ) : null}
      {npcActors}
      <InteractiveLabels
        scene={scene}
        interactables={scene.interactables}
        focusedInteractableId={focusedInteractableId}
        nearbyInteractable={nearbyInteractable}
        magnifierEnabled={magnifierEnabled}
        activeVehicleLabel={activeVehicle?.label ?? null}
        onJump={requestJump}
        hideGenericLabels={hideGenericLabels}
        hideHud={hideHud || !!onControlBridge || farmOccupied || !!activityRuntime?.activeId}
      />
      {activeVehicle && !hideVehicleHud ? (
        <ScreenSpaceHtml>
          {renderVehicleHud ? (
            renderVehicleHud({
              label: activeVehicle.label,
              setControl: (direction, active) => {
                if (!worldControlsPaused() || !active) setDirectionalControl(direction, active);
              },
              onHorn: onVehicleHorn,
              onExit: () => exitVehicle(activeVehicle),
              speed: vehicleStatesRef.current[activeVehicle.id]?.speed,
              ...volvoTelemetry,
              onShift: shiftGear,
            })
          ) : (
            <div className="vehicle-hud">
              <div className="world-chip world-hud-card">
                {`${activeVehicle.label}: WASD eller pilar styr, Shift eller Sladda drar handbromsen, H eller Tuta later hornet och Enter hoppar ur igen.`}
              </div>
              <div className="vehicle-controls">
                <button
                  type="button"
                  className="world-tool-button"
                  onPointerDown={() => setDirectionalControl("left", true)}
                  onPointerUp={() => setDirectionalControl("left", false)}
                  onPointerLeave={() => setDirectionalControl("left", false)}
                  onPointerCancel={() => setDirectionalControl("left", false)}
                >
                  Vanster
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onPointerDown={() => setDirectionalControl("up", true)}
                  onPointerUp={() => setDirectionalControl("up", false)}
                  onPointerLeave={() => setDirectionalControl("up", false)}
                  onPointerCancel={() => setDirectionalControl("up", false)}
                >
                  Gasa
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onPointerDown={() => setDirectionalControl("right", true)}
                  onPointerUp={() => setDirectionalControl("right", false)}
                  onPointerLeave={() => setDirectionalControl("right", false)}
                  onPointerCancel={() => setDirectionalControl("right", false)}
                >
                  Hoger
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onPointerDown={() => setDirectionalControl("down", true)}
                  onPointerUp={() => setDirectionalControl("down", false)}
                  onPointerLeave={() => setDirectionalControl("down", false)}
                  onPointerCancel={() => setDirectionalControl("down", false)}
                >
                  Backa
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onPointerDown={() => setDirectionalControl("handbrake", true)}
                  onPointerUp={() => setDirectionalControl("handbrake", false)}
                  onPointerLeave={() => setDirectionalControl("handbrake", false)}
                  onPointerCancel={() => setDirectionalControl("handbrake", false)}
                >
                  Sladda
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onClick={() => onVehicleHorn?.()}
                >
                  Tuta
                </button>
                <button
                  type="button"
                  className="world-tool-button"
                  onClick={() => exitVehicle(activeVehicle)}
                >
                  Hoppa ur
                </button>
              </div>
            </div>
          )}
        </ScreenSpaceHtml>
      ) : null}
      {magnifierEnabled && scene.kind === "farm" && !activeVehicleId && !hideMagnifierOverlay ? (
        <MagnifierFocusOverlay focusTrack={magnifierFocusTrack} />
      ) : null}
      {overlayDebugConfig.enabled ? <OverlayAuditPanel snapshot={overlayAuditSnapshot} /> : null}
      {tulipCuddleActive ? (
        <TulipCuddleMoment avatarConfig={avatarConfig} character={character} />
      ) : null}
      {orchardThanking && activityRuntime?.activeId === orchardAppleId ? (
        <WorldHtmlLabel
          className="world-activity-marker"
          position={[playerPosition.x, playerPosition.y + 3.1, playerPosition.z]}
        >
          <span className="world-chip">♥ Tack Johan! Puss på kinden.</span>
        </WorldHtmlLabel>
      ) : null}
      {activityRuntime?.activeId === orchardAppleId &&
      activityRuntime.orchardMode === "johan-help" ? (
        <group
          ref={orchardHelperRef}
          position={[playerPosition.x, playerPosition.y, playerPosition.z]}
        >
          <ActorFigure
            characterId="johan"
            primaryColor="#435d64"
            secondaryColor="#34484b"
            avatarStyle="human"
            isWalking={false}
            outfit="work"
            orchardPickRef={orchardPickRef}
          />
        </group>
      ) : null}
      <group ref={playerGroupRef} position={[playerPosition.x, playerPosition.y, playerPosition.z]}>
        <ActorFigure
          primaryColor={avatarConfig.primaryColor}
          characterId={character.id}
          secondaryColor={avatarConfig.secondaryColor}
          isWalking={waypoints.length > 0 || isKeyboardMoving}
          avatarStyle={character.avatarStyle}
          outfit={avatarConfig.outfit}
          jumpAmountRef={jumpHeightRef}
          orchardPickRef={
            activityRuntime?.orchardMode === "johan-help" ? undefined : orchardPickRef
          }
          orchardThanksRef={orchardThanksRef}
          hairStyle={
            character.id === "hamna"
              ? "hamnaLong"
              : character.id === "jennie"
                ? "sweptLong"
                : "default"
          }
          eyeStyle={character.id === "hamna" ? "rainbow" : "default"}
          foreheadStar={character.id === "hamna"}
          scale={avatarConfig.scale}
        />
      </group>
    </>
  );
}

function fleetVehicleId(id: string): { vehicleId?: import("../../domain/model").RoadFleetId } {
  return id === "ow-volvo-amazon" || id === "ow-cadillac-eldorado" || id === "ow-scania-v8"
    ? { vehicleId: id }
    : {};
}
