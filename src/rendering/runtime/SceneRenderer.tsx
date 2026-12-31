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
import { aimedCell } from "./TerrainExcavationScene";
import {
  advanceTerrainAvatar,
  createTerrainAvatar,
  avatarStandStatus,
  recallTerrainAvatar,
  terrainCellFromFace,
} from "../../domain/world/terrainCollision";
import { terrainVisualAtmosphere } from "../scenery/terrain/terrainVisualAtmosphere";
import { CHUNK_SIZE, TerrainMaterial, type CellCoord } from "../../domain/terrain";
import type { CoordinateTuple } from "../../domain/world/types";
import { WorldActivities } from "./WorldActivities";
import { FarmVehicleLayer } from "./FarmVehicleLayer";
import { advanceFootsteps, initialFootstepState } from "../simulation/footsteps";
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
import { useFrame, type ThreeEvent } from "@react-three/fiber";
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
  activityRuntime,
  tryStartNearestActivity,
  farmVehicle,
  onAnimalPopulation,
  controlsPaused,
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
}) {
  const playerGroupRef = useRef<THREE.Group>(null);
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
  const terrainFace = useRef<CellCoord | null>(null);
  const terrainAim = useRef<THREE.Mesh>(null);
  const terrainTarget = useRef<CellCoord | null>(null);
  const terrainGroundTarget = useRef<THREE.Vector3 | null>(null);
  const terrainRecall = useRef(false);
  const terrainSun = useRef<THREE.DirectionalLight>(null);
  const cameraInitialized = useRef(false);
  const atmosphere = terrainVisualAtmosphere({ visibleRadius: 185, mobile: true });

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
    return [...props, ...trees];
  }, [assets, worldView.placements, worldView.plannedTerrain?.trees]);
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
  const vehicleById = useMemo(
    () => new Map(vehicleActors.map((vehicle) => [vehicle.id, vehicle])),
    [vehicleActors],
  );
  const vehicleByInteractableId = useMemo(
    () => new Map(vehicleActors.map((vehicle) => [vehicle.interactableId, vehicle])),
    [vehicleActors],
  );
  const vehicleStatesRef = useRef<Record<string, VehicleActorState>>(
    createVehicleStateMap(scene.vehicleActors),
  );
  const initialVehicleId = worldVehicle?.occupied ? (scene.vehicleActors?.[0]?.id ?? null) : null;
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(initialVehicleId);
  const [tulipCuddleActive, setTulipCuddleActive] = useState(false);
  const activeVehicleIdRef = useRef<string | null>(initialVehicleId);
  const vehicleCameraYawRef = useRef(0);
  const nearbyInteractable =
    scene.interactables.find((item) => item.id === nearbyInteractableId) ?? null;
  const activeVehicle = activeVehicleId ? (vehicleById.get(activeVehicleId) ?? null) : null;
  const vehicleAudioChangeRef = useRef(onVehicleAudioChange);
  const activityFocusRef = useRef<Vector3Like | null>(null);
  const farmYawRef = useRef(0);
  const farmOccupied = !!farmVehicle?.session.occupied;
  const miningOccupied = !!miningPort?.drill.occupied;
  const animalPositions = useRef<readonly AnimalRenderView[]>([]);
  const lastMiningYaw = useRef(0);
  const miningKeys = useRef({ up: false, down: false, left: false, right: false });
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
    if (miningPort?.mode !== "drill" || miningInputPaused)
      miningKeys.current = { up: false, down: false, left: false, right: false };
  }, [miningPort?.mode, miningInputPaused]);
  const previousFarmOccupied = useRef(farmOccupied);
  useLayoutEffect(() => {
    if (previousFarmOccupied.current && !farmOccupied) {
      currentPositionRef.current.copy(vec3(playerPosition));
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
    return isWorldControlsPaused?.() ?? controlsPaused;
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

  function enterVehicle(vehicle: VehicleActorConfig) {
    const vehicleState = vehicleStatesRef.current[vehicle.id];
    if (!vehicleState) {
      return;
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
        );
      if (!ground) return;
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
    syncActiveVehicleId(vehicle.id);
    setIsKeyboardMoving(false);
    onWorldVehicleChange(toVectorLike(vehicleState.position), {
      position: toVectorLike(vehicleState.position),
      rotationY: vehicleState.rotationY,
      occupied: true,
    });
    vehicleAudioChangeRef.current?.({
      active: true,
      speedNormalized: 0,
      throttleAmount: 0.12,
      slipAmount: 0,
      handbrake: false,
      reversing: false,
      brakeAmount: 0,
    });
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
    onWorldVehicleChange(clampedExitPosition, {
      position: toVectorLike(vehicleState.position),
      rotationY: vehicleState.rotationY,
      occupied: false,
    });
    vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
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

  const inputHandlersRef = useRef({
    requestJump,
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
          miningKeys.current[direction] = true;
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
      if (key === "w" || key === "arrowup") miningKeys.current.up = false;
      if (key === "s" || key === "arrowdown") miningKeys.current.down = false;
      if (key === "a" || key === "arrowleft") miningKeys.current.left = false;
      if (key === "d" || key === "arrowright") miningKeys.current.right = false;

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

  function handleTerrainPointer(event: ThreeEvent<PointerEvent>) {
    if (!terrainController || !terrain || activeVehicleIdRef.current) return;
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
      const target = terrainCellFromFace(event.point.toArray(), event.face.normal.toArray());
      if (target && typeof terrainController.read(target) === "number") {
        terrainFace.current = target;
        const p = currentPositionRef.current;
        terrain.onDig(
          [p.x, p.y + 1.08, p.z],
          target,
          terrain.tool,
          terrainController.readyRevisions,
        );
      }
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
      terrainFace.current = null;
    }
    const moved = advanceTerrainAvatar(
      (cell) => {
        const raw = terrainController.read(cell);
        return raw === TerrainMaterial.Air && miningPort?.walkBlockedCell(cell)
          ? TerrainMaterial.Stone
          : raw;
      },
      terrainAvatar.current,
      { x, z, jump: jumpRequestedRef.current },
      delta,
    );
    jumpRequestedRef.current = false;
    terrainAvatar.current = moved.avatar;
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

    if (terrain) {
      if (!terrainController) return;
      const p = currentPositionRef.current;
      const feet: CoordinateTuple = [p.x, p.y, p.z];
      if (clock.elapsedTime - terrainLastTick.current >= 0.1) {
        terrainLastTick.current = clock.elapsedTime;
        const focus = miningPort?.focusOverride ?? feet;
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
        const keys = miningKeys.current;
        const forward = Number(keys.up) - Number(keys.down),
          turn = Number(keys.right) - Number(keys.left);
        const heading = miningPort.drill.heading;
        if (Math.hypot(heading[0], heading[2]) > 0.01)
          lastMiningYaw.current = Math.atan2(heading[0], heading[2]);
        const yaw = lastMiningYaw.current + turn * 0.35;
        const input: DrillInput | null =
          miningPort.mode === "drill" && !miningInputPaused
            ? {
                direction: [Math.sin(yaw), 0, Math.cos(yaw)],
                throttle: forward > 0 ? 1 : forward < 0 ? -1 : turn ? 1 : 0,
                dig: false,
              }
            : null;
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
            VOLVO_HALF_WIDTH * c + VOLVO_HALF_LENGTH * s,
            VOLVO_HALF_LENGTH * c + VOLVO_HALF_WIDTH * s,
            VOLVO_CLEARANCE_HEIGHT,
            "vehicle",
          );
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
            )
          : false;
        if (occupiedVehicle ? vehicleSupported : stand === "safe")
          terrainInitialReady.current = true;
        terrain.onReady(
          terrainInitialReady.current &&
            (miningOccupied && miningPort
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
      if (terrainSun.current) {
        terrainSun.current.position.set(
          p.x + atmosphere.sun.offset[0],
          p.y + atmosphere.sun.offset[1],
          p.z + atmosphere.sun.offset[2],
        );
        terrainSun.current.target.position.copy(p);
        terrainSun.current.target.updateMatrixWorld();
      }
    }
    if (terrain && terrainController) {
      const feet = terrainAvatar.current.feet;
      const target =
        terrain.tool && !activeVehicleIdRef.current && !worldControlsPaused()
          ? aimedCell(
              terrainController.read,
              feet,
              terrainHeading.current,
              terrain.authority,
              terrain.protectedCellIds,
              terrain.tool,
            )
          : null;
      terrainTarget.current = target;
      terrain.onToolTarget(!!target);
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

      camera.position.lerp(cameraPosition, scene.camera.lerp);
      camera.lookAt(focusPoint);
      // Camera moves independently. Never teleport the player for a reveal.

      if (progress >= 1 && !revealDoneRef.current) {
        revealDoneRef.current = true;
        onRevealReady();
      }
    } else if (!worldControlsPaused()) {
      const keyboardVector = new THREE.Vector3(
        (keyStateRef.current.right ? 1 : 0) - (keyStateRef.current.left ? 1 : 0),
        0,
        (keyStateRef.current.down ? 1 : 0) - (keyStateRef.current.up ? 1 : 0),
      );
      const hasKeyboardInput = keyboardVector.lengthSq() > 0;

      if (activeVehicleIdRef.current) {
        const vehicle = vehicleById.get(activeVehicleIdRef.current);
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
                terrainObstacles,
                (cell) => !!miningPort?.walkBlockedCell(cell, vehicle.id),
              );
            if (ground) applyVehicleGround(vehicleState, ground);
            else {
              Object.assign(vehicleState, beforeState);
              vehicleState.velocity.set(0, 0, 0);
              vehicleState.speed = 0;
              engineState = { ...inactiveVehicleEngineState, active: true, brakeAmount: 1 };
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

            const currentPosition = toVectorLike(vehicleState.position);
            const movedSincePersist =
              distanceBetweenPosition(lastPersistedPositionRef.current, currentPosition) > 0.65;
            const enoughTimePassed = clock.elapsedTime - lastPersistedAtRef.current > 0.14;

            if (movedSincePersist && enoughTimePassed) {
              onWorldVehicleChange(currentPosition, {
                position: currentPosition,
                rotationY: vehicleState.rotationY,
                occupied: true,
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
      } else if (terrain) moveTerrain(0, 0, delta);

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
          const feet = terrainAvatar.current.feet;
          const target =
            terrainFace.current ??
            terrainTarget.current ??
            aimedCell(
              terrainController.read,
              feet,
              terrainHeading.current,
              terrain.authority,
              terrain.protectedCellIds,
              terrain.tool,
            );
          if (target)
            terrain.onDig(
              [feet[0], feet[1] + 1.08, feet[2]],
              target,
              terrain.tool,
              terrainController.readyRevisions,
            );
          else terrain.onToolNotice("Ingen grävbar yta inom räckhåll.");
          terrainFace.current = null;
        } else if (nearby) {
          const positionSnapshot = toVectorLike(currentPositionRef.current);
          onPlayerPositionChange(scene.sceneId, positionSnapshot);
          lastPersistedPositionRef.current = positionSnapshot;
          lastPersistedAtRef.current = clock.elapsedTime;
          handleSceneInteractable(nearby);
        } else if (jumpHeightRef.current < 0.1) {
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
    playerGroupRef.current.position.set(
      currentPositionRef.current.x,
      currentPositionRef.current.y + jumpHeightRef.current,
      currentPositionRef.current.z,
    );
    playerGroupRef.current.visible =
      !activeVehicleIdRef.current && !farmOccupied && !miningOccupied && !tulipCuddleActive;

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
    const cameraTarget =
      scene.kind === "reveal" && scene.cutscene
        ? vec3(scene.cutscene.focusEnd)
        : activeVehicleState
          ? activeVehicleState.position
          : farmOccupied
            ? currentPositionRef.current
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
      : farmOccupied
        ? applyYawToOffset({ x: 0, y: 6.1, z: 10.4 }, farmYawRef.current + Math.PI)
        : new THREE.Vector3(
            0,
            (terrain && !magnifierEnabled ? 6.8 : scene.camera.height) * zoomFactor,
            (terrain && !magnifierEnabled ? 12.5 : scene.camera.distance) * zoomFactor,
          );
    const followTargetOffset = scene.camera.targetOffset ?? {
      x: 0,
      y: 0.55,
      z: -Math.max(4.8, scene.camera.distance * 0.72),
    };

    if (scene.kind !== "reveal") {
      if (terrain && !cameraInitialized.current) {
        camera.position.copy(vec3(safeCameraTarget).add(cameraOffset));
        cameraInitialized.current = true;
      } else camera.position.lerp(vec3(safeCameraTarget).add(cameraOffset), scene.camera.lerp);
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
      } else if (farmOccupied) {
        camera.lookAt(
          vec3(safeCameraTarget).add(
            applyYawToOffset({ x: 0, y: 1.0, z: 3.2 }, farmYawRef.current),
          ),
        );
      } else if (activityCameraTarget) {
        camera.lookAt(vec3(activityCameraTarget));
      } else {
        const lookTarget = magnifierFocusPoint
          ? new THREE.Vector3(magnifierFocusPoint.x, magnifierFocusPoint.y, magnifierFocusPoint.z)
          : new THREE.Vector3(
              safeCameraTarget.x + followTargetOffset.x,
              safeCameraTarget.y + (terrain && !magnifierEnabled ? 1.65 : followTargetOffset.y),
              safeCameraTarget.z + (terrain && !magnifierEnabled ? -9 : followTargetOffset.z),
            );
        camera.lookAt(lookTarget);
      }
    }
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
      <color
        attach="background"
        args={[terrain ? atmosphere.sky : getSceneBaseColors(scene).sky]}
      />
      {terrain && (
        <fog attach="fog" args={[atmosphere.fog.color, atmosphere.fog.near, atmosphere.fog.far]} />
      )}
      <hemisphereLight
        intensity={
          terrain ? atmosphere.hemisphere.intensity : scene.kind === "reveal" ? 0.22 : 0.38
        }
        color={scene.kind === "reveal" ? "#dbe5ff" : "#fff5d8"}
        groundColor={getSceneBaseColors(scene).ground}
      />
      <ambientLight intensity={scene.ambientIntensity * 0.76} />
      <directionalLight
        ref={terrainSun}
        castShadow
        intensity={terrain ? atmosphere.sun.intensity : scene.sunIntensity}
        shadow-camera-left={-atmosphere.sun.shadowHalfSpan}
        shadow-camera-right={atmosphere.sun.shadowHalfSpan}
        shadow-camera-top={atmosphere.sun.shadowHalfSpan}
        shadow-camera-bottom={-atmosphere.sun.shadowHalfSpan}
        position={[scene.sunPosition.x, scene.sunPosition.y, scene.sunPosition.z]}
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-bias={-0.0004}
      />
      {terrain ? (
        terrainController && (
          <TerrainWorldLayer controller={terrainController} onPointerDown={handleTerrainPointer} />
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
        focusPosition={scene.cutscene?.focusEnd ?? toVectorLike(currentPositionRef.current)}
        focusedInteractableId={focusedInteractableId}
        nearbyInteractableId={nearbyInteractableId}
        hideStaticLabels={hideStaticLabels}
        hideGenericLabels={hideGenericLabels}
        tulipCuddleActive={tulipCuddleActive}
        onInteractableClick={(interactable) =>
          queueMovement(interactable.navigationNodeId, interactable)
        }
      />
      <OnkiActorEntity
        key={scene.cutscene?.id ?? worldView.currentRegionId ?? "road"}
        scene={scene}
        playerPositionRef={currentPositionRef}
        observedOnkiMomentIds={observedOnkiMomentIds}
        onOnkiObservation={onOnkiObservation}
        onOnkiSoundCue={onOnkiSoundCue}
      />
      {worldView.rocketDock ? (
        <DockedRocket
          position={worldView.rocketDock.dock.position}
          yaw={worldView.rocketDock.yaw}
          onInteract={() => {
            const item = scene.interactables.find(
              (item) => item.id === worldView.rocketDock?.interactionId,
            );
            if (item) queueMovement(item.navigationNodeId, item);
          }}
        />
      ) : null}
      {activityRuntime ? (
        <WorldActivities
          {...activityRuntime}
          getPlayerPosition={() => ({
            ...toVectorLike(currentPositionRef.current),
            y: currentPositionRef.current.y + jumpHeightRef.current,
          })}
          isVehicleOccupied={() => !!activeVehicleIdRef.current || farmOccupied}
          onApproach={(nodeId) => queueMovement(nodeId)}
          onStart={(id, position, occupied) => {
            if (!activityRuntime.onStart(id, position, occupied)) return false;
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
      {animalPlan ? (
        <WorldAnimals
          plan={animalPlan}
          getFocus={() =>
            miningPort?.focusOverride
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
          onPositions={(views) => {
            animalPositions.current = views;
          }}
        />
      ) : null}
      {vehicleActorsRendered}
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
      <group ref={playerGroupRef} position={[playerPosition.x, playerPosition.y, playerPosition.z]}>
        <ActorFigure
          primaryColor={avatarConfig.primaryColor}
          characterId={character.id}
          secondaryColor={avatarConfig.secondaryColor}
          isWalking={waypoints.length > 0 || isKeyboardMoving}
          avatarStyle={character.avatarStyle}
          jumpAmountRef={jumpHeightRef}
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
        <WorldHtmlLabel position={[0, 2.6, 0]} className="world-chip world-chip-strong">
          {character.name}
        </WorldHtmlLabel>
      </group>
    </>
  );
}
