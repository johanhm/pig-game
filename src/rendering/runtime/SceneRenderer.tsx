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
import { useFrame } from "@react-three/fiber";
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
  assets,
  animalPlan,
  onAnimalPopulation,
  controlsPaused,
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
  const [nearbyInteractableId, setNearbyInteractableId] = useState<string | null>(null);
  const nodeMap = useMemo(
    () => new Map(scene.navigationNodes.map((node) => [node.id, node])),
    [scene.navigationNodes],
  );
  const vehicleActors = useMemo(() => scene.vehicleActors ?? [], [scene.vehicleActors]);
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
          : 0.08,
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

  function requestJump() {
    if (controlsPaused || scene.kind === "reveal" || activeVehicleIdRef.current) {
      return;
    }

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
    const clampedExitPosition = clampPositionToBounds(
      toVectorLike(exitPositionVector),
      scene.bounds,
    );
    currentPositionRef.current.set(
      clampedExitPosition.x,
      clampedExitPosition.y,
      clampedExitPosition.z,
    );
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
    };
  });
  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();
      if (inputHandlersRef.current.kind === "reveal" || inputHandlersRef.current.controlsPaused)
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
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", clearHeldKeys);
      clearHeldKeys();
    };
  }, []);
  useLayoutEffect(() => {
    if (scene.kind === "reveal" || controlsPaused) {
      keyStateRef.current = { up: false, down: false, left: false, right: false, handbrake: false };
      interactionRequestedRef.current = false;
      setIsKeyboardMoving(false);
    }
  }, [scene.kind, controlsPaused]);

  function queueMovement(destinationNodeId: string, interaction?: WorldInteractable) {
    if (activeVehicleIdRef.current) {
      return;
    }

    const startNodeId = findNearestNodeId(
      scene.navigationNodes,
      toVectorLike(currentPositionRef.current),
    );
    const path = findShortestPath(scene.navigationNodes, startNodeId, destinationNodeId);
    const pathWithoutStart = path.nodeIds.slice(1);
    const reachedDestinationDirectly = startNodeId === destinationNodeId;

    if (pathWithoutStart.length === 0) {
      if (interaction && reachedDestinationDirectly) {
        handleSceneInteractable(interaction);
      }
      return;
    }

    pendingInteractionRef.current = interaction ?? null;
    setWaypoints(pathWithoutStart);
    setFocusedInteractableId(interaction?.id ?? null);
  }

  function handleGroundClick(position: Vector3Like) {
    if (controlsPaused || scene.kind === "reveal" || activeVehicleIdRef.current) {
      return;
    }

    const clampedPosition = clampPositionToBounds(position, scene.bounds);
    const targetNodeId = findNearestNodeId(scene.navigationNodes, clampedPosition);
    pendingInteractionRef.current = null;
    setFocusedInteractableId(null);
    queueMovement(targetNodeId);
  }

  useFrame(({ camera, clock }, delta) => {
    if (!playerGroupRef.current) {
      return;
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
      jumpRequestedRef.current &&
      !controlsPaused &&
      scene.kind !== "reveal" &&
      !activeVehicleIdRef.current
    ) {
      jumpRequestedRef.current = false;
      jumpVelocityRef.current = 4.9;
    }

    if (jumpHeightRef.current > 0 || jumpVelocityRef.current !== 0) {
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
    } else if (!controlsPaused) {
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
          const engineState = stepVehicle(
            vehicleState,
            vehicle,
            keyStateRef.current,
            scene.bounds,
            delta,
          );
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
        const nextPosition = currentPositionRef.current
          .clone()
          .add(keyboardVector.multiplyScalar(delta * 4.8));
        const clampedPosition = clampPositionToBounds(toVectorLike(nextPosition), scene.bounds);
        currentPositionRef.current.set(clampedPosition.x, clampedPosition.y, clampedPosition.z);
        faceGroupUpright(
          playerGroupRef.current,
          new THREE.Vector3(keyboardVector.x, 0, keyboardVector.z),
          Math.min(1, delta * 14),
        );
      } else if (waypoints.length > 0) {
        const nextNode = nodeMap.get(waypoints[0]);
        if (nextNode) {
          if (!movementTargetRef.current) {
            movementTargetRef.current = vec3(nextNode.position);
          }

          const direction = movementTargetRef.current.clone().sub(currentPositionRef.current);
          const distance = direction.length();

          if (distance <= 0.12) {
            currentPositionRef.current.copy(movementTargetRef.current);
            onPlayerPositionChange(scene.sceneId, nextNode.position);
            lastPersistedPositionRef.current = nextNode.position;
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
            direction.normalize();
            currentPositionRef.current.add(direction.multiplyScalar(delta * 3.5));
          }
        }

        const heading = movementTargetRef.current ?? vec3(scene.spawnPosition);
        faceGroupUpright(
          playerGroupRef.current,
          heading.clone().sub(currentPositionRef.current).setY(0),
          Math.min(1, delta * 10),
        );
      }

      const nearby = activeVehicleIdRef.current
        ? null
        : findNearbyInteractable(scene.interactables, toVectorLike(currentPositionRef.current));
      const nextFocusedId = nearby?.id ?? null;

      if (focusedInteractableRef.current !== nextFocusedId) {
        focusedInteractableRef.current = nextFocusedId;
        setFocusedInteractableId(nextFocusedId);
        setNearbyInteractableId(nextFocusedId);
      }

      if (interactionRequestedRef.current) {
        interactionRequestedRef.current = false;

        if (nearby) {
          const positionSnapshot = toVectorLike(currentPositionRef.current);
          onPlayerPositionChange(scene.sceneId, positionSnapshot);
          lastPersistedPositionRef.current = positionSnapshot;
          lastPersistedAtRef.current = clock.elapsedTime;
          handleSceneInteractable(nearby);
        }
      }

      const currentPosition = toVectorLike(currentPositionRef.current);
      const movedSincePersist =
        distanceBetweenPosition(lastPersistedPositionRef.current, currentPosition) > 0.45;
      const enoughTimePassed = clock.elapsedTime - lastPersistedAtRef.current > 0.2;

      if (
        !activeVehicleIdRef.current &&
        (hasKeyboardInput || waypoints.length > 0) &&
        movedSincePersist &&
        enoughTimePassed
      ) {
        onPlayerPositionChange(scene.sceneId, currentPosition);
        lastPersistedPositionRef.current = currentPosition;
        lastPersistedAtRef.current = clock.elapsedTime;
      }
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
        horizontalDistance > 0,
    );
    footstepRef.current = step.state;
    if (step.emit) onFootstep?.(worldView.currentRegionId ? "grass" : "gravel");
    playerGroupRef.current.position.set(
      currentPositionRef.current.x,
      currentPositionRef.current.y + jumpHeightRef.current,
      currentPositionRef.current.z,
    );
    playerGroupRef.current.visible = !activeVehicleIdRef.current && !tulipCuddleActive;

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
    const cameraTarget =
      scene.kind === "reveal" && scene.cutscene
        ? vec3(scene.cutscene.focusEnd)
        : activeVehicleState
          ? activeVehicleState.position
          : (magnifierFocusPoint ?? currentPositionRef.current);
    const safeCameraTarget = getSafeScenePosition(
      toVectorLike(cameraTarget),
      scene.bounds,
      scene.spawnPosition,
    );
    const zoomFactor =
      magnifierEnabled && scene.kind === "farm" && !activeVehicleState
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
      : new THREE.Vector3(0, scene.camera.height * zoomFactor, scene.camera.distance * zoomFactor);
    const followTargetOffset = scene.camera.targetOffset ?? {
      x: 0,
      y: 0.55,
      z: -Math.max(4.8, scene.camera.distance * 0.72),
    };

    if (scene.kind !== "reveal") {
      camera.position.lerp(vec3(safeCameraTarget).add(cameraOffset), scene.camera.lerp);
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
      } else {
        const lookTarget = magnifierFocusPoint
          ? new THREE.Vector3(
              magnifierFocusPoint.x,
              magnifierFocusTrack?.trackSurface === "wall" ? magnifierFocusPoint.y : 0.06,
              magnifierFocusPoint.z,
            )
          : new THREE.Vector3(
              safeCameraTarget.x + followTargetOffset.x,
              followTargetOffset.y,
              safeCameraTarget.z + followTargetOffset.z,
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
        position={[scene.sunPosition.x, scene.sunPosition.y, scene.sunPosition.z]}
        shadow-mapSize-width={1536}
        shadow-mapSize-height={1536}
        shadow-bias={-0.0004}
      />
      <GroundPlane
        scene={worldView.worldScene}
        onGroundClick={handleGroundClick}
        focusPosition={scene.cutscene?.focusEnd ?? toVectorLike(currentPositionRef.current)}
      />
      <OpenWorldScenery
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
      {animalPlan ? (
        <WorldAnimals
          plan={animalPlan}
          getFocus={() => toVectorLike(currentPositionRef.current)}
          getAvoidances={() => [
            { position: toVectorLike(currentPositionRef.current), radius: 0.6 },
            ...Object.values(vehicleStatesRef.current).map((vehicle) => ({
              position: toVectorLike(vehicle.position),
              radius: 3,
            })),
          ]}
          onPopulation={onAnimalPopulation}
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
        hideHud={hideHud}
      />
      {activeVehicle && !hideVehicleHud ? (
        <ScreenSpaceHtml>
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
              <button type="button" className="world-tool-button" onClick={() => onVehicleHorn?.()}>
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
