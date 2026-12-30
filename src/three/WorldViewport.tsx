import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import {
  clampPositionToBounds,
  findNearestNodeId,
  findShortestPath,
} from "./navigation";
import {
  isOverlayDebugSourceHidden,
  parseOverlayDebugParams,
  type OverlayDebugConfig,
  type OverlayDebugSource,
} from "./overlayDebug";
import type {
  FarmCase,
  OnkiAppearance,
  OnkiBehaviorBeat,
  OnkiBehaviorState,
  OnkiObservation,
  OnkiSoundCue,
  PlayerAvatarConfig,
  PlayerCharacter,
  SceneId,
  Vector3Like,
  VehicleActorConfig,
  VehicleEngineState,
  WorldInteractable,
  WorldLevelConfig,
} from "../game/types";

interface WorldViewportProps {
  scene: WorldLevelConfig;
  character: PlayerCharacter;
  avatarConfig: PlayerAvatarConfig;
  activeCase: FarmCase | null;
  clueIds: string[];
  talkedNpcIds: string[];
  discoveredInteractableIds: string[];
  playerPosition: Vector3Like;
  magnifierEnabled: boolean;
  observedOnkiMomentIds: string[];
  onPlayerPositionChange: (sceneId: SceneId, position: Vector3Like) => void;
  onInteractable: (interactable: WorldInteractable) => void;
  onOnkiObservation: (observation: OnkiObservation) => void;
  onOnkiSoundCue: (soundCue: OnkiSoundCue) => void;
  onVehicleAudioChange?: (state: VehicleEngineState) => void;
  onVehicleHorn?: () => void;
  onRevealReady: () => void;
  onToggleMagnifier: () => void;
  cutsceneOverlayVisible: boolean;
  activeDialogueId: string | null;
  activeDialogueVersion: number;
}

interface OverlayAuditCounts {
  genericLabels: number;
  staticStructureLabels: number;
  npcLabels: number;
  bottomHud: number;
  magnifierOverlay: number;
  vehicleHud: number;
  cutsceneOverlay: number;
}

interface OverlayAuditSnapshot {
  sceneId: string;
  viewport: {
    width: number;
    height: number;
    zoom: number;
  };
  nearbyInteractable: string | null;
  focusedInteractable: string | null;
  magnifierEnabled: boolean;
  activeVehicle: string | null;
  hiddenSources: OverlayDebugSource[];
  counts: OverlayAuditCounts;
}

function supportsWebGL() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  try {
    const canvas = document.createElement("canvas");
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

function vec3(position: Vector3Like) {
  return new THREE.Vector3(position.x, position.y, position.z);
}

function toVectorLike(vector: THREE.Vector3): Vector3Like {
  return {
    x: Number(vector.x.toFixed(3)),
    y: Number(vector.y.toFixed(3)),
    z: Number(vector.z.toFixed(3)),
  };
}

function distanceBetweenPosition(a: Vector3Like, b: Vector3Like) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function lerpNumber(start: number, end: number, progress: number) {
  return start + (end - start) * progress;
}

function lerpAngle(start: number, end: number, progress: number) {
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return start + delta * progress;
}

function faceGroupUpright(
  group: THREE.Group,
  direction: THREE.Vector3,
  turnProgress: number,
) {
  if (direction.lengthSq() <= 0.0001) {
    group.rotation.x = 0;
    group.rotation.z = 0;
    return;
  }

  const targetYaw = Math.atan2(direction.x, direction.z);
  group.rotation.x = 0;
  group.rotation.z = 0;
  group.rotation.y = lerpAngle(group.rotation.y, targetYaw, turnProgress);
}

function smoothStep(progress: number) {
  return progress * progress * (3 - 2 * progress);
}

function moveNumberTowards(current: number, target: number, maxDelta: number) {
  if (current < target) {
    return Math.min(current + maxDelta, target);
  }

  if (current > target) {
    return Math.max(current - maxDelta, target);
  }

  return current;
}

function isFiniteVectorLike(position: Vector3Like | null | undefined): position is Vector3Like {
  return !!position && Number.isFinite(position.x) && Number.isFinite(position.y) && Number.isFinite(position.z);
}

function getSafeScenePosition(
  position: Vector3Like | null | undefined,
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
  fallbackPosition: Vector3Like,
) {
  const fallback = clampPositionToBounds(fallbackPosition, bounds);
  if (!isFiniteVectorLike(position)) {
    return fallback;
  }

  return clampPositionToBounds(position, bounds);
}

function getOverlayAuditViewport() {
  if (typeof window === "undefined") {
    return {
      width: 0,
      height: 0,
      zoom: 1,
    };
  }

  const viewport = window.visualViewport;

  return {
    width: Math.round(viewport?.width ?? window.innerWidth),
    height: Math.round(viewport?.height ?? window.innerHeight),
    zoom: Number((viewport?.scale ?? 1).toFixed(2)),
  };
}

function isContextualInteractableId(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return (
    !!interactableId &&
    (interactableId === focusedInteractableId || interactableId === nearbyInteractableId)
  );
}

function isLabeledFarmHideout(scene: WorldLevelConfig, interactable: WorldInteractable) {
  if (scene.kind !== "farm" || interactable.interactionType !== "hideout") {
    return false;
  }

  switch (scene.farmCaseId) {
    case "kvallsviken":
      return (
        interactable.hideoutId === "kva-boat-hall" ||
        interactable.hideoutId === "kva-kelp-cellar" ||
        interactable.hideoutId === "kva-dance-barn"
      );
    case "granbacka":
      return (
        interactable.hideoutId === "gra-feed-barn" ||
        interactable.hideoutId === "gra-bastu-barn" ||
        interactable.hideoutId === "gra-log-stack" ||
        interactable.hideoutId === "gra-hay-loft"
      );
    case "solglantan":
      return interactable.hideoutId === "sol-cellar";
    default:
      return false;
  }
}

function shouldShowStaticStructureLabel(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId);
}

function shouldShowNpcLabel(
  interactableId: string | null | undefined,
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId);
}

function shouldShowTrackBeaconLabel(
  interactableId: string,
  discoveredInteractableIds: string[],
  focusedInteractableId: string | null,
  nearbyInteractableId: string | null,
) {
  return (
    !discoveredInteractableIds.includes(interactableId) &&
    isContextualInteractableId(interactableId, focusedInteractableId, nearbyInteractableId)
  );
}

function shouldShowGenericInteractableLabel({
  scene,
  interactable,
  focusedInteractableId,
  nearbyInteractableId,
}: {
  scene: WorldLevelConfig;
  interactable: WorldInteractable;
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
}) {
  if (!isContextualInteractableId(interactable.id, focusedInteractableId, nearbyInteractableId)) {
    return false;
  }

  return scene.kind === "overworld" && interactable.interactionType === "teaser";
}

function getVisibleStaticStructureLabelCount({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractableId,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hidden: boolean;
}) {
  if (hidden || scene.kind === "reveal") {
    return 0;
  }

  if (scene.kind === "overworld") {
    return interactables.filter(
      (item) =>
        item.interactionType === "travel" &&
        shouldShowStaticStructureLabel(item.id, focusedInteractableId, nearbyInteractableId),
    ).length;
  }

  if (scene.kind === "toilet") {
    return interactables[0] &&
      shouldShowStaticStructureLabel(
        interactables[0].id,
        focusedInteractableId,
        nearbyInteractableId,
      )
      ? 1
      : 0;
  }

  const welcomeSignCount = 1;
  const farmHideoutLabelCount = interactables.filter(
    (item) =>
      isLabeledFarmHideout(scene, item) &&
      shouldShowStaticStructureLabel(item.id, focusedInteractableId, nearbyInteractableId),
  ).length;

  return welcomeSignCount + farmHideoutLabelCount;
}

function getVisibleNpcLabelCount({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractableId,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hidden: boolean;
}) {
  if (hidden) {
    return 0;
  }

  return scene.npcActors.filter((npc) => {
    const interactable = interactables.find((item) => item.npcId === npc.npcId);

    return shouldShowNpcLabel(interactable?.id, focusedInteractableId, nearbyInteractableId);
  }).length;
}

function getVisibleGenericLabelCount({
  scene,
  interactables,
  discoveredInteractableIds,
  focusedInteractableId,
  nearbyInteractable,
  magnifierEnabled,
  hidden,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  discoveredInteractableIds: string[];
  focusedInteractableId: string | null;
  nearbyInteractable: WorldInteractable | null;
  magnifierEnabled: boolean;
  hidden: boolean;
}) {
  if (hidden) {
    return 0;
  }

  const nearbyInteractableId = nearbyInteractable?.id ?? null;
  const interactiveChipCount = interactables.filter((item) =>
    shouldShowGenericInteractableLabel({
      scene,
      interactable: item,
      focusedInteractableId,
      nearbyInteractableId,
    }),
  ).length;
  const trackBeaconCount = interactables.filter(
    (item) =>
      item.interactionType === "track" &&
      magnifierEnabled &&
      shouldShowTrackBeaconLabel(
        item.id,
        discoveredInteractableIds,
        focusedInteractableId,
        nearbyInteractableId,
      ),
  ).length;
  const nearbyPromptCount = nearbyInteractable && scene.kind !== "reveal" ? 1 : 0;

  return interactiveChipCount + trackBeaconCount + nearbyPromptCount;
}

function WorldHtmlLabel({
  hidden = false,
  position,
  className,
  children,
}: {
  hidden?: boolean;
  position: [number, number, number];
  className: string;
  children: ReactNode;
}) {
  if (hidden) {
    return null;
  }

  return (
    <Html center position={position}>
      <div className={className}>{children}</div>
    </Html>
  );
}

function OverlayAuditPanel({
  snapshot,
}: {
  snapshot: OverlayAuditSnapshot;
}) {
  return (
    <Html fullscreen>
      <div className="overlay-debug-panel">
        <div className="overlay-debug-title">Overlay Audit</div>
        <div className="overlay-debug-grid">
          <span>scene</span>
          <span>{snapshot.sceneId}</span>
          <span>viewport</span>
          <span>{`${snapshot.viewport.width} x ${snapshot.viewport.height} @ ${snapshot.viewport.zoom}x`}</span>
          <span>nearby</span>
          <span>{snapshot.nearbyInteractable ?? "-"}</span>
          <span>focused</span>
          <span>{snapshot.focusedInteractable ?? "-"}</span>
          <span>magnifier</span>
          <span>{snapshot.magnifierEnabled ? "on" : "off"}</span>
          <span>vehicle</span>
          <span>{snapshot.activeVehicle ?? "-"}</span>
          <span>hidden</span>
          <span>{snapshot.hiddenSources.join(", ") || "none"}</span>
          <span>generic</span>
          <span>{snapshot.counts.genericLabels}</span>
          <span>static</span>
          <span>{snapshot.counts.staticStructureLabels}</span>
          <span>npc</span>
          <span>{snapshot.counts.npcLabels}</span>
          <span>hud</span>
          <span>{snapshot.counts.bottomHud}</span>
          <span>magnifier</span>
          <span>{snapshot.counts.magnifierOverlay}</span>
          <span>vehicle hud</span>
          <span>{snapshot.counts.vehicleHud}</span>
          <span>cutscene</span>
          <span>{snapshot.counts.cutsceneOverlay}</span>
        </div>
      </div>
    </Html>
  );
}

function seededNoise(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453123;
  return value - Math.floor(value);
}

function getOnkiSequenceDuration(beats: OnkiBehaviorBeat[]) {
  return beats.reduce((total, beat) => total + beat.durationMs, 0);
}

function sampleOnkiBeatSequence(beats: OnkiBehaviorBeat[], elapsedMs: number) {
  if (beats.length === 0) {
    return null;
  }

  const totalDuration = getOnkiSequenceDuration(beats);
  const clampedElapsed = Math.max(0, Math.min(elapsedMs, totalDuration));
  let elapsedBeforeBeat = 0;

  for (let index = 0; index < beats.length; index += 1) {
    const beat = beats[index];
    const beatEnd = elapsedBeforeBeat + beat.durationMs;

    if (clampedElapsed <= beatEnd || index === beats.length - 1) {
      const nextBeat = beats[Math.min(index + 1, beats.length - 1)];
      const beatProgress =
        beat.durationMs > 0 ? (clampedElapsed - elapsedBeforeBeat) / beat.durationMs : 1;
      const easedProgress = smoothStep(Math.max(0, Math.min(1, beatProgress)));

      return {
        beatIndex: index,
        totalProgress: totalDuration > 0 ? clampedElapsed / totalDuration : 1,
        state: beat.state,
        position: {
          x: lerpNumber(beat.position.x, nextBeat.position.x, easedProgress),
          y: lerpNumber(beat.position.y, nextBeat.position.y, easedProgress),
          z: lerpNumber(beat.position.z, nextBeat.position.z, easedProgress),
        },
        facing: lerpAngle(beat.facing, nextBeat.facing, easedProgress),
        visibility: lerpNumber(beat.visibility ?? 1, nextBeat.visibility ?? 1, easedProgress),
      };
    }

    elapsedBeforeBeat = beatEnd;
  }

  const lastBeat = beats[beats.length - 1];
  return {
    beatIndex: beats.length - 1,
    totalProgress: 1,
    state: lastBeat.state,
    position: lastBeat.position,
    facing: lastBeat.facing,
    visibility: lastBeat.visibility ?? 1,
  };
}

function findNearbyInteractable(
  interactables: WorldInteractable[],
  position: Vector3Like,
): WorldInteractable | null {
  return interactables.reduce<WorldInteractable | null>((closest, interactable) => {
    const distance = distanceBetweenPosition(interactable.position, position);
    const activationRadius = interactable.radius + 0.7;

    if (distance > activationRadius) {
      return closest;
    }

    if (!closest) {
      return interactable;
    }

    const currentBestDistance = distanceBetweenPosition(closest.position, position);
    return distance < currentBestDistance ? interactable : closest;
  }, null);
}

interface VehicleActorState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotationY: number;
  speed: number;
  steerAngle: number;
  wheelSpin: number;
  bodyRoll: number;
  driftAmount: number;
  handbrakeAmount: number;
  brakeLightAmount: number;
  reverseLightAmount: number;
}

function getVehicleCameraYawTarget(vehicleState: VehicleActorState) {
  return (
    vehicleState.rotationY +
    vehicleState.steerAngle * (0.42 + vehicleState.handbrakeAmount * 0.18)
  );
}

function createVehicleStateMap(vehicleActors: VehicleActorConfig[] | undefined) {
  return Object.fromEntries(
    (vehicleActors ?? []).map((vehicle) => [
      vehicle.id,
      {
        position: vec3(vehicle.position),
        velocity: new THREE.Vector3(),
        rotationY: vehicle.rotationY,
        speed: 0,
        steerAngle: 0,
        wheelSpin: 0,
        bodyRoll: 0,
        driftAmount: 0,
        handbrakeAmount: 0,
        brakeLightAmount: 0,
        reverseLightAmount: 0,
      } satisfies VehicleActorState,
    ]),
  );
}

const inactiveVehicleEngineState: VehicleEngineState = {
  active: false,
  speedNormalized: 0,
  throttleAmount: 0,
  slipAmount: 0,
  handbrake: false,
  reversing: false,
  brakeAmount: 0,
};

function applyYawToOffset(offset: Vector3Like, rotationY: number) {
  return new THREE.Vector3(offset.x, offset.y, offset.z).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    rotationY,
  );
}

function getSceneBaseColors(scene: WorldLevelConfig) {
  if (scene.sceneId === "tulpanfarmen-farm") {
    return {
      sky: "#b8e5ff",
      ground: "#78b85c",
      accent: "#e85d8d",
    };
  }

  if (scene.kind === "farm") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#a9d7ee",
        ground: "#6ea388",
        accent: "#48789c",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#c4d9cd",
        ground: "#6f8f58",
        accent: "#8b5f3f",
      };
    }
  }

  if (scene.kind === "toilet") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#bfd2e6",
        ground: "#6d8d7f",
        accent: "#8d6c53",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#d0dde0",
        ground: "#688454",
        accent: "#7f6043",
      };
    }
  }

  if (scene.kind === "reveal") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#2e4052",
        ground: "#5e645d",
        accent: "#c9a86a",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#314237",
        ground: "#5f6252",
        accent: "#d9b66d",
      };
    }
  }

  switch (scene.kind) {
    case "overworld":
      return {
        sky: "#c9e9ff",
        ground: "#83b565",
        accent: "#d2a65b",
      };
    case "farm":
      return {
        sky: "#a9dfff",
        ground: "#8cbc66",
        accent: "#d56a46",
      };
    case "toilet":
      return {
        sky: "#c7d7f0",
        ground: "#7ca760",
        accent: "#a06f4a",
      };
    case "reveal":
      return {
        sky: "#3b3b46",
        ground: "#6d6557",
        accent: "#f2c96d",
      };
    default:
      return {
        sky: "#d9eef9",
        ground: "#88b567",
        accent: "#cb8d5b",
      };
  }
}

function getInteractableSeed(interactable: WorldInteractable) {
  return interactable.id.split("").reduce((total, character, index) => total + character.charCodeAt(0) * (index + 1), 0);
}

function getOverworldTeaserPalette(interactable: WorldInteractable) {
  const seed = getInteractableSeed(interactable);
  const paletteIndex = Math.floor(seededNoise(seed + 1.3) * 5);
  const palettes = [
    { body: "#ab5f41", roof: "#6d3d30", trim: "#eadbc2", field: "#8fb768", scale: 0.5 },
    { body: "#8d6f58", roof: "#55453c", trim: "#e6dccd", field: "#84ad61", scale: 0.48 },
    { body: "#7a8f52", roof: "#4f5f38", trim: "#edf0db", field: "#90bb6c", scale: 0.52 },
    { body: "#b07a4d", roof: "#6f4f34", trim: "#f2e6cf", field: "#8aa962", scale: 0.47 },
    { body: "#4e7e96", roof: "#365565", trim: "#dbeaf1", field: "#85b067", scale: 0.49 },
  ] as const;

  return palettes[paletteIndex] ?? palettes[0];
}

function getOverworldRoadStyle(startId: string, endId: string) {
  const isFarmDriveway = startId.includes("ow-farm-") || endId.includes("ow-farm-");
  const isHubLink =
    startId === "ow-start" ||
    endId === "ow-start" ||
    startId === "ow-volvo" ||
    endId === "ow-volvo" ||
    startId.startsWith("ow-") && !startId.includes("grid") && !startId.includes("farm") ||
    endId.startsWith("ow-") && !endId.includes("grid") && !endId.includes("farm");

  if (isFarmDriveway) {
    return {
      width: 1.5,
      color: "#d0bb90",
      shoulderColor: "#907655",
    };
  }

  if (isHubLink) {
    return {
      width: 2.4,
      color: "#ceb288",
      shoulderColor: "#8e7355",
    };
  }

  return {
    width: 2.05,
    color: "#c8ad83",
    shoulderColor: "#866d50",
  };
}

function ActorFigure({
  primaryColor,
  secondaryColor,
  isWalking,
  avatarStyle,
  jumpAmountRef,
  hairStyle = "default",
  eyeStyle = "default",
  foreheadStar = false,
  scale = 1,
  pose = "default",
}: {
  primaryColor: string;
  secondaryColor: string;
  isWalking: boolean;
  avatarStyle: "human" | "hen" | "unicorn" | "trex";
  jumpAmountRef?: { current: number };
  hairStyle?: "default" | "sweptLong" | "hamnaLong";
  eyeStyle?: "default" | "rainbow";
  foreheadStar?: boolean;
  scale?: number;
  pose?: "default" | "hug";
}) {
  const groupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);
  const hasSweptHair = hairStyle === "sweptLong";
  const hasHamnaHair = hairStyle === "hamnaLong";
  const isHugPose = pose === "hug";
  const isHen = avatarStyle === "hen";
  const isUnicorn = avatarStyle === "unicorn";
  const isTrex = avatarStyle === "trex";

  useFrame(({ clock }) => {
    if (!groupRef.current) {
      return;
    }

    const t = clock.getElapsedTime();
    const walkSwing = isWalking ? Math.sin(t * 8.4) : Math.sin(t * 2.2) * 0.12;
    const jumpAmount = jumpAmountRef?.current ?? 0;
    const jumpPose = Math.min(1, jumpAmount / 0.86);
    const cuddleBounce = isHugPose ? Math.sin(t * 6.2) * 0.03 : 0;
    groupRef.current.position.y = isWalking
      ? Math.abs(Math.sin(t * 8.4)) * 0.07
      : Math.sin(t * 2.2) * 0.02 + cuddleBounce;
    groupRef.current.rotation.y = isWalking ? Math.sin(t * 6) * 0.04 : isHugPose ? 0.03 : 0;
    groupRef.current.rotation.x = isHen ? -jumpPose * 0.08 : 0;
    groupRef.current.rotation.z = isHen ? Math.sin(t * (jumpPose > 0 ? 16 : 3.4)) * 0.05 * jumpPose : 0;

    if (isUnicorn) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 : Math.sin(t * 2.8) * 0.04 + jumpPose * 0.08;
        headRef.current.rotation.z = isWalking ? Math.sin(t * 4.4) * 0.05 : Math.sin(t * 2.2) * 0.03;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose ? -0.18 : walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose ? -0.14 : -walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.16 : -walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.12 : walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (tailRef.current) {
        tailRef.current.rotation.x = -0.38 + Math.sin(t * 3.6) * 0.07;
        tailRef.current.rotation.y = Math.sin(t * 2.8) * 0.08;
      }

      return;
    }

    if (isTrex) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.16 : Math.sin(t * 3.1) * 0.05 + jumpPose * 0.06;
        headRef.current.rotation.z = isWalking ? Math.sin(t * 4.8) * 0.03 : Math.sin(t * 2.1) * 0.02;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose ? -0.56 : 0.42 + walkSwing * 0.18 - jumpPose * 0.18;
        leftArmRef.current.rotation.z = isHugPose ? 0.32 : 0.12;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose ? -0.56 : 0.42 - walkSwing * 0.18 - jumpPose * 0.18;
        rightArmRef.current.rotation.z = isHugPose ? -0.32 : -0.12;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.08 : -walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.08 : walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (tailRef.current) {
        tailRef.current.rotation.y = -0.16 + Math.sin(t * 3.5) * 0.12;
        tailRef.current.rotation.z = Math.sin(t * 2.7) * 0.06;
      }

      if (jawRef.current) {
        jawRef.current.rotation.x = isHugPose ? 0.12 : 0.05 + Math.max(0, Math.sin(t * 2.6)) * 0.08;
      }

      return;
    }

    if (!isHen) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 + Math.sin(t * 5.6) * 0.03 : jumpPose * 0.12;
        headRef.current.rotation.z = isHugPose
          ? -0.12 + Math.sin(t * 5.2) * 0.02
          : -0.04 + (isWalking ? Math.sin(t * 4.6) * 0.03 : Math.sin(t * 2.4) * 0.04);
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4) * 0.06
          : walkSwing * 0.42 - jumpPose * 1.05;
        leftArmRef.current.rotation.y = isHugPose ? -0.18 : 0;
        leftArmRef.current.rotation.z = isHugPose ? 0.96 : 0;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4 + 0.45) * 0.06
          : -walkSwing * 0.42 - jumpPose * 1.05;
        rightArmRef.current.rotation.y = isHugPose ? 0.18 : 0;
        rightArmRef.current.rotation.z = isHugPose ? -0.96 : 0;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2) * 0.02
          : -walkSwing * 0.3 + jumpPose * 0.64;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2 + 0.35) * 0.02
          : walkSwing * 0.3 + jumpPose * 0.64;
      }
    }
  });

  if (isHen) {
    return (
      <group ref={groupRef} scale={scale}>
        <mesh position={[0, 1, 0]} scale={[1, 0.92, 1.08]} castShadow>
          <sphereGeometry args={[0.55, 20, 20]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0.45, 1.25, 0.1]} scale={[1.04, 0.94, 0.92]} castShadow>
          <sphereGeometry args={[0.3, 18, 18]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0.06, 1.02, 0.36]} rotation={[0, 0, -0.4]} castShadow>
          <sphereGeometry args={[0.22, 14, 14]} />
          <meshStandardMaterial color="#f2e4cf" />
        </mesh>
        <mesh position={[0.06, 1.02, -0.36]} rotation={[0, 0, 0.4]} castShadow>
          <sphereGeometry args={[0.22, 14, 14]} />
          <meshStandardMaterial color="#f2e4cf" />
        </mesh>
        <mesh position={[0.78, 1.2, 0.1]} rotation={[0, 0, -0.4]} castShadow>
          <coneGeometry args={[0.16, 0.38, 4]} />
          <meshStandardMaterial color="#e39b3f" />
        </mesh>
        <mesh position={[0.59, 1.33, 0.13]} castShadow>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshStandardMaterial color="#241d16" />
        </mesh>
        <mesh position={[0.59, 1.33, -0.03]} castShadow>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshStandardMaterial color="#241d16" />
        </mesh>
        <mesh position={[0.56, 1.14, 0.06]} scale={[1, 1.24, 0.74]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#cf544b" />
        </mesh>
        <mesh position={[-0.42, 1.18, -0.08]} rotation={[0.1, 0, 0.7]} castShadow>
          <coneGeometry args={[0.14, 0.42, 4]} />
          <meshStandardMaterial color="#cf544b" />
        </mesh>
        <mesh position={[-0.56, 1.18, 0.18]} rotation={[0, 0, 0.9]} castShadow>
          <coneGeometry args={[0.13, 0.34, 4]} />
          <meshStandardMaterial color="#fff5e6" />
        </mesh>
        <mesh position={[-0.54, 1.1, -0.18]} rotation={[0, 0, 0.85]} castShadow>
          <coneGeometry args={[0.12, 0.3, 4]} />
          <meshStandardMaterial color="#fff5e6" />
        </mesh>
        <mesh position={[0.2, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.5, 8]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[-0.1, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.5, 8]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
      </group>
    );
  }

  if (isUnicorn) {
    return (
      <group ref={groupRef} scale={scale}>
        <group ref={tailRef} position={[0, 1.26, -0.82]}>
          <mesh rotation={[-0.38, 0, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.48, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
        </group>
        <mesh position={[0, 1.16, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <capsuleGeometry args={[0.31, 0.78, 6, 12]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[0, 1.2, 0.04]} castShadow>
          <capsuleGeometry args={[0.2, 0.5, 6, 12]} />
          <meshStandardMaterial color="#fef4ff" />
        </mesh>
        <group ref={leftArmRef} position={[-0.24, 0.72, 0.34]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.24, 0.72, 0.34]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={leftLegRef} position={[-0.24, 0.72, -0.32]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.24, 0.72, -0.32]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={headRef} position={[0, 1.72, 0.62]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.22, 0.34, 6, 12]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <mesh position={[0, -0.18, -0.36]} rotation={[0.68, 0, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.48, 4, 8]} />
            <meshStandardMaterial color="#fef4ff" />
          </mesh>
          <mesh position={[0, 0.2, -0.12]} rotation={[0.28, 0, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.46, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[0, 0.48, 0.02]} rotation={[0.2, 0, 0]} castShadow>
            <coneGeometry args={[0.08, 0.42, 6]} />
            <meshStandardMaterial color={secondaryColor} emissive={secondaryColor} emissiveIntensity={0.22} />
          </mesh>
          <mesh position={[-0.16, 0.1, 0.04]} rotation={[0, 0, -0.36]} castShadow>
            <capsuleGeometry args={[0.06, 0.18, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[0.16, 0.1, 0.04]} rotation={[0, 0, 0.36]} castShadow>
            <capsuleGeometry args={[0.06, 0.18, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[-0.09, 0.05, 0.2]} castShadow>
            <sphereGeometry args={[0.034, 10, 10]} />
            <meshStandardMaterial color="#23303b" />
          </mesh>
          <mesh position={[0.09, 0.05, 0.2]} castShadow>
            <sphereGeometry args={[0.034, 10, 10]} />
            <meshStandardMaterial color="#23303b" />
          </mesh>
        </group>
      </group>
    );
  }

  if (isTrex) {
    return (
      <group ref={groupRef} scale={scale}>
        <group ref={tailRef} position={[0, 1.36, -0.78]}>
          <mesh rotation={[0.08, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.12, 0.78, 6, 10]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
        </group>
        <group position={[0, 0.12, 0]}>
          <group ref={leftLegRef} position={[-0.18, 0.5, 0.04]}>
            <mesh position={[0, 0.42, 0]} castShadow>
              <capsuleGeometry args={[0.12, 0.54, 4, 8]} />
              <meshStandardMaterial color="#5d4332" />
            </mesh>
            <mesh position={[0.02, 0.02, 0.16]} castShadow>
              <boxGeometry args={[0.22, 0.12, 0.36]} />
              <meshStandardMaterial color="#463328" />
            </mesh>
          </group>
          <group ref={rightLegRef} position={[0.18, 0.5, -0.04]}>
            <mesh position={[0, 0.42, 0]} castShadow>
              <capsuleGeometry args={[0.12, 0.54, 4, 8]} />
              <meshStandardMaterial color="#5d4332" />
            </mesh>
            <mesh position={[0.02, 0.02, 0.16]} castShadow>
              <boxGeometry args={[0.22, 0.12, 0.36]} />
              <meshStandardMaterial color="#463328" />
            </mesh>
          </group>
        </group>
        <mesh position={[0, 1.54, -0.04]} rotation={[0.18, 0, 0]} castShadow>
          <capsuleGeometry args={[0.36, 0.94, 6, 12]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[0, 1.5, 0.2]} castShadow>
          <capsuleGeometry args={[0.2, 0.48, 6, 10]} />
          <meshStandardMaterial color="#a7c96f" />
        </mesh>
        <group ref={leftArmRef} position={[-0.3, 1.54, 0.3]}>
          <mesh position={[0, -0.1, 0.02]} rotation={[0, 0, 0.18]} castShadow>
            <capsuleGeometry args={[0.05, 0.18, 4, 8]} />
            <meshStandardMaterial color="#93b861" />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.3, 1.54, 0.3]}>
          <mesh position={[0, -0.1, 0.02]} rotation={[0, 0, -0.18]} castShadow>
            <capsuleGeometry args={[0.05, 0.18, 4, 8]} />
            <meshStandardMaterial color="#93b861" />
          </mesh>
        </group>
        <group ref={headRef} position={[0, 2.14, 0.46]}>
          <mesh position={[0, 0.06, 0.08]} rotation={[0.08, 0, 0]} castShadow>
            <capsuleGeometry args={[0.28, 0.62, 6, 12]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <mesh position={[0, -0.08, 0.42]} castShadow>
            <boxGeometry args={[0.48, 0.22, 0.44]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <group ref={jawRef} position={[0, -0.14, 0.4]}>
            <mesh position={[0, -0.03, 0.03]} castShadow>
              <boxGeometry args={[0.44, 0.12, 0.38]} />
              <meshStandardMaterial color="#d6e6af" />
            </mesh>
          </group>
          <mesh position={[-0.12, 0.12, 0.28]} castShadow>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#1e2517" />
          </mesh>
          <mesh position={[0.12, 0.12, 0.28]} castShadow>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#1e2517" />
          </mesh>
          <mesh position={[-0.12, 0.12, 0.31]} castShadow>
            <sphereGeometry args={[0.01, 8, 8]} />
            <meshStandardMaterial color="#fffce9" />
          </mesh>
          <mesh position={[0.12, 0.12, 0.31]} castShadow>
            <sphereGeometry args={[0.01, 8, 8]} />
            <meshStandardMaterial color="#fffce9" />
          </mesh>
        </group>
      </group>
    );
  }

  return (
    <group ref={groupRef} scale={scale}>
      <group position={[0, 0.22, 0]}>
        <group ref={leftLegRef} position={[-0.18, 0.46, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.44, 4, 8]} />
            <meshStandardMaterial color="#3f342c" />
          </mesh>
          <mesh position={[0, -0.02, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.12, 0.34]} />
            <meshStandardMaterial color="#2d251f" />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.18, 0.46, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.44, 4, 8]} />
            <meshStandardMaterial color="#3f342c" />
          </mesh>
          <mesh position={[0, -0.02, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.12, 0.34]} />
            <meshStandardMaterial color="#2d251f" />
          </mesh>
        </group>
      </group>
      <mesh position={[0, 1.02, 0]} castShadow>
        <boxGeometry args={[0.64, 0.32, 0.42]} />
        <meshStandardMaterial color="#47372c" />
      </mesh>
      <mesh position={[0, 1.56, 0]} castShadow>
        <capsuleGeometry args={[0.34, 0.74, 6, 12]} />
        <meshStandardMaterial color={primaryColor} />
      </mesh>
      <mesh position={[0, 1.46, 0.08]} castShadow>
        <boxGeometry args={[0.56, 0.42, 0.18]} />
        <meshStandardMaterial color="#f0e4d0" />
      </mesh>
      <mesh position={[0, 1.94, 0]} castShadow>
        <boxGeometry args={[0.88, 0.16, 0.36]} />
        <meshStandardMaterial color={secondaryColor} />
      </mesh>
      <group ref={leftArmRef} position={[-0.46, 1.76, 0]}>
        <mesh position={[0, -0.26, 0]} castShadow rotation={[0, 0, 0.12]}>
          <capsuleGeometry args={[0.08, 0.54, 4, 8]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0, -0.62, 0.02]} castShadow rotation={[0, 0, 0.1]}>
          <capsuleGeometry args={[0.07, 0.44, 4, 8]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
      </group>
      <group ref={rightArmRef} position={[0.46, 1.76, 0]}>
        <mesh position={[0, -0.26, 0]} castShadow rotation={[0, 0, -0.12]}>
          <capsuleGeometry args={[0.08, 0.54, 4, 8]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0, -0.62, 0.02]} castShadow rotation={[0, 0, -0.1]}>
          <capsuleGeometry args={[0.07, 0.44, 4, 8]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
      </group>
      <mesh position={[0, 2.22, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.12, 10]} />
        <meshStandardMaterial color="#efcfb5" />
      </mesh>
      <group ref={headRef} position={[0, 2.54, 0.02]}>
        <mesh castShadow>
          <sphereGeometry args={[0.34, 18, 18]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
        {hasHamnaHair ? (
          <>
            <mesh position={[0.01, 0.16, -0.04]} scale={[1.08, 1.26, 1.04]} castShadow>
              <sphereGeometry args={[0.37, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.01, 0.36, 0.08]} rotation={[0, 0, -0.03]} castShadow>
              <boxGeometry args={[0.74, 0.13, 0.64]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[-0.26, -0.08, -0.03]} rotation={[0, 0, 0.14]} castShadow>
              <capsuleGeometry args={[0.09, 0.62, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.26, -0.08, -0.03]} rotation={[0, 0, -0.14]} castShadow>
              <capsuleGeometry args={[0.09, 0.62, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0, -0.18, -0.09]} castShadow>
              <capsuleGeometry args={[0.12, 0.9, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        ) : hasSweptHair ? (
          <>
            <mesh position={[0.02, 0.16, -0.04]} scale={[1.06, 1.2, 1.02]} castShadow>
              <sphereGeometry args={[0.36, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.02, 0.33, 0.08]} rotation={[0, 0, -0.08]} castShadow>
              <boxGeometry args={[0.7, 0.12, 0.6]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[-0.23, -0.02, -0.02]} rotation={[0, 0, 0.24]} castShadow>
              <capsuleGeometry args={[0.08, 0.38, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.22, -0.03, -0.02]} rotation={[0, 0, -0.34]} castShadow>
              <capsuleGeometry args={[0.08, 0.46, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        ) : (
          <>
            <mesh position={[0, 0.2, 0.02]} castShadow>
              <sphereGeometry args={[0.35, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0, 0.36, 0.04]} castShadow>
              <boxGeometry args={[0.76, 0.12, 0.62]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        )}
        <mesh position={[0.12, -0.02, 0.3]} castShadow>
          <boxGeometry args={[0.08, 0.12, 0.08]} />
          <meshStandardMaterial color="#ddb89d" />
        </mesh>
        {eyeStyle === "rainbow" ? (
          <>
            <mesh position={[-0.1, 0.04, 0.282]} castShadow>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#fffaf2" />
            </mesh>
            <mesh position={[0.1, 0.04, 0.282]} castShadow>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#fffaf2" />
            </mesh>
            <mesh position={[-0.1, 0.04, 0.314]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#67a8ff" emissive="#67a8ff" emissiveIntensity={0.22} />
            </mesh>
            <mesh position={[0.1, 0.04, 0.314]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#67a8ff" emissive="#67a8ff" emissiveIntensity={0.22} />
            </mesh>
            <mesh position={[-0.118, 0.056, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ff6487" />
            </mesh>
            <mesh position={[-0.085, 0.03, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ffd45d" />
            </mesh>
            <mesh position={[-0.1, 0.066, 0.324]} castShadow>
              <sphereGeometry args={[0.01, 8, 8]} />
              <meshStandardMaterial color="#72da8b" />
            </mesh>
            <mesh position={[0.082, 0.056, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ff6487" />
            </mesh>
            <mesh position={[0.115, 0.03, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ffd45d" />
            </mesh>
            <mesh position={[0.1, 0.066, 0.324]} castShadow>
              <sphereGeometry args={[0.01, 8, 8]} />
              <meshStandardMaterial color="#72da8b" />
            </mesh>
          </>
        ) : (
          <>
            <mesh position={[-0.1, 0.04, 0.28]} castShadow>
              <sphereGeometry args={[0.04, 10, 10]} />
              <meshStandardMaterial color="#231d18" />
            </mesh>
            <mesh position={[0.1, 0.04, 0.28]} castShadow>
              <sphereGeometry args={[0.04, 10, 10]} />
              <meshStandardMaterial color="#231d18" />
            </mesh>
          </>
        )}
        {foreheadStar ? (
          <mesh position={[0, 0.16, 0.314]} rotation={[Math.PI / 4, 0, 0]} castShadow>
            <octahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#ffd54f" emissive="#ffd54f" emissiveIntensity={0.24} />
          </mesh>
        ) : null}
        <mesh position={[0, -0.12, 0.28]} castShadow>
          <boxGeometry args={[0.16, 0.04, 0.04]} />
          <meshStandardMaterial color="#9a6150" />
        </mesh>
      </group>
      <mesh position={[0, 2.86, -0.04]} castShadow>
        <boxGeometry args={[0.82, 0.08, 0.22]} />
        <meshStandardMaterial color="#d7c7ad" />
      </mesh>
    </group>
  );
}

interface ActiveOnkiSequence {
  id: string;
  appearance: OnkiAppearance;
  beats: OnkiBehaviorBeat[];
  observation: OnkiObservation;
  startedAtMs: number;
  kind: "sighting" | "reveal";
  observationTriggered: boolean;
  soundCueBeatIndexes: number[];
}

function OnkiActorEntity({
  scene,
  playerPositionRef,
  observedOnkiMomentIds,
  onOnkiObservation,
  onOnkiSoundCue,
}: {
  scene: WorldLevelConfig;
  playerPositionRef: { current: THREE.Vector3 };
  observedOnkiMomentIds: string[];
  onOnkiObservation: (observation: OnkiObservation) => void;
  onOnkiSoundCue: (soundCue: OnkiSoundCue) => void;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Mesh>(null);
  const legRefs = useRef<Array<THREE.Mesh | null>>([]);
  const skinMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const accentMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const hoofMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const detailMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const activeSequenceRef = useRef<ActiveOnkiSequence | null>(null);
  const sightingCooldownsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    activeSequenceRef.current = null;
    sightingCooldownsRef.current = {};
  }, [scene.sceneId]);

  useFrame(({ clock }, delta) => {
    const actor = scene.onkiActor;
    const root = groupRef.current;

    if (!actor || !root) {
      if (root) {
        root.visible = false;
      }
      return;
    }

    const nowMs = clock.elapsedTime * 1000;
    const activeSequence = activeSequenceRef.current;

    if (scene.kind === "reveal" && actor.reveal) {
      if (!activeSequence || activeSequence.kind !== "reveal") {
        activeSequenceRef.current = {
          id: actor.reveal.observation.id,
          appearance: actor.reveal.appearance ?? "solid",
          beats: actor.reveal.beats,
          observation: actor.reveal.observation,
          startedAtMs: nowMs,
          kind: "reveal",
          observationTriggered: false,
          soundCueBeatIndexes: [],
        };
      }
    } else if (scene.kind === "farm" && actor.sightings?.length) {
      const currentSequence = activeSequenceRef.current;
      if (currentSequence && currentSequence.kind === "sighting") {
        const sequenceDuration = getOnkiSequenceDuration(currentSequence.beats);
        if (nowMs - currentSequence.startedAtMs >= sequenceDuration) {
          sightingCooldownsRef.current[currentSequence.id] = nowMs;
          activeSequenceRef.current = null;
        }
      }

      if (!activeSequenceRef.current) {
        const playerPosition = toVectorLike(playerPositionRef.current);
        const sightingToTrigger = actor.sightings.find((sighting) => {
          const cooldownStartedAt = sightingCooldownsRef.current[sighting.id] ?? -Infinity;
          return (
            distanceBetweenPosition(playerPosition, sighting.triggerPosition) <= sighting.triggerRadius &&
            nowMs - cooldownStartedAt >= sighting.cooldownMs
          );
        });

        if (sightingToTrigger) {
          activeSequenceRef.current = {
            id: sightingToTrigger.id,
            appearance: sightingToTrigger.appearance ?? "solid",
            beats: sightingToTrigger.beats,
            observation: sightingToTrigger.observation,
            startedAtMs: nowMs,
            kind: "sighting",
            observationTriggered: false,
            soundCueBeatIndexes: [],
          };
        }
      }
    } else {
      activeSequenceRef.current = null;
    }

    const sequence = activeSequenceRef.current;
    if (!sequence) {
      root.visible = false;
      return;
    }

    const sequenceDuration = getOnkiSequenceDuration(sequence.beats);
    const elapsedMs =
      sequence.kind === "reveal"
        ? Math.min(nowMs - sequence.startedAtMs, sequenceDuration)
        : nowMs - sequence.startedAtMs;
    const pose = sampleOnkiBeatSequence(sequence.beats, elapsedMs);

    if (!pose) {
      root.visible = false;
      return;
    }

    const currentBeat = sequence.beats[pose.beatIndex];
    if (
      currentBeat.soundCue &&
      !sequence.soundCueBeatIndexes.includes(pose.beatIndex)
    ) {
      sequence.soundCueBeatIndexes.push(pose.beatIndex);
      onOnkiSoundCue(currentBeat.soundCue);
    }

    if (
      !sequence.observationTriggered &&
      !observedOnkiMomentIds.includes(sequence.observation.id) &&
      pose.totalProgress >= 0.24
    ) {
      sequence.observationTriggered = true;
      onOnkiObservation(sequence.observation);
    }

    const appearanceOpacity =
      sequence.appearance === "silhouette" ? 0.82 : sequence.appearance === "blur" ? 0.72 : 1;
    const visibility = Math.max(0, Math.min(1, pose.visibility * appearanceOpacity));
    root.visible = visibility > 0.04;

    const palette =
      sequence.appearance === "silhouette"
        ? {
            skin: "#32424f",
            accent: "#546475",
            hoof: "#23303a",
            detail: "#1e2730",
            emissive: "#7f93a6",
            emissiveIntensity: 0.12,
          }
        : sequence.appearance === "blur"
          ? {
              skin: "#e8b1b5",
              accent: "#f5d3d3",
              hoof: "#9d6d59",
              detail: "#71483d",
              emissive: "#d88a95",
              emissiveIntensity: 0.16,
            }
          : {
              skin: "#e4a7ac",
              accent: "#f5c9cb",
              hoof: "#8a6556",
              detail: "#3e2b22",
              emissive: "#000000",
              emissiveIntensity: 0,
            };

    const materials = [
      ...skinMaterialsRef.current,
      ...accentMaterialsRef.current,
      ...hoofMaterialsRef.current,
      ...detailMaterialsRef.current,
    ];
    materials.forEach((material) => {
      material.transparent = true;
      material.opacity = visibility;
      material.depthWrite = visibility > 0.4;
    });
    skinMaterialsRef.current.forEach((material) => {
      material.color.set(palette.skin);
      material.emissive.set(palette.emissive);
      material.emissiveIntensity = palette.emissiveIntensity;
    });
    accentMaterialsRef.current.forEach((material) => {
      material.color.set(palette.accent);
      material.emissive.set(palette.emissive);
      material.emissiveIntensity = palette.emissiveIntensity * 0.75;
    });
    hoofMaterialsRef.current.forEach((material) => {
      material.color.set(palette.hoof);
      material.emissive.set("#000000");
      material.emissiveIntensity = 0;
    });
    detailMaterialsRef.current.forEach((material) => {
      material.color.set(palette.detail);
      material.emissive.set("#000000");
      material.emissiveIntensity = 0;
    });

    const t = clock.getElapsedTime();
    let lift = 0.03;
    let headPitch = -0.08;
    let headLift = 0;
    let headForward = 0;
    let bodyRoll = 0;
    let tailSwing = Math.sin(t * 6) * 0.14;
    let legSwing = 0;
    let crouch = 1;

    switch (pose.state as OnkiBehaviorState) {
      case "sniff":
        lift = 0.02 + Math.sin(t * 5.5) * 0.02;
        headPitch = -0.35 + Math.sin(t * 8.5) * 0.1;
        headForward = 0.08;
        tailSwing = Math.sin(t * 10) * 0.18;
        break;
      case "wander":
        lift = 0.05 + Math.abs(Math.sin(t * 7.8)) * 0.08;
        headPitch = -0.14;
        bodyRoll = Math.sin(t * 7.8) * 0.08;
        legSwing = Math.sin(t * 7.8) * 0.7;
        tailSwing = Math.sin(t * 12) * 0.28;
        break;
      case "peek":
        lift = 0.06 + Math.sin(t * 4.6) * 0.015;
        headPitch = -0.22;
        headLift = 0.04;
        headForward = 0.12;
        crouch = 0.92;
        tailSwing = Math.sin(t * 9) * 0.12;
        break;
      case "startled":
        lift = 0.08 + Math.abs(Math.sin(t * 12.5)) * 0.12;
        headPitch = -0.48;
        bodyRoll = Math.sin(t * 12.5) * 0.1;
        legSwing = Math.sin(t * 12.5) * 0.9;
        tailSwing = Math.sin(t * 18) * 0.36;
        break;
      case "hide":
        lift = -0.06 + Math.sin(t * 3.2) * 0.01;
        headPitch = 0.18;
        crouch = 0.76;
        tailSwing = Math.sin(t * 5.2) * 0.06;
        break;
      case "idle":
      default:
        lift = 0.03 + Math.sin(t * 2.4) * 0.03;
        headPitch = -0.08 + Math.sin(t * 3.2) * 0.03;
        bodyRoll = Math.sin(t * 2.6) * 0.03;
        tailSwing = Math.sin(t * 8.2) * 0.16;
        break;
    }

    root.position.lerp(
      new THREE.Vector3(pose.position.x, pose.position.y + 0.05 + lift, pose.position.z),
      Math.min(1, delta * 8),
    );
    root.rotation.y = lerpAngle(root.rotation.y, pose.facing, Math.min(1, delta * 8));
    root.scale.set(actor.scale, actor.scale * crouch, actor.scale);

    if (bodyRef.current) {
      bodyRef.current.rotation.z = bodyRoll;
    }

    if (headRef.current) {
      headRef.current.position.set(0.86 + headForward, 1.05 + headLift, 0.02);
      headRef.current.rotation.z = headPitch;
    }

    if (tailRef.current) {
      tailRef.current.rotation.z = 0.9 + tailSwing;
    }

    legRefs.current.forEach((leg, index) => {
      if (!leg) {
        return;
      }

      leg.rotation.x = index % 2 === 0 ? legSwing : -legSwing;
    });
  });

  function registerMaterial(
    collectionRef: { current: THREE.MeshStandardMaterial[] },
    material: THREE.MeshStandardMaterial | null,
  ) {
    if (!material || collectionRef.current.includes(material)) {
      return;
    }

    collectionRef.current.push(material);
  }

  function setLegRef(index: number, value: THREE.Mesh | null) {
    legRefs.current[index] = value;
  }

    return (
    <group ref={groupRef}>
      <group ref={bodyRef} position={[0, 0.95, 0]}>
        <mesh scale={[1.22, 0.82, 0.94]} castShadow>
          <sphereGeometry args={[0.72, 20, 20]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[-0.46, -0.02, 0]} scale={[0.86, 0.72, 0.82]} castShadow>
          <sphereGeometry args={[0.44, 18, 18]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[0.48, 0.02, 0]} scale={[0.84, 0.74, 0.82]} castShadow>
          <sphereGeometry args={[0.46, 18, 18]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[0, -0.12, 0]} scale={[0.92, 0.52, 0.74]} castShadow>
          <sphereGeometry args={[0.48, 16, 16]} />
          <meshStandardMaterial ref={(value) => registerMaterial(accentMaterialsRef, value)} color="#f5c9cb" />
        </mesh>
      </group>
      <group ref={headRef} position={[0.86, 1.05, 0.02]}>
        <mesh scale={[0.96, 0.84, 0.84]} castShadow>
          <sphereGeometry args={[0.44, 18, 18]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[0.06, 0.28, 0.22]} rotation={[0, 0, -0.52]} castShadow>
          <coneGeometry args={[0.14, 0.32, 4]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[0.06, 0.28, -0.2]} rotation={[0, 0, -0.26]} castShadow>
          <coneGeometry args={[0.14, 0.32, 4]} />
          <meshStandardMaterial ref={(value) => registerMaterial(skinMaterialsRef, value)} color="#e4a7ac" />
        </mesh>
        <mesh position={[0.42, -0.04, 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.2, 0.18, 0.34, 18]} />
          <meshStandardMaterial ref={(value) => registerMaterial(accentMaterialsRef, value)} color="#f5c9cb" />
        </mesh>
        <mesh position={[0.53, -0.05, 0.08]} castShadow>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial ref={(value) => registerMaterial(detailMaterialsRef, value)} color="#3e2b22" />
        </mesh>
        <mesh position={[0.53, -0.05, -0.04]} castShadow>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial ref={(value) => registerMaterial(detailMaterialsRef, value)} color="#3e2b22" />
        </mesh>
        <mesh position={[0.18, 0.08, 0.17]} castShadow>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial ref={(value) => registerMaterial(detailMaterialsRef, value)} color="#3e2b22" />
        </mesh>
        <mesh position={[0.18, 0.08, -0.13]} castShadow>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial ref={(value) => registerMaterial(detailMaterialsRef, value)} color="#3e2b22" />
        </mesh>
      </group>
      <mesh ref={tailRef} position={[-0.72, 1.18, 0]} rotation={[0, 0, 0.9]} castShadow>
        <torusGeometry args={[0.14, 0.035, 8, 16]} />
        <meshStandardMaterial ref={(value) => registerMaterial(hoofMaterialsRef, value)} color="#8a6556" />
      </mesh>
      {[
        [-0.42, 0.22, 0.24],
        [-0.08, 0.22, -0.24],
        [0.32, 0.22, 0.24],
        [0.66, 0.22, -0.24],
      ].map((position, index) => (
        <mesh
          // Legs alternate front/back swing so wander and startled reads better.
          key={index}
          ref={(value) => setLegRef(index, value)}
          position={position as [number, number, number]}
          castShadow
        >
          <cylinderGeometry args={[0.1, 0.1, 0.36, 8]} />
          <meshStandardMaterial ref={(value) => registerMaterial(hoofMaterialsRef, value)} color="#8a6556" />
        </mesh>
      ))}
    </group>
  );
}

function Volvo240({
  vehicle,
  state,
  occupied,
  driverColor,
  onClick,
}: {
  vehicle: VehicleActorConfig;
  state: VehicleActorState;
  occupied: boolean;
  driverColor: string;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const shellRef = useRef<THREE.Group>(null);
  const wheelSteerRefs = useRef<Array<THREE.Group | null>>([]);
  const wheelSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const dustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const dustMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const frontLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rearLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const reverseLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

  useFrame((_, delta) => {
    if (rootRef.current) {
      rootRef.current.position.set(state.position.x, state.position.y + 0.08, state.position.z);
      rootRef.current.rotation.y = state.rotationY;
    }

    if (shellRef.current) {
      shellRef.current.position.y = THREE.MathUtils.lerp(
        shellRef.current.position.y,
        Math.min(0.07, Math.abs(state.speed) * 0.006) + state.handbrakeAmount * 0.025,
        Math.min(1, delta * 8),
      );
      shellRef.current.rotation.z = THREE.MathUtils.lerp(
        shellRef.current.rotation.z,
        state.bodyRoll,
        Math.min(1, delta * 8),
      );
      shellRef.current.rotation.x = THREE.MathUtils.lerp(
        shellRef.current.rotation.x,
        -Math.min(0.06, Math.abs(state.speed) * 0.0035) + state.handbrakeAmount * 0.02,
        Math.min(1, delta * 6),
      );
    }

    wheelSteerRefs.current.forEach((wheelRef, index) => {
      if (wheelRef) {
        wheelRef.rotation.y = index < 2 ? state.steerAngle : 0;
      }
    });

    wheelSpinRefs.current.forEach((wheelRef) => {
      if (wheelRef) {
        wheelRef.rotation.x = state.wheelSpin;
      }
    });

    const dustStrength = Math.min(1, state.driftAmount * 1.18 + state.handbrakeAmount * 0.5);
    dustRefs.current.forEach((dustRef, index) => {
      const material = dustMaterialRefs.current[index];
      if (!dustRef || !material) {
        return;
      }

      dustRef.visible = dustStrength > 0.06;
      dustRef.position.set((index - 1) * 0.88, 0.14 + index * 0.03, -2.05 - index * 0.32);
      dustRef.scale.setScalar(0.48 + dustStrength * 1.18 + index * 0.14);
      material.opacity = dustStrength * (0.2 - index * 0.035);
    });

    const frontLightIntensity =
      occupied ? 0.34 + Math.min(0.24, Math.abs(state.speed) * 0.04) : 0;
    frontLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = frontLightIntensity;
      }
    });

    const rearLightIntensity =
      (occupied ? 0.2 : 0) + state.brakeLightAmount * 1.08;
    rearLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = rearLightIntensity;
      }
    });

    reverseLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = state.reverseLightAmount * 0.9;
      }
    });
  });

  return (
    <group ref={rootRef} onClick={onClick}>
      {[-0.9, 0, 0.9].map((offset, index) => (
        <mesh
          key={`dust-${offset}`}
          ref={(value) => {
            dustRefs.current[index] = value;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <circleGeometry args={[0.7, 16]} />
          <meshStandardMaterial
            ref={(value) => {
              dustMaterialRefs.current[index] = value;
            }}
            color="#d9ccb0"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
      <group ref={shellRef}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.9, 0.62, 5.2]} />
          <meshStandardMaterial color={vehicle.bodyColor} />
        </mesh>
        <mesh position={[0, 1.18, 0.1]} castShadow receiveShadow>
          <boxGeometry args={[2.55, 0.78, 2.65]} />
          <meshStandardMaterial color={vehicle.bodyColor} />
        </mesh>
        <mesh position={[0, 1.15, -0.12]} castShadow>
          <boxGeometry args={[2.36, 0.6, 2.32]} />
          <meshStandardMaterial color="#8eb0bb" transparent opacity={0.56} />
        </mesh>
        <mesh position={[0, 0.4, 2.58]} castShadow>
          <boxGeometry args={[2.7, 0.34, 0.16]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[0, 0.34, -2.58]} castShadow>
          <boxGeometry args={[2.64, 0.26, 0.16]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[-1.22, 0.5, -0.2]} castShadow>
          <boxGeometry args={[0.08, 0.72, 2.9]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[1.22, 0.5, -0.2]} castShadow>
          <boxGeometry args={[0.08, 0.72, 2.9]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        {[
          [-0.78, 0.68, 2.28],
          [0.78, 0.68, 2.28],
        ].map((position, index) => (
          <mesh key={index} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                frontLightMaterialRefs.current[index] = value;
              }}
              color="#f6edb8"
              emissive="#f7ec8d"
              emissiveIntensity={occupied ? 0.34 : 0}
            />
          </mesh>
        ))}
        {[
          [-0.86, 0.38, -2.28],
          [0.86, 0.38, -2.28],
        ].map((position, index) => (
          <mesh key={index} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.13, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                rearLightMaterialRefs.current[index] = value;
              }}
              color="#b53434"
              emissive="#ff4b3b"
              emissiveIntensity={occupied ? 0.2 : 0}
            />
          </mesh>
        ))}
        {[
          [-0.36, 0.34, -2.36],
          [0.36, 0.34, -2.36],
        ].map((position, index) => (
          <mesh key={`reverse-${index}`} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.09, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                reverseLightMaterialRefs.current[index] = value;
              }}
              color="#f5f1df"
              emissive="#fff6cf"
              emissiveIntensity={0}
            />
          </mesh>
        ))}
        {occupied ? (
          <group position={[0, 1.05, 0.18]}>
            <mesh castShadow>
              <capsuleGeometry args={[0.16, 0.34, 4, 10]} />
              <meshStandardMaterial color={driverColor} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial color="#f7cfb4" />
            </mesh>
          </group>
        ) : null}
        {[
          { x: -1.18, z: 1.66, front: true },
          { x: 1.18, z: 1.66, front: true },
          { x: -1.18, z: -1.68, front: false },
          { x: 1.18, z: -1.68, front: false },
        ].map((wheel, index) => (
          <group
            key={index}
            ref={(value) => {
              wheelSteerRefs.current[index] = value;
            }}
            position={[wheel.x, 0.34, wheel.z]}
          >
            <group
              ref={(value) => {
                wheelSpinRefs.current[index] = value;
              }}
            >
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.33, 0.33, 0.34, 18]} />
                <meshStandardMaterial color="#232323" />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.18, 0.18, 0.35, 10]} />
                <meshStandardMaterial color="#a6a6a6" />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}

function GroundPlane({
  scene,
  onGroundClick,
  focusPosition,
}: {
  scene: WorldLevelConfig;
  onGroundClick: (position: Vector3Like) => void;
  focusPosition: Vector3Like;
}) {
  const colors = getSceneBaseColors(scene);

  if (scene.kind === "overworld") {
    const tileSize = 42;
    const tileRadius = 4;
    const centerX = Math.round(focusPosition.x / tileSize) * tileSize;
    const centerZ = Math.round(focusPosition.z / tileSize) * tileSize;
    const tiles: ReactNode[] = [];

    for (let offsetX = -tileRadius; offsetX <= tileRadius; offsetX += 1) {
      for (let offsetZ = -tileRadius; offsetZ <= tileRadius; offsetZ += 1) {
        const tileX = centerX + offsetX * tileSize;
        const tileZ = centerZ + offsetZ * tileSize;
        const tileSeed = seededNoise(tileX * 0.021 + tileZ * 0.017 + 0.8);
        const tileColor = new THREE.Color(colors.ground)
          .offsetHSL(0, -0.02 + tileSeed * 0.03, (tileSeed - 0.5) * 0.06)
          .getStyle();

        tiles.push(
          <mesh
            key={`ground-${tileX}-${tileZ}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[tileX, 0, tileZ]}
            receiveShadow
            onClick={(event) => {
              event.stopPropagation();
              onGroundClick({
                x: event.point.x,
                y: 0,
                z: event.point.z,
              });
            }}
          >
            <planeGeometry args={[tileSize + 4, tileSize + 4, 1, 1]} />
            <meshStandardMaterial color={tileColor} />
          </mesh>,
        );
      }
    }

    return <>{tiles}</>;
  }

  const width = scene.bounds.maxX - scene.bounds.minX;
  const depth = scene.bounds.maxZ - scene.bounds.minZ;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.02, 0]}
      receiveShadow
      onClick={(event) => {
        event.stopPropagation();
        onGroundClick({
          x: event.point.x,
          y: 0,
          z: event.point.z,
        });
      }}
    >
      <planeGeometry args={[width + 10, depth + 10, 1, 1]} />
      <meshStandardMaterial color={colors.ground} />
    </mesh>
  );
}

function Tree({ position, scale = 1 }: { position: [number, number, number]; scale?: number }) {
  const seed = position[0] * 0.63 + position[2] * 0.41 + scale * 1.73;
  const leanX = (seededNoise(seed + 1.1) - 0.5) * 0.08;
  const leanZ = (seededNoise(seed + 2.7) - 0.5) * 0.08;
  const crownRotation = seededNoise(seed + 3.4) * Math.PI * 2;
  const shadowScale = 1 + seededNoise(seed + 4.9) * 0.24;
  const crownTiers = [
    { y: 1.45, radius: 1.12, height: 1.12, dark: "#284e33", light: "#4a7a4e" },
    { y: 2.05, radius: 0.9, height: 1.04, dark: "#2f6039", light: "#5d8d58" },
    { y: 2.62, radius: 0.68, height: 0.9, dark: "#346b3f", light: "#72a365" },
  ] as const;

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.14 * shadowScale, 24]} />
        <meshBasicMaterial color="#22361f" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0.14, 0.03, 0.08]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.8, 20]} />
        <meshBasicMaterial color="#3d5f34" transparent opacity={0.1} />
      </mesh>
      <group rotation={[leanX, crownRotation, leanZ]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.28, 0.38, 0.2, 10]} />
          <meshStandardMaterial color="#65472f" roughness={1} />
        </mesh>
        <mesh position={[0, 0.94, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.2, 1.54, 10]} />
          <meshStandardMaterial color="#7a5836" roughness={1} />
        </mesh>
        {crownTiers.map((tier, index) => {
          const xOffset = (seededNoise(seed + 6.1 + index) - 0.5) * 0.12;
          const zOffset = (seededNoise(seed + 8.8 + index) - 0.5) * 0.12;

          return (
            <group key={`${tier.y}-${tier.radius}`}>
              <mesh position={[xOffset, tier.y, zOffset]} castShadow>
                <coneGeometry args={[tier.radius, tier.height, 14]} />
                <meshStandardMaterial color={tier.dark} roughness={1} />
              </mesh>
              <mesh position={[xOffset * 0.45, tier.y + 0.08, zOffset * 0.45]} castShadow>
                <coneGeometry args={[tier.radius * 0.74, tier.height * 0.76, 14]} />
                <meshStandardMaterial color={tier.light} roughness={0.96} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0, 3.16, 0]} castShadow>
          <coneGeometry args={[0.34, 0.72, 14]} />
          <meshStandardMaterial color="#7cab69" roughness={0.94} />
        </mesh>
      </group>
    </group>
  );
}

const tulipColors = [
  "#e84672",
  "#ff6b4a",
  "#ff9d1e",
  "#ffd447",
  "#f7f1dd",
  "#ff6fa7",
  "#b94de1",
  "#7d5cff",
] as const;

function Tulip({
  position,
  color,
  scale = 1,
  rotationY = 0,
}: {
  position: [number, number, number];
  color: string;
  scale?: number;
  rotationY?: number;
}) {
  const bloomLift = 0.82;

  return (
    <group position={position} scale={scale} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.026, 0.64, 7]} />
        <meshStandardMaterial color="#4b7837" roughness={1} />
      </mesh>
      <mesh position={[-0.075, 0.24, 0.02]} rotation={[0.16, 0.28, 0.96]} castShadow>
        <capsuleGeometry args={[0.018, 0.24, 4, 6]} />
        <meshStandardMaterial color="#6fa04c" roughness={1} />
      </mesh>
      <mesh position={[0.082, 0.28, -0.01]} rotation={[-0.14, -0.24, -0.92]} castShadow>
        <capsuleGeometry args={[0.018, 0.26, 4, 6]} />
        <meshStandardMaterial color="#85b160" roughness={1} />
      </mesh>
      <mesh position={[0, bloomLift, -0.018]} rotation={[0.12, 0, 0]} scale={[0.58, 0.9, 0.62]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>
      <mesh position={[-0.055, bloomLift + 0.02, 0.01]} rotation={[0.22, 0.18, -0.34]} scale={[0.42, 0.86, 0.46]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.62} />
      </mesh>
      <mesh position={[0.055, bloomLift + 0.02, 0.01]} rotation={[0.22, -0.18, 0.34]} scale={[0.42, 0.86, 0.46]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.62} />
      </mesh>
      <mesh position={[0, bloomLift + 0.08, 0.04]} rotation={[-0.08, 0, 0]} scale={[0.34, 0.78, 0.38]} castShadow>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#fff3dd" roughness={0.5} />
      </mesh>
    </group>
  );
}

function TulipField({
  position,
  rotationY = 0,
  width = 8.6,
  depth = 5.8,
  rows = 8,
  columns = 13,
  colorOffset = 0,
  onClick,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  depth?: number;
  rows?: number;
  columns?: number;
  colorOffset?: number;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const tulips = useMemo(() => {
    const items: Array<{
      color: string;
      position: [number, number, number];
      rotationY: number;
      scale: number;
    }> = [];
    const rowGap = depth / (rows + 1);
    const columnGap = width / (columns + 1);

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const index = row * columns + column;
        const seed = index * 1.37 + width * 0.11 + depth * 0.09;
        const bandColor = tulipColors[(row + colorOffset) % tulipColors.length];
        const accentColor =
          (column + row) % 7 === 0
            ? tulipColors[(row + colorOffset + 3) % tulipColors.length]
            : bandColor;

        items.push({
          color: accentColor,
          position: [
            -width / 2 + columnGap * (column + 1) + (seededNoise(seed + 1.2) - 0.5) * 0.1,
            0,
            -depth / 2 + rowGap * (row + 1) + (seededNoise(seed + 2.8) - 0.5) * 0.1,
          ],
          rotationY: seededNoise(seed + 5.2) * Math.PI * 2,
          scale: 0.92 + seededNoise(seed + 6.7) * 0.26,
        });
      }
    }

    return items;
  }, [colorOffset, columns, depth, rows, width]);

  const fenceInsetX = width / 2 + 0.28;
  const fenceInsetZ = depth / 2 + 0.28;
  const postXPositions = useMemo(() => {
    const count = Math.max(4, Math.round(width / 1.5));
    return Array.from({ length: count }, (_, index) =>
      -fenceInsetX + (index / (count - 1)) * fenceInsetX * 2,
    );
  }, [fenceInsetX, width]);
  const postZPositions = useMemo(() => {
    const count = Math.max(4, Math.round(depth / 1.5));
    return Array.from({ length: count }, (_, index) =>
      -fenceInsetZ + (index / (count - 1)) * fenceInsetZ * 2,
    );
  }, [depth, fenceInsetZ]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} onClick={onClick}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width + 0.42, 0.12, depth + 0.42]} />
        <meshStandardMaterial color="#6c4c34" roughness={1} />
      </mesh>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[width, 0.06, depth]} />
        <meshStandardMaterial color="#7b553a" roughness={1} />
      </mesh>
      <mesh position={[0, 0.12, -depth / 2 + 0.18]} receiveShadow>
        <boxGeometry args={[width, 0.025, 0.18]} />
        <meshStandardMaterial color="#8a6546" roughness={1} />
      </mesh>
      {[-width / 2 + 0.38, width / 2 - 0.38].map((hedgeX) => (
        <mesh key={hedgeX} position={[hedgeX, 0.16, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.24, 0.22, depth - 0.1]} />
          <meshStandardMaterial color="#5d8a48" roughness={1} />
        </mesh>
      ))}
      {[-depth / 2 + 0.12, depth / 2 - 0.12].map((hedgeZ) => (
        <mesh key={hedgeZ} position={[0, 0.16, hedgeZ]} castShadow receiveShadow>
          <boxGeometry args={[width - 0.1, 0.22, 0.24]} />
          <meshStandardMaterial color="#628f4b" roughness={1} />
        </mesh>
      ))}
      {tulips.map((tulip, index) => (
        <Tulip
          key={`${tulip.position.join("-")}-${index}`}
          position={tulip.position}
          color={tulip.color}
          rotationY={tulip.rotationY}
          scale={tulip.scale}
        />
      ))}
      {postXPositions.flatMap((x, index) => [
        <mesh key={`post-top-${index}`} position={[x, 0.54, -fenceInsetZ]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
        <mesh key={`post-bottom-${index}`} position={[x, 0.54, fenceInsetZ]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
      ])}
      {postZPositions.flatMap((z, index) => [
        <mesh key={`post-left-${index}`} position={[-fenceInsetX, 0.54, z]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
        <mesh key={`post-right-${index}`} position={[fenceInsetX, 0.54, z]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
      ])}
      {[
        { position: [0, 0.48, -fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        { position: [0, 0.84, -fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        { position: [0, 0.48, fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        { position: [0, 0.84, fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        { position: [-fenceInsetX, 0.48, 0], size: [depth + 0.56, 0.07, 0.07], rotation: [0, Math.PI / 2, 0] },
        { position: [-fenceInsetX, 0.84, 0], size: [depth + 0.56, 0.07, 0.07], rotation: [0, Math.PI / 2, 0] },
        { position: [fenceInsetX, 0.48, 0], size: [depth + 0.56, 0.07, 0.07], rotation: [0, Math.PI / 2, 0] },
        { position: [fenceInsetX, 0.84, 0], size: [depth + 0.56, 0.07, 0.07], rotation: [0, Math.PI / 2, 0] },
      ].map((rail, index) => (
        <mesh
          key={`rail-${index}`}
          position={rail.position as [number, number, number]}
          rotation={rail.rotation as [number, number, number]}
          castShadow
        >
          <boxGeometry args={rail.size as [number, number, number]} />
          <meshStandardMaterial color="#fff7ea" roughness={0.92} />
        </mesh>
      ))}
    </group>
  );
}

function Barn({
  position,
  color,
  roofColor,
  scale = 1,
  children,
  onClick,
}: {
  position: [number, number, number];
  color: string;
  roofColor: string;
  scale?: number;
  children?: ReactNode;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <group position={position} scale={scale} onClick={onClick}>
      <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 2.2, 2.2]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.2, 1.6, 4]} />
        <meshStandardMaterial color={roofColor} />
      </mesh>
      <mesh position={[0, 0.82, 1.13]} castShadow>
        <boxGeometry args={[0.8, 1.56, 0.08]} />
        <meshStandardMaterial color="#4e3426" />
      </mesh>
      {children}
    </group>
  );
}

function GardenHouse({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.12, 0]} receiveShadow castShadow>
        <boxGeometry args={[7.6, 0.22, 4.8]} />
        <meshStandardMaterial color="#d7c49b" />
      </mesh>
      <mesh position={[0, 1.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.8, 3.2, 3.2]} />
        <meshStandardMaterial color="#f5f0e5" />
      </mesh>
      <mesh position={[-2.15, 1.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 2.3, 2.1]} />
        <meshStandardMaterial color="#efe7d6" />
      </mesh>
      <mesh position={[2.15, 1.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 2.3, 2.1]} />
        <meshStandardMaterial color="#efe7d6" />
      </mesh>
      <mesh position={[0, 3.28, -0.66]} rotation={[0.58, 0, 0]} castShadow>
        <boxGeometry args={[5.3, 0.18, 2.44]} />
        <meshStandardMaterial color="#b94b49" />
      </mesh>
      <mesh position={[0, 3.28, 0.66]} rotation={[-0.58, 0, 0]} castShadow>
        <boxGeometry args={[5.3, 0.18, 2.44]} />
        <meshStandardMaterial color="#b94b49" />
      </mesh>
      <mesh position={[0, 3.84, 0]} castShadow>
        <boxGeometry args={[5.02, 0.16, 0.22]} />
        <meshStandardMaterial color="#8d3437" />
      </mesh>
      <mesh position={[0, 0.98, 1.68]} castShadow>
        <boxGeometry args={[1.06, 1.86, 0.12]} />
        <meshStandardMaterial color="#7d5540" />
      </mesh>
      <mesh position={[0, 0.22, 2.05]} receiveShadow castShadow>
        <boxGeometry args={[2.12, 0.14, 0.74]} />
        <meshStandardMaterial color="#e7dcc3" />
      </mesh>
      {[-1.38, 1.12, 0, 1.38].map((offsetX) => (
        <mesh key={`window-${offsetX}`} position={[offsetX, 1.78, 1.67]} castShadow>
          <boxGeometry args={[0.66, 0.88, 0.12]} />
          <meshStandardMaterial color="#d9eef8" emissive="#9bc3d3" emissiveIntensity={0.1} />
        </mesh>
      ))}
      {[-2.15, 2.08, 2.15].map((offsetX) => (
        <mesh key={`upper-window-${offsetX}`} position={[offsetX, 2.3, 1.66]} castShadow>
          <boxGeometry args={[0.54, 0.62, 0.12]} />
          <meshStandardMaterial color="#d9eef8" emissive="#9bc3d3" emissiveIntensity={0.08} />
        </mesh>
      ))}
      <mesh position={[-2.16, 1.24, 1.12]} castShadow>
        <boxGeometry args={[1.1, 1.42, 0.1]} />
        <meshStandardMaterial color="#d5efd9" emissive="#9ecaa2" emissiveIntensity={0.08} />
      </mesh>
      <mesh position={[2.16, 1.24, 1.12]} castShadow>
        <boxGeometry args={[1.1, 1.42, 0.1]} />
        <meshStandardMaterial color="#d5efd9" emissive="#9ecaa2" emissiveIntensity={0.08} />
      </mesh>
    </group>
  );
}

function Sommarskuggan({
  position,
  rotationY = 0,
  scale = 1,
  onClick,
  pose = "default",
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
  pose?: "default" | "hug";
}) {
  const isHugPose = pose === "hug";
  const leftArmRotationZ = isHugPose ? 0.22 : 0.62;
  const rightArmRotationZ = isHugPose ? -0.22 : -0.62;
  const leftArmPosition: [number, number, number] = isHugPose
    ? [-0.34, 0.94, 0.36]
    : [-0.42, 0.84, 0.2];
  const rightArmPosition: [number, number, number] = isHugPose
    ? [0.34, 0.94, 0.36]
    : [0.42, 0.84, 0.2];

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale} onClick={onClick}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.92, 24]} />
        <meshStandardMaterial color="#090909" transparent opacity={0.22} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <capsuleGeometry args={[0.48, 0.96, 8, 16]} />
        <meshStandardMaterial color="#050505" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.3, 0.22]} scale={[0.9, 0.54, 0.72]} castShadow>
        <sphereGeometry args={[0.34, 18, 18]} />
        <meshStandardMaterial color="#080808" roughness={0.94} />
      </mesh>
      <mesh position={[0, 1.56, 0.08]} castShadow>
        <sphereGeometry args={[0.58, 20, 20]} />
        <meshStandardMaterial color="#060606" roughness={0.94} />
      </mesh>
      {[-0.3, 0.3].map((x) => (
        <mesh key={`ear-${x}`} position={[x, 2.02, -0.02]} rotation={[0.1, 0, x < 0 ? -0.2 : 0.2]} castShadow>
          <coneGeometry args={[0.18, 0.52, 14]} />
          <meshStandardMaterial color="#050505" roughness={0.92} />
        </mesh>
      ))}
      {[-0.28, 0.28].map((x) => (
        <mesh key={`paw-${x}`} position={[x, 0.08, 0.26]} scale={[0.36, 0.2, 0.46]} castShadow>
          <sphereGeometry args={[0.24, 14, 14]} />
          <meshStandardMaterial color="#070707" roughness={0.96} />
        </mesh>
      ))}
      {[leftArmPosition, rightArmPosition].map((armPosition, index) => (
        <mesh
          key={`arm-${index}`}
          position={armPosition}
          rotation={[0.16, 0, index === 0 ? leftArmRotationZ : rightArmRotationZ]}
          castShadow
        >
          <capsuleGeometry args={[0.08, 0.5, 6, 10]} />
          <meshStandardMaterial color="#070707" roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[0.5, 0.92, -0.18]} rotation={[0.58, 0, -0.78]} castShadow>
        <capsuleGeometry args={[0.08, 0.72, 6, 10]} />
        <meshStandardMaterial color="#070707" roughness={0.94} />
      </mesh>
      <mesh position={[0, 1.42, 0.44]} scale={[0.64, 0.4, 0.36]} castShadow>
        <sphereGeometry args={[0.34, 18, 18]} />
        <meshStandardMaterial color="#111111" roughness={0.98} />
      </mesh>
      <mesh position={[0, 1.38, 0.68]} scale={[0.12, 0.08, 0.12]} castShadow>
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshStandardMaterial color="#1d1d1d" roughness={0.86} />
      </mesh>
      {[-0.2, 0.2].map((x) => (
        <mesh key={`eye-${x}`} position={[x, 1.62, 0.48]} scale={[0.16, 0.24, 0.1]} castShadow>
          <sphereGeometry args={[1, 14, 14]} />
          <meshStandardMaterial color="#f7dc45" emissive="#f2c317" emissiveIntensity={0.62} />
        </mesh>
      ))}
      {[-0.2, 0.2].flatMap((x) =>
        [-1, 0, 1].map((offset) => (
          <mesh
            key={`lash-${x}-${offset}`}
            position={[x + offset * 0.045, 1.84, 0.5]}
            rotation={[0.08, 0, (x < 0 ? -1 : 1) * (0.72 - Math.abs(offset) * 0.18)]}
            castShadow
          >
            <capsuleGeometry args={[0.012, 0.14, 4, 8]} />
            <meshStandardMaterial color="#faf9f3" roughness={0.56} />
          </mesh>
        )),
      )}
      {[-1, 0, 1].flatMap((offset) => [
        <mesh
          key={`whisker-left-${offset}`}
          position={[-0.38, 1.44 + offset * 0.08, 0.58]}
          rotation={[0, 0.04, -1.2 + offset * 0.18]}
          castShadow
        >
          <cylinderGeometry args={[0.012, 0.012, 0.72, 8]} />
          <meshStandardMaterial color="#f9f9f4" roughness={0.6} />
        </mesh>,
        <mesh
          key={`whisker-right-${offset}`}
          position={[0.38, 1.44 + offset * 0.08, 0.58]}
          rotation={[0, -0.04, 1.2 - offset * 0.18]}
          castShadow
        >
          <cylinderGeometry args={[0.012, 0.012, 0.72, 8]} />
          <meshStandardMaterial color="#f9f9f4" roughness={0.6} />
        </mesh>,
      ])}
    </group>
  );
}

function TulipCuddleMoment({
  avatarConfig,
  character,
}: {
  avatarConfig: PlayerAvatarConfig;
  character: PlayerCharacter;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const playerRef = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const cuddlePulse = (Math.sin(t * 5.4) + 1) / 2;

    if (rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 2.4) * 0.04;
    }

    if (playerRef.current) {
      playerRef.current.position.x = 2.2 + Math.sin(t * 4.4) * 0.03;
      playerRef.current.position.z = 2 + Math.cos(t * 3.9) * 0.03;
      playerRef.current.rotation.y = -0.72 + Math.sin(t * 3.4) * 0.03;
    }

    if (shadowRef.current) {
      shadowRef.current.position.x = Math.sin(t * 1.6) * 0.06;
      shadowRef.current.position.z = Math.cos(t * 1.4) * 0.04;
      shadowRef.current.rotation.y = 0.28 + Math.sin(t * 2.1) * 0.03;
    }

    if (glowRef.current) {
      glowRef.current.scale.setScalar(1 + cuddlePulse * 0.1);
      const material = glowRef.current.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.opacity = 0.14 + cuddlePulse * 0.1;
      }
    }
  });

  return (
    <group ref={rootRef} position={[-4.9, 0, -7.4]} rotation={[0, -0.16, 0]}>
      <mesh position={[0.12, 0.05, 0.18]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[4.9, 40]} />
        <meshStandardMaterial color="#080808" transparent opacity={0.16} />
      </mesh>
      <mesh ref={glowRef} position={[0.18, 0.14, 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.8, 5.1, 48]} />
        <meshStandardMaterial color="#f7dc45" transparent opacity={0.18} emissive="#f7dc45" emissiveIntensity={0.18} />
      </mesh>
      <group ref={shadowRef}>
        <Sommarskuggan position={[0, 0, 0]} rotationY={0.28} scale={5.2} />
      </group>
      <group ref={playerRef} position={[2.2, 0, 2]} rotation={[0, -0.72, 0]}>
        <ActorFigure
          primaryColor={avatarConfig.primaryColor}
          secondaryColor={avatarConfig.secondaryColor}
          isWalking={false}
          avatarStyle={character.avatarStyle}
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
      <Html center position={[0.5, 9.4, 1]}>
        <div className="world-cuddle-callout">shhhhhh</div>
      </Html>
    </group>
  );
}

function ClueProp({
  interactable,
  onClick,
}: {
  interactable: WorldInteractable;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  if (interactable.clueId === "sol-blue-bag") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.5, 0]} rotation={[0, 0.3, 0.2]} castShadow>
          <boxGeometry args={[0.45, 0.6, 0.18]} />
          <meshStandardMaterial color="#2f6da8" />
        </mesh>
        <mesh position={[0.1, 0.5, 0.11]} rotation={[0, 0.3, 0.2]} castShadow>
          <boxGeometry args={[0.12, 0.62, 0.2]} />
          <meshStandardMaterial color="#e8c34e" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "sol-apple") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <sphereGeometry args={[0.22, 16, 16]} />
          <meshStandardMaterial color="#c95d42" />
        </mesh>
        <mesh position={[0.08, 0.4, 0]} rotation={[0, 0, 0.6]} castShadow>
          <boxGeometry args={[0.04, 0.12, 0.04]} />
          <meshStandardMaterial color="#6c4f3c" />
        </mesh>
        <mesh position={[0.16, 0.42, 0]} rotation={[0, 0.2, -0.4]} castShadow>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial color="#7ea854" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-sill") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <cylinderGeometry args={[0.3, 0.3, 0.26, 18]} />
          <meshStandardMaterial color="#9ba8b5" />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.42, 0.06, 0.42]} />
          <meshStandardMaterial color="#d4c27c" />
        </mesh>
        <mesh position={[0.02, 0.42, 0]} rotation={[0, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.06, 0.32, 4, 8]} />
          <meshStandardMaterial color="#6a86a8" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-salt") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[-0.18, 0.28, 0]} castShadow>
          <boxGeometry args={[0.3, 0.56, 0.24]} />
          <meshStandardMaterial color="#e1dfd4" />
        </mesh>
        <mesh position={[0.16, 0.24, 0.06]} rotation={[0.1, 0.2, 0]} castShadow>
          <boxGeometry args={[0.26, 0.48, 0.2]} />
          <meshStandardMaterial color="#c9d2d7" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-dance") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <boxGeometry args={[1.2, 0.16, 1.2]} />
          <meshStandardMaterial color="#bd8c55" />
        </mesh>
        <mesh position={[0.2, 0.24, -0.1]} castShadow>
          <torusGeometry args={[0.12, 0.035, 8, 16]} />
          <meshStandardMaterial color="#e6d47d" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "gra-steam") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.44, 0.52, 0.08, 16]} />
          <meshStandardMaterial color="#8f806d" />
        </mesh>
        {[[-0.12, 0.28, 0], [0.1, 0.42, 0.06], [0.18, 0.6, -0.08]].map((p, index) => (
          <mesh key={index} position={p as [number, number, number]} castShadow>
            <sphereGeometry args={[0.14 + index * 0.03, 12, 12]} />
            <meshStandardMaterial color="#dde5e1" transparent opacity={0.84 - index * 0.12} />
          </mesh>
        ))}
      </group>
    );
  }

  if (interactable.clueId === "gra-birch") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        {[-0.14, 0, 0.14].map((offset) => (
          <mesh key={offset} position={[offset, 0.26, 0]} rotation={[0, 0, 0.45]} castShadow>
            <capsuleGeometry args={[0.05, 0.44, 4, 8]} />
            <meshStandardMaterial color="#e2d8ba" />
          </mesh>
        ))}
        <mesh position={[0.06, 0.42, 0.02]} castShadow>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial color="#6d8f5f" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "gra-lantern") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.32, 0.46, 0.32]} />
          <meshStandardMaterial color="#4c4036" />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.2, 0.28, 0.2]} />
          <meshStandardMaterial color="#f1c76a" emissive="#b07d2e" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow>
          <torusGeometry args={[0.12, 0.02, 8, 16]} />
          <meshStandardMaterial color="#4c4036" />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.28, 10]} />
        <meshStandardMaterial color="#d7bf7f" />
      </mesh>
      <mesh position={[0, 0.56, 0]} castShadow>
        <cylinderGeometry args={[0.46, 0.46, 0.24, 10]} />
        <meshStandardMaterial color="#e7d197" />
      </mesh>
    </group>
  );
}

function TrackProp({
  interactable,
  magnifierEnabled,
  discovered,
  hideBeacon,
  showBeaconLabel,
  onClick,
}: {
  interactable: WorldInteractable;
  magnifierEnabled: boolean;
  discovered: boolean;
  hideBeacon: boolean;
  showBeaconLabel: boolean;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const isHighlighted = magnifierEnabled || discovered;
  const mudColor =
    interactable.caseId === "kvallsviken"
      ? "#5e656b"
      : interactable.caseId === "granbacka"
        ? "#645846"
        : "#6a4a37";
  const accentColor = isHighlighted ? "#f0d775" : "#9e8360";
  const showBeacon = !discovered;
  const beaconHeight = interactable.trackType === "snout" ? 0.96 : 0.84;

  if (interactable.trackType === "snout") {
    return (
      <group position={[interactable.position.x, interactable.position.y ?? 0.7, interactable.position.z]} onClick={onClick}>
        <mesh castShadow>
          <planeGeometry args={[0.72, 0.72]} />
          <meshStandardMaterial color={mudColor} transparent opacity={isHighlighted ? 0.95 : 0.78} />
        </mesh>
        <mesh position={[-0.14, 0.02, 0.01]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#2f2119" />
        </mesh>
        <mesh position={[0.14, 0.02, 0.01]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#2f2119" />
        </mesh>
        <mesh position={[0, 0, -0.01]}>
          <ringGeometry args={[0.34, 0.42, 24]} />
          <meshBasicMaterial color={accentColor} transparent opacity={isHighlighted ? 0.58 : 0.22} />
        </mesh>
        {showBeacon && !hideBeacon ? (
          <WorldHtmlLabel
            position={[0, beaconHeight, 0]}
            className={`track-beacon ${magnifierEnabled ? "is-active" : ""} ${
              showBeaconLabel ? "" : "is-compact"
            }`.trim()}
          >
            <span className="track-beacon-x" aria-hidden="true">
              X
            </span>
            {showBeaconLabel ? (
              <span className="track-beacon-label">
                {magnifierEnabled ? "Spar" : "Mojligt spar"}
              </span>
            ) : null}
          </WorldHtmlLabel>
        ) : null}
      </group>
    );
  }

  return (
    <group position={[interactable.position.x, 0.03, interactable.position.z]} onClick={onClick}>
      {[
        [-0.2, 0, 0.16],
        [0.16, 0, -0.04],
        [0.38, 0, 0.2],
      ].map((offset, index) => (
        <group key={index} position={offset as [number, number, number]} rotation={[-Math.PI / 2, 0.2 * index, 0]}>
          <mesh position={[0, 0, 0]} castShadow>
            <capsuleGeometry args={[0.08, 0.16, 4, 8]} />
            <meshStandardMaterial color={mudColor} emissive={accentColor} emissiveIntensity={isHighlighted ? 0.16 : 0} />
          </mesh>
          <mesh position={[0.1, 0, 0.12]} castShadow>
            <capsuleGeometry args={[0.08, 0.16, 4, 8]} />
            <meshStandardMaterial color={mudColor} emissive={accentColor} emissiveIntensity={isHighlighted ? 0.16 : 0} />
          </mesh>
        </group>
      ))}
      {showBeacon && !hideBeacon ? (
        <WorldHtmlLabel
          position={[0.18, beaconHeight, 0.08]}
          className={`track-beacon ${magnifierEnabled ? "is-active" : ""} ${
            showBeaconLabel ? "" : "is-compact"
          }`.trim()}
        >
          <span className="track-beacon-x" aria-hidden="true">
            X
          </span>
          {showBeaconLabel ? (
            <span className="track-beacon-label">
              {magnifierEnabled ? "Spar" : "Mojligt spar"}
            </span>
          ) : null}
        </WorldHtmlLabel>
      ) : null}
    </group>
  );
}

function RoadSegment({
  start,
  end,
  width = 2.2,
  color = "#cdb48b",
  shoulderColor = "#8d7354",
}: {
  start: Vector3Like;
  end: Vector3Like;
  width?: number;
  color?: string;
  shoulderColor?: string;
}) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  const centerX = (start.x + end.x) / 2;
  const centerZ = (start.z + end.z) / 2;
  const rotationY = Math.atan2(dx, dz);

  return (
    <group position={[centerX, 0, centerZ]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width + 0.42, 0.035, length + 0.18]} />
        <meshStandardMaterial color={shoulderColor} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[width, 0.04, length]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.065, 0]} receiveShadow>
        <boxGeometry args={[0.18, 0.01, Math.max(1.4, length * 0.64)]} />
        <meshStandardMaterial color="#f5e2b7" />
      </mesh>
    </group>
  );
}

function PlowedField({
  position,
  width,
  depth,
  rowCount = 10,
  rotationY = 0,
  soilColor = "#8f6844",
  furrowColor = "#6b472d",
}: {
  position: [number, number, number];
  width: number;
  depth: number;
  rowCount?: number;
  rotationY?: number;
  soilColor?: string;
  furrowColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width, 0.06, depth]} />
        <meshStandardMaterial color={soilColor} />
      </mesh>
      {Array.from({ length: rowCount }, (_, index) => {
        const progress = rowCount <= 1 ? 0 : index / (rowCount - 1);
        const z = -depth / 2 + progress * depth;

        return (
          <mesh key={`furrow-${index}`} position={[0, 0.055, z]} receiveShadow>
            <boxGeometry args={[width * 0.96, 0.025, Math.max(0.12, depth / (rowCount * 2.4))]} />
            <meshStandardMaterial color={furrowColor} />
          </mesh>
        );
      })}
    </group>
  );
}

function MeadowPatch({
  position,
  width,
  depth,
  rotationY = 0,
  groundColor = "#8fbe69",
  tuftColor = "#6f9e4f",
}: {
  position: [number, number, number];
  width: number;
  depth: number;
  rotationY?: number;
  groundColor?: string;
  tuftColor?: string;
}) {
  const tuftPositions = useMemo(
    () =>
      Array.from({ length: 16 }, (_, index) => {
        const baseSeed = index * 2.17 + width * 0.13 + depth * 0.09;
        return {
          x: (seededNoise(baseSeed + 0.6) - 0.5) * (width * 0.82),
          z: (seededNoise(baseSeed + 1.1) - 0.5) * (depth * 0.82),
          scale: 0.72 + seededNoise(baseSeed + 1.8) * 0.52,
          rotationY: seededNoise(baseSeed + 2.4) * Math.PI,
        };
      }),
    [depth, width],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width, 0.05, depth]} />
        <meshStandardMaterial color={groundColor} />
      </mesh>
      {tuftPositions.map((tuft, index) => (
        <group
          key={`meadow-tuft-${index}`}
          position={[tuft.x, 0.16, tuft.z]}
          rotation={[0, tuft.rotationY, 0]}
          scale={tuft.scale}
        >
          <mesh castShadow>
            <coneGeometry args={[0.14, 0.42, 5]} />
            <meshStandardMaterial color={tuftColor} />
          </mesh>
          <mesh position={[0.06, 0, 0.04]} rotation={[0, 0.5, 0]} castShadow>
            <coneGeometry args={[0.1, 0.34, 5]} />
            <meshStandardMaterial color={tuftColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Tractor({
  position,
  rotationY = 0,
  bodyColor = "#c84f39",
  rimColor = "#f2ead7",
}: {
  position: [number, number, number];
  rotationY?: number;
  bodyColor?: string;
  rimColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.72, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.74, 1.18]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      <mesh position={[-0.28, 1.18, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.94, 0.82, 1.02]} />
        <meshStandardMaterial color="#f1e8d2" />
      </mesh>
      <mesh position={[-0.3, 1.2, 0.48]} castShadow>
        <boxGeometry args={[0.82, 0.48, 0.08]} />
        <meshStandardMaterial color="#a6d0e1" emissive="#7fb1c7" emissiveIntensity={0.08} />
      </mesh>
      <mesh position={[-0.98, 0.64, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.54, 0.48, 0.9]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      <mesh position={[0.9, 0.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.18, 0.72]} />
        <meshStandardMaterial color="#c9b28f" />
      </mesh>
      <mesh position={[1.12, 1.16, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.48, 8]} />
        <meshStandardMaterial color="#4b4d53" />
      </mesh>
      <mesh position={[1.12, 1.46, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.06, 0.18, 8]} />
        <meshStandardMaterial color="#696c73" />
      </mesh>
      {[
        [-0.6, 0.3, 0.58, 0.42],
        [-0.6, 0.3, -0.58, 0.42],
        [0.74, 0.24, 0.54, 0.28],
        [0.74, 0.24, -0.54, 0.28],
      ].map((wheel, index) => (
        <group key={`tractor-wheel-${index}`} position={[wheel[0], wheel[1], wheel[2]] as [number, number, number]}>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[wheel[3], wheel[3], 0.24, 18]} />
            <meshStandardMaterial color="#25211f" />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[wheel[3] * 0.45, wheel[3] * 0.45, 0.26, 16]} />
            <meshStandardMaterial color={rimColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function HayBaleCluster({
  position,
  rotationY = 0,
  baleColor = "#d7bf72",
}: {
  position: [number, number, number];
  rotationY?: number;
  baleColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[
        [-0.58, 0.3, 0, 0.42],
        [0, 0.28, 0.18, 0.38],
        [0.52, 0.3, -0.08, 0.4],
        [-0.14, 0.78, -0.1, 0.34],
      ].map((bale, index) => (
        <group
          key={`hay-bale-${index}`}
          position={[bale[0], bale[1], bale[2]] as [number, number, number]}
          rotation={[0, index % 2 === 0 ? Math.PI / 2 : 0.12, Math.PI / 2]}
        >
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[bale[3], bale[3], 0.72, 18]} />
            <meshStandardMaterial color={baleColor} />
          </mesh>
          <mesh position={[0, 0, -0.37]} castShadow receiveShadow>
            <circleGeometry args={[bale[3] * 0.94, 18]} />
            <meshStandardMaterial color="#c49c56" />
          </mesh>
          <mesh position={[0, 0, 0.37]} castShadow receiveShadow>
            <circleGeometry args={[bale[3] * 0.94, 18]} />
            <meshStandardMaterial color="#c49c56" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function getWelcomeSignLabel(scene: WorldLevelConfig) {
  switch (scene.sceneId) {
    case "solglantan-farm":
      return "Solglantan";
    case "kvallsviken-farm":
      return "Kvallsviken";
    case "granbacka-farm":
      return "Granbacka";
    case "tulpanfarmen-farm":
      return "Tulpanfarmen";
    default:
      return scene.title.replace(" i 3D", "");
  }
}

function getWelcomeSignPosition(
  scene: WorldLevelConfig,
  gatePosition: [number, number, number],
): [number, number, number] {
  switch (scene.sceneId) {
    case "kvallsviken-farm":
      return [5.4, 0, gatePosition[2] - 0.88];
    case "tulpanfarmen-farm":
      return [-6.1, 0, gatePosition[2] - 1.04];
    case "granbacka-farm":
      return [-5.5, 0, gatePosition[2] - 0.92];
    case "solglantan-farm":
    default:
      return [-5.3, 0, gatePosition[2] - 0.9];
  }
}

function WelcomeSign({
  position,
  label,
  sceneId,
  hideLabel,
}: {
  position: [number, number, number];
  label: string;
  sceneId: SceneId;
  hideLabel: boolean;
}) {
  const motifRef = useRef<THREE.Group>(null);
  const lanternGlowRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const fishWaveRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();

    if (motifRef.current) {
      if (sceneId === "solglantan-farm") {
        motifRef.current.position.y = 2.94 + Math.sin(time * 2.2) * 0.09;
        motifRef.current.rotation.z = Math.sin(time * 1.7) * 0.12;
      } else if (sceneId === "kvallsviken-farm") {
        motifRef.current.position.y = 2.96 + Math.sin(time * 3.1) * 0.14;
        motifRef.current.rotation.z = Math.sin(time * 2.6) * 0.24;
        motifRef.current.rotation.y = Math.sin(time * 1.5) * 0.38;
      } else if (sceneId === "granbacka-farm") {
        motifRef.current.position.y = 2.92 + Math.sin(time * 1.6) * 0.05;
        motifRef.current.rotation.z = Math.sin(time * 1.35) * 0.22;
      } else {
        motifRef.current.position.y = 2.95 + Math.sin(time * 1.9) * 0.06;
        motifRef.current.rotation.z = Math.sin(time * 1.5) * 0.18;
      }
    }

    if (lanternGlowRef.current) {
      lanternGlowRef.current.emissiveIntensity = 0.42 + Math.sin(time * 7.4) * 0.08 + Math.sin(time * 3.3) * 0.04;
    }

    if (fishWaveRef.current) {
      fishWaveRef.current.rotation.z = Math.sin(time * 2.3) * 0.08;
      fishWaveRef.current.position.y = -0.16 + Math.sin(time * 3.1) * 0.04;
    }
  });

  const boardColor =
    sceneId === "kvallsviken-farm"
      ? "#d9c9aa"
      : sceneId === "granbacka-farm"
        ? "#cfbe9f"
        : sceneId === "tulpanfarmen-farm"
          ? "#efe0bf"
          : "#e5d1af";
  const postColor =
    sceneId === "granbacka-farm"
      ? "#7a5c3f"
      : sceneId === "kvallsviken-farm"
        ? "#87654b"
        : "#8a6240";
  const trimColor =
    sceneId === "tulpanfarmen-farm"
      ? "#b96a73"
      : sceneId === "kvallsviken-farm"
        ? "#5f7f95"
        : sceneId === "granbacka-farm"
          ? "#6f8f5d"
          : "#ba6b4d";

  return (
    <group position={position}>
      {[-0.84, 0.84].map((x) => (
        <mesh key={`sign-post-${x}`} position={[x, 0.82, -0.02]} castShadow receiveShadow>
          <boxGeometry args={[0.18, 1.64, 0.18]} />
          <meshStandardMaterial color={postColor} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.68, 1.54, 0.26]} />
        <meshStandardMaterial color={boardColor} />
      </mesh>
      <mesh position={[0, 1.62, 0.12]} castShadow receiveShadow>
        <boxGeometry args={[3.28, 1.14, 0.08]} />
        <meshStandardMaterial color="#f7edd7" />
      </mesh>
      <mesh position={[0, 2.42, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[3.84, 0.16, 0.22]} />
        <meshStandardMaterial color={postColor} />
      </mesh>
      <mesh position={[0, 0.18, -0.02]} receiveShadow castShadow>
        <boxGeometry args={[2.44, 0.14, 0.94]} />
        <meshStandardMaterial color="#cbb18a" />
      </mesh>
      <mesh position={[0, 0.22, 0.42]} receiveShadow castShadow>
        <boxGeometry args={[2.82, 0.08, 0.22]} />
        <meshStandardMaterial color={trimColor} />
      </mesh>

      <group ref={motifRef} position={[0, 2.94, 0.04]}>
        {sceneId === "solglantan-farm" ? (
          <>
            <mesh position={[0, 0, 0]} castShadow>
              <sphereGeometry args={[0.3, 18, 18]} />
              <meshStandardMaterial color="#cf5f43" />
            </mesh>
            <mesh position={[0.11, 0.34, 0]} rotation={[0, 0, 0.58]} castShadow>
              <boxGeometry args={[0.05, 0.16, 0.05]} />
              <meshStandardMaterial color="#714a35" />
            </mesh>
            <mesh position={[0.22, 0.38, 0]} rotation={[0.18, 0.2, -0.42]} castShadow>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshStandardMaterial color="#7eab58" />
            </mesh>
          </>
        ) : null}

        {sceneId === "kvallsviken-farm" ? (
          <>
            <group ref={fishWaveRef} position={[0, -0.16, 0.02]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <torusGeometry args={[0.28, 0.03, 8, 28, Math.PI]} />
                <meshStandardMaterial color="#76a9c7" transparent opacity={0.75} />
              </mesh>
            </group>
            <mesh position={[0, 0.08, 0]} rotation={[0.1, 0, Math.PI / 2]} castShadow>
              <capsuleGeometry args={[0.15, 0.5, 6, 12]} />
              <meshStandardMaterial color="#8aa4b9" />
            </mesh>
            <mesh position={[0.38, 0.08, 0]} rotation={[0, 0, -0.28]} castShadow>
              <coneGeometry args={[0.18, 0.26, 3]} />
              <meshStandardMaterial color="#70889e" />
            </mesh>
            <mesh position={[-0.16, 0.11, 0.14]} castShadow>
              <sphereGeometry args={[0.03, 8, 8]} />
              <meshStandardMaterial color="#24313c" />
            </mesh>
          </>
        ) : null}

        {sceneId === "granbacka-farm" ? (
          <>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.4, 0.52, 0.4]} />
              <meshStandardMaterial color="#524338" />
            </mesh>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.22, 0.3, 0.22]} />
              <meshStandardMaterial
                ref={lanternGlowRef}
                color="#f0cc77"
                emissive="#cc8f2d"
                emissiveIntensity={0.48}
              />
            </mesh>
            <mesh position={[0, 0.78, 0]} castShadow>
              <torusGeometry args={[0.12, 0.025, 10, 18]} />
              <meshStandardMaterial color="#524338" />
            </mesh>
            <mesh position={[-0.34, 0.14, 0]} rotation={[0, 0, 0.34]} castShadow>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
              <meshStandardMaterial color="#7b9d63" />
            </mesh>
            <mesh position={[0.34, 0.08, 0]} rotation={[0, 0, -0.36]} castShadow>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
              <meshStandardMaterial color="#7b9d63" />
            </mesh>
          </>
        ) : null}

        {sceneId === "tulpanfarmen-farm" ? (
          <>
            <mesh position={[0, -0.02, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 0.86, 8]} />
              <meshStandardMaterial color="#6f9a4d" />
            </mesh>
            {[
              { position: [-0.13, 0.28, 0], rotation: [0.18, 0.1, -0.42] },
              { position: [0.13, 0.28, 0], rotation: [0.18, -0.1, 0.42] },
              { position: [0, 0.44, 0], rotation: [0.08, 0, 0] },
            ].map((petal, index) => (
              <mesh
                key={`tulip-petal-${index}`}
                position={petal.position as [number, number, number]}
                rotation={petal.rotation as [number, number, number]}
                castShadow
              >
                <sphereGeometry args={[0.16, 12, 12]} />
                <meshStandardMaterial color={index === 2 ? "#f08798" : "#dc6478"} />
              </mesh>
            ))}
            <mesh position={[0.18, 0.12, 0]} rotation={[0.3, 0.1, 0.48]} castShadow>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshStandardMaterial color="#81ab60" />
            </mesh>
          </>
        ) : null}
      </group>

      <WorldHtmlLabel
        hidden={hideLabel}
        position={[0, 1.66, 0.16]}
        className="world-sign-label"
      >
        <>
          <strong>Valkommen till</strong>
          <span>{label}</span>
        </>
      </WorldHtmlLabel>
    </group>
  );
}

function PerimeterFence({
  bounds,
  gatePosition,
  onGateClick,
  sceneId,
}: {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  gatePosition: [number, number, number];
  onGateClick?: (event: ThreeEvent<MouseEvent>) => void;
  sceneId: string;
}) {
  const isTulip = sceneId === "tulpanfarmen-farm";
  const fenceColor = isTulip ? "#fff8eb" : sceneId === "kvallsviken-farm" ? "#e7ddcb" : "#e5d5ba";
  const trimColor = isTulip ? "#d7c6a5" : sceneId === "granbacka-farm" ? "#8d7151" : "#9a7655";
  const inset = 0.62;
  const frontZ = Math.min(bounds.maxZ - inset, gatePosition[2]);
  const backZ = bounds.minZ + inset;
  const leftX = bounds.minX + inset;
  const rightX = bounds.maxX - inset;
  const gateHalfWidth = isTulip ? 2.2 : 1.9;
  const leftSpanCenter = (leftX + (gatePosition[0] - gateHalfWidth)) / 2;
  const leftSpanWidth = Math.max(0.5, gatePosition[0] - gateHalfWidth - leftX);
  const rightSpanCenter = ((gatePosition[0] + gateHalfWidth) + rightX) / 2;
  const rightSpanWidth = Math.max(0.5, rightX - (gatePosition[0] + gateHalfWidth));
  const sideDepth = backZ - frontZ;
  const backWidth = rightX - leftX;

  return (
    <group>
      <mesh position={[0, 0.46, backZ]} castShadow receiveShadow>
        <boxGeometry args={[backWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[0, 0.82, backZ]} castShadow receiveShadow>
        <boxGeometry args={[backWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftX, 0.46, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftX, 0.82, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightX, 0.46, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightX, 0.82, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftSpanCenter, 0.46, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[leftSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftSpanCenter, 0.82, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[leftSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightSpanCenter, 0.46, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[rightSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightSpanCenter, 0.82, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[rightSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      {[
        [leftX, 0.56, backZ],
        [rightX, 0.56, backZ],
        [leftX, 0.56, frontZ],
        [rightX, 0.56, frontZ],
        [gatePosition[0] - gateHalfWidth, 0.56, frontZ],
        [gatePosition[0] + gateHalfWidth, 0.56, frontZ],
      ].map((post, index) => (
        <mesh key={`fence-post-${index}`} position={post as [number, number, number]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 1, 0.14]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
      ))}
      <group position={gatePosition} onClick={onGateClick}>
        <mesh position={[-gateHalfWidth, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 1.06, 0.16]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
        <mesh position={[gateHalfWidth, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 1.06, 0.16]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
        <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[gateHalfWidth * 2 + 0.18, 0.14, 0.18]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
      </group>
    </group>
  );
}

function MagnifierFocusOverlay({
  focusTrack,
}: {
  focusTrack: WorldInteractable | null;
}) {
  const mode =
    focusTrack?.interactionType === "track"
      ? focusTrack.trackType === "snout"
        ? "snout"
        : "hoof"
      : "search";
  const caption =
    mode === "hoof"
      ? "Klovspar i fokus"
      : mode === "snout"
        ? "Trynmarke i fokus"
        : "Ga mot ett blinkande kryss";

  return (
    <Html fullscreen>
      <div className={`magnifier-overlay ${focusTrack ? "has-focus" : "is-searching"}`}>
        {focusTrack ? (
          <div className="magnifier-lens-shell is-centered">
            <div className={`magnifier-lens magnifier-lens-${mode}`}>
              <div className="magnifier-lens-glare" />
              <div className="magnifier-lens-grain" />
              {mode === "hoof" ? (
                <div className="magnifier-track magnifier-track-hoof">
                  {["is-first", "is-second", "is-third"].map((className) => (
                    <div key={className} className={`hoof-cluster ${className}`}>
                      <span className="hoof-half hoof-half-left" />
                      <span className="hoof-half hoof-half-right" />
                    </div>
                  ))}
                </div>
              ) : null}
              {mode === "snout" ? (
                <div className="magnifier-track magnifier-track-snout">
                  <div className="snout-mark">
                    <span className="snout-ring" />
                    <span className="nostril nostril-left" />
                    <span className="nostril nostril-right" />
                  </div>
                  <div className="snout-smudge snout-smudge-a" />
                  <div className="snout-smudge snout-smudge-b" />
                </div>
              ) : null}
              <div className="magnifier-caption">{caption}</div>
            </div>
            <div className="magnifier-handle" />
          </div>
        ) : (
          <div className="magnifier-guide-badge">
            Blinkande kryss visar spar. Ga nara ett kryss och tryck Enter.
          </div>
        )}
      </div>
    </Html>
  );
}

function WorldSceneGeometry({
  scene,
  interactables,
  discoveredInteractableIds,
  magnifierEnabled,
  focusPosition,
  focusedInteractableId,
  nearbyInteractableId,
  hideStaticLabels,
  hideGenericLabels,
  tulipCuddleActive = false,
  onInteractableClick,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  discoveredInteractableIds: string[];
  magnifierEnabled: boolean;
  focusPosition: Vector3Like;
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hideStaticLabels: boolean;
  hideGenericLabels: boolean;
  tulipCuddleActive?: boolean;
  onInteractableClick: (interactable: WorldInteractable) => void;
}) {
  function handleStructureClick(interactable: WorldInteractable | undefined, event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    if (interactable) {
      onInteractableClick(interactable);
    }
  }

  function shouldHideStaticLabel(interactable: WorldInteractable | undefined) {
    return (
      hideStaticLabels ||
      !shouldShowStaticStructureLabel(
        interactable?.id,
        focusedInteractableId,
        nearbyInteractableId,
      )
    );
  }

  if (scene.kind === "overworld") {
    const travelItems = interactables.filter((item) => item.interactionType === "travel");
    const teaserItems = interactables.filter((item) => item.interactionType === "teaser");
    const vehicleItems = interactables.filter((item) => item.interactionType === "vehicle");
    const nodeMap = new Map(scene.navigationNodes.map((node) => [node.id, node]));
    const renderedLinks = new Set<string>();
    const roadSegments = scene.navigationNodes.flatMap((node) =>
      node.links.flatMap((linkedNodeId) => {
        const linkedNode = nodeMap.get(linkedNodeId);

        if (!linkedNode) {
          return [];
        }

        const segmentKey = [node.id, linkedNodeId].sort().join("|");
        if (renderedLinks.has(segmentKey)) {
          return [];
        }

        renderedLinks.add(segmentKey);
        const roadStyle = getOverworldRoadStyle(node.id, linkedNodeId);

        return [
          {
            key: segmentKey,
            start: node.position,
            end: linkedNode.position,
            ...roadStyle,
          },
        ];
      }),
    );
    const sceneryCellSize = 26;
    const sceneryRadius = 4;
    const sceneryCenterX = Math.round(focusPosition.x / sceneryCellSize) * sceneryCellSize;
    const sceneryCenterZ = Math.round(focusPosition.z / sceneryCellSize) * sceneryCellSize;

    return (
      <>
        {roadSegments.map((segment) => (
          <RoadSegment
            key={segment.key}
            start={segment.start}
            end={segment.end}
            width={segment.width}
            color={segment.color}
            shoulderColor={segment.shoulderColor}
          />
        ))}
        <mesh position={[0, 0.055, 0]} receiveShadow>
          <cylinderGeometry args={[2, 2.28, 0.08, 24]} />
          <meshStandardMaterial color="#c7ab7c" />
        </mesh>
        <mesh position={[0, 0.09, 0]} receiveShadow>
          <torusGeometry args={[1.26, 0.12, 10, 22]} />
          <meshStandardMaterial color="#f2ddb3" />
        </mesh>
        {Array.from({ length: (sceneryRadius * 2 + 1) ** 2 }, (_, index) => {
          const span = sceneryRadius * 2 + 1;
          const offsetX = Math.floor(index / span) - sceneryRadius;
          const offsetZ = (index % span) - sceneryRadius;
          const worldX = sceneryCenterX + offsetX * sceneryCellSize;
          const worldZ = sceneryCenterZ + offsetZ * sceneryCellSize;
          const treeSeed = worldX * 0.043 + worldZ * 0.037;

          if (
            Math.abs(worldX) < 18 &&
            Math.abs(worldZ) < 18
          ) {
            return null;
          }

          if (seededNoise(treeSeed + 0.7) < 0.52) {
            return null;
          }

          return (
            <group key={`overworld-tree-${worldX}-${worldZ}`}>
              <Tree
                position={[
                  worldX + (seededNoise(treeSeed + 1.4) - 0.5) * 8,
                  0,
                  worldZ + (seededNoise(treeSeed + 2.1) - 0.5) * 8,
                ]}
                scale={0.84 + seededNoise(treeSeed + 3.2) * 0.58}
              />
              {seededNoise(treeSeed + 5.1) > 0.76 ? (
                <Tree
                  position={[
                    worldX + (seededNoise(treeSeed + 4.4) - 0.5) * 10,
                    0,
                    worldZ + (seededNoise(treeSeed + 5.7) - 0.5) * 10,
                  ]}
                  scale={0.72 + seededNoise(treeSeed + 6.3) * 0.42}
                />
              ) : null}
            </group>
          );
        })}
        {vehicleItems.map((vehicleSpot) => (
          <group key={vehicleSpot.id} position={[vehicleSpot.position.x, 0, vehicleSpot.position.z]}>
            <mesh position={[0, 0.03, 0]} receiveShadow>
              <boxGeometry args={[3.8, 0.06, 6]} />
              <meshStandardMaterial color="#a89477" />
            </mesh>
            <mesh position={[0, 0.07, 0]} receiveShadow>
              <boxGeometry args={[3.15, 0.02, 5.15]} />
              <meshStandardMaterial color="#e9dcc0" />
            </mesh>
          </group>
        ))}
        {travelItems.map((travel) => {
          const isTulipFarm = travel.destinationSceneId === "tulpanfarmen-farm";
          const palette =
            travel.caseId === "solglantan"
              ? { body: "#d56a46", roof: "#6f3a2c", scale: 0.55 }
              : travel.caseId === "kvallsviken"
                ? {
                    body: travel.locked ? "#7f95a1" : "#6d8fa2",
                    roof: "#42545e",
                    scale: 0.5,
                  }
                : {
                    body: travel.locked ? "#8d8878" : "#8e7358",
                    roof: "#56453a",
                    scale: 0.5,
                  };

          return (
            <group
              key={travel.id}
              position={[travel.position.x, 0, travel.position.z]}
              onClick={(event) => {
                event.stopPropagation();
                onInteractableClick(travel);
              }}
            >
              {isTulipFarm ? (
                <>
                  <GardenHouse position={[0, 0, 0.68]} scale={0.3} />
                  <TulipField position={[-1.5, 0, -0.92]} width={2.2} depth={1.7} rows={3} columns={4} colorOffset={0} />
                  <TulipField position={[1.5, 0, -0.92]} width={2.2} depth={1.7} rows={3} columns={4} colorOffset={3} />
                </>
              ) : (
                <Barn position={[0, 0, 0]} color={palette.body} roofColor={palette.roof} scale={palette.scale} />
              )}
              {travel.caseId === "kvallsviken" ? (
                <mesh position={[0, 0.04, 2.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                  <planeGeometry args={[2.8, 2.6]} />
                  <meshStandardMaterial color="#5f91b0" transparent opacity={0.85} />
                </mesh>
              ) : null}
              {travel.caseId === "granbacka" ? (
                <>
                  <Tree position={[-1.8, 0, 0.6]} scale={0.8} />
                  <Tree position={[1.6, 0, -0.3]} scale={0.72} />
                </>
              ) : null}
              <WorldHtmlLabel
                hidden={shouldHideStaticLabel(travel)}
                position={[0, isTulipFarm ? 2.7 : 2.5, 0]}
                className={`world-chip ${travel.locked ? "" : "world-chip-strong"}`.trim()}
              >
                {travel.locked ? `${travel.label} (last)` : travel.label}
              </WorldHtmlLabel>
            </group>
          );
        })}
        {teaserItems.map((teaser) => {
          const palette = getOverworldTeaserPalette(teaser);
          const teaserSeed = getInteractableSeed(teaser);

          return (
            <group
              key={teaser.id}
              position={[teaser.position.x, 0, teaser.position.z]}
              onClick={(event) => {
                event.stopPropagation();
                onInteractableClick(teaser);
              }}
            >
              <mesh position={[0, 0.02, 0.2]} receiveShadow>
                <boxGeometry args={[5.4, 0.1, 4.8]} />
                <meshStandardMaterial color={palette.field} />
              </mesh>
              <Barn position={[0, 0, 0]} color={palette.body} roofColor={palette.roof} scale={palette.scale}>
                <mesh position={[0, 1.05, -1.22]} castShadow>
                  <boxGeometry args={[1.1, 0.74, 0.1]} />
                  <meshStandardMaterial color={palette.trim} />
                </mesh>
              </Barn>
              {[
                [-2.7, 0, 2.1],
                [2.9, 0, -1.7],
                [3.3, 0, 2.5],
              ].map((offset, index) => {
                const treeScale = 0.7 + seededNoise(teaserSeed + index * 2.1) * 0.4;
                if (seededNoise(teaserSeed + index * 3.7 + 1.9) < 0.28) {
                  return null;
                }

                return (
                  <Tree
                    key={`${teaser.id}-tree-${index}`}
                    position={offset as [number, number, number]}
                    scale={treeScale}
                  />
                );
              })}
            </group>
          );
        })}
      </>
    );
  }

  if (scene.kind === "toilet") {
    const door = interactables[0];

    if (scene.farmCaseId === "kvallsviken") {
      return (
        <>
          <mesh position={[0, -0.02, -1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8, 10]} />
            <meshStandardMaterial color="#628cab" transparent opacity={0.92} />
          </mesh>
          <mesh position={[0, 0.12, 1.2]} receiveShadow>
            <boxGeometry args={[5.8, 0.24, 1.4]} />
            <meshStandardMaterial color="#b38c62" />
          </mesh>
          <group
            position={[-1, 0, -3]}
            onClick={(event) => {
              event.stopPropagation();
              if (door) {
                onInteractableClick(door);
              }
            }}
          >
            <Barn position={[0, 0, 0]} color="#8c654a" roofColor="#4c3d32" scale={0.64} />
            <WorldHtmlLabel
              hidden={shouldHideStaticLabel(door)}
              position={[0, 2.45, 0]}
              className="world-chip world-chip-strong"
            >
              Bryggdasset
            </WorldHtmlLabel>
          </group>
        </>
      );
    }

    if (scene.farmCaseId === "granbacka") {
      return (
        <>
          <Tree position={[-3.8, 0, 0.6]} scale={1.15} />
          <Tree position={[3.4, 0, 0.4]} scale={1.05} />
          <Tree position={[-1.8, 0, -4]} scale={0.9} />
          <group
            position={[0, 0, -3]}
            onClick={(event) => {
              event.stopPropagation();
              if (door) {
                onInteractableClick(door);
              }
            }}
          >
            <Barn position={[0, 0, 0]} color="#8b6b4d" roofColor="#47392e" scale={0.7} />
            <WorldHtmlLabel
              hidden={shouldHideStaticLabel(door)}
              position={[0, 2.55, 0]}
              className="world-chip world-chip-strong"
            >
              Grantoppsdasset
            </WorldHtmlLabel>
          </group>
        </>
      );
    }

    return (
      <>
        <Tree position={[-3.6, 0, 0]} scale={1.05} />
        <Tree position={[3.8, 0, 0]} scale={1.1} />
        <group
          position={[0, 0, -3]}
          onClick={(event) => {
            event.stopPropagation();
            if (door) {
              onInteractableClick(door);
            }
          }}
        >
          <Barn position={[0, 0, 0]} color="#ab7650" roofColor="#654534" scale={0.7} />
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(door)}
            position={[0, 2.6, 0]}
            className="world-chip world-chip-strong"
          >
            Dassdorren
          </WorldHtmlLabel>
        </group>
      </>
    );
  }

  if (scene.kind === "reveal") {
    if (scene.farmCaseId === "kvallsviken") {
      return (
        <>
          <mesh position={[0, 1.4, -5.6]} receiveShadow>
            <boxGeometry args={[7.8, 3.4, 0.5]} />
            <meshStandardMaterial color="#4d5660" />
          </mesh>
          <mesh position={[0, 0.08, -2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.2, 7.4]} />
            <meshStandardMaterial color="#6a5a48" />
          </mesh>
          <mesh position={[-2.1, 0.5, -4.4]} castShadow>
            <boxGeometry args={[1.2, 1, 1.2]} />
            <meshStandardMaterial color="#9a7a54" />
          </mesh>
          <mesh position={[2, 1, -4.8]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 2, 8]} />
            <meshStandardMaterial color="#c8a46b" />
          </mesh>
          <mesh position={[2, 1.62, -4.8]} castShadow>
            <torusGeometry args={[0.32, 0.06, 8, 16]} />
            <meshStandardMaterial color="#e5d6a2" />
          </mesh>
          {[[-1.2, 0.24, -4.45], [-0.65, 0.2, -4.2], [-0.18, 0.22, -4.48]].map((p, index) => (
            <group key={index} position={p as [number, number, number]}>
              <mesh castShadow>
                <sphereGeometry args={[0.2, 14, 14]} />
                <meshStandardMaterial color="#c95d42" />
              </mesh>
              <mesh position={[0.07, 0.17, 0]} rotation={[0, 0, 0.45]} castShadow>
                <boxGeometry args={[0.03, 0.08, 0.03]} />
                <meshStandardMaterial color="#6c4f3c" />
              </mesh>
            </group>
          ))}
        </>
      );
    }

    if (scene.farmCaseId === "granbacka") {
      return (
        <>
          <mesh position={[0, 1.4, -5.6]} receiveShadow>
            <boxGeometry args={[7.4, 3.4, 0.5]} />
            <meshStandardMaterial color="#5a5246" />
          </mesh>
          <mesh position={[0, 0.08, -2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.2, 7.4]} />
            <meshStandardMaterial color="#6a6658" />
          </mesh>
          {[-1.2, -0.85, -0.5, -0.15, 0.2, 0.55].map((offset) => (
            <mesh key={offset} position={[offset, 0.42, -4.65 + offset * 0.1]} rotation={[0, 0, 0.65]} castShadow>
              <capsuleGeometry args={[0.06, 0.7, 4, 8]} />
              <meshStandardMaterial color="#dfd2b2" />
            </mesh>
          ))}
          {[[-1.8, 0.55, -4.9], [1.6, 0.7, -5.1], [0.9, 0.95, -4.4]].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <sphereGeometry args={[0.18 + index * 0.04, 12, 12]} />
              <meshStandardMaterial color="#d6ddd8" transparent opacity={0.74 - index * 0.12} />
            </mesh>
          ))}
        </>
      );
    }

    return (
      <>
        <mesh position={[0, 1.4, -5.5]} receiveShadow>
          <boxGeometry args={[7, 3.4, 0.5]} />
          <meshStandardMaterial color="#61564b" />
        </mesh>
        <mesh position={[-3.2, 1.4, -1.2]} receiveShadow rotation={[0, 0.4, 0]}>
          <boxGeometry args={[0.5, 3.4, 6]} />
          <meshStandardMaterial color="#665b4f" />
        </mesh>
        <mesh position={[3.2, 1.4, -1.2]} receiveShadow rotation={[0, -0.4, 0]}>
          <boxGeometry args={[0.5, 3.4, 6]} />
          <meshStandardMaterial color="#665b4f" />
        </mesh>
        <mesh position={[0, 0.4, -5.6]} castShadow>
          <boxGeometry args={[2.6, 0.8, 1.4]} />
          <meshStandardMaterial color="#a98355" />
        </mesh>
        <mesh position={[-1.4, 0.35, -4.7]} castShadow>
          <boxGeometry args={[1.4, 0.7, 1.4]} />
          <meshStandardMaterial color="#8c6a4a" />
        </mesh>
        {[-0.6, -0.18, 0.24].map((offset) => (
          <mesh key={offset} position={[0.8 + offset, 0.28, -4.3 + offset * 0.16]} rotation={[0, 0, 0.2]} castShadow>
            <capsuleGeometry args={[0.14, 0.42, 4, 10]} />
            <meshStandardMaterial color="#dfd08c" />
          </mesh>
        ))}
      </>
    );
  }

  const clueInteractables = interactables.filter((item) => item.interactionType === "clue");
  const trackInteractables = interactables.filter((item) => item.interactionType === "track");
  const hideouts = interactables.filter((item) => item.interactionType === "hideout");
  const hideoutById = (hideoutId: string) =>
    hideouts.find((item) => item.hideoutId === hideoutId);
  const returnGate = interactables.find(
    (item) => item.interactionType === "travel" && item.destinationSceneId === "overworld",
  );
  const teaserById = (interactableId: string) =>
    interactables.find(
      (item) => item.id === interactableId && item.interactionType === "teaser",
    );
  const gatePosition: [number, number, number] = [
    returnGate?.position.x ?? 0,
    0,
    returnGate?.position.z ?? scene.bounds.maxZ - 0.62,
  ];
  const welcomeSignLabel = getWelcomeSignLabel(scene);
  const welcomeSignPosition = getWelcomeSignPosition(scene, gatePosition);

  if (scene.sceneId === "tulpanfarmen-farm") {
    const fountainFun = teaserById("tulip-fountain-fun");
    const benchFun = teaserById("tulip-bench-fun");
    const sommarskugganFun = teaserById("tulip-sommarskuggan-fun");

    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <mesh position={[0, 0.03, 3.8]} receiveShadow>
          <boxGeometry args={[7.8, 0.09, 10.4]} />
          <meshStandardMaterial color="#d9c49d" />
        </mesh>
        <mesh position={[0, 0.04, -2.9]} receiveShadow>
          <boxGeometry args={[3.1, 0.08, 11.8]} />
          <meshStandardMaterial color="#d5bd90" />
        </mesh>
        <mesh position={[0, 0.05, -7.8]} receiveShadow>
          <boxGeometry args={[8.4, 0.08, 2.2]} />
          <meshStandardMaterial color="#dcca9c" />
        </mesh>
        <group
          position={[0, 0, -1.4]}
          onClick={(event) => handleStructureClick(fountainFun, event)}
        >
          <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.55, 1.8, 0.18, 26]} />
            <meshStandardMaterial color="#efe4c8" />
          </mesh>
          <mesh position={[0, 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.92, 1.08, 0.52, 22]} />
            <meshStandardMaterial color="#7fb1c7" />
          </mesh>
          <mesh position={[0, 0.88, 0]} castShadow>
            <torusGeometry args={[1.08, 0.08, 10, 26]} />
            <meshStandardMaterial color="#f6f0df" />
          </mesh>
          {[
            [-0.26, 0.58, 0.12],
            [0.12, 0.57, -0.18],
            [0.28, 0.55, 0.18],
          ].map((position, index) => (
            <mesh key={`fountain-coin-${index}`} position={position as [number, number, number]} castShadow>
              <cylinderGeometry args={[0.07, 0.07, 0.02, 14]} />
              <meshStandardMaterial color="#d5b85b" />
            </mesh>
          ))}
          {[0, 1, 2].map((stream) => (
            <mesh
              key={`fountain-stream-${stream}`}
              position={[
                Math.sin(stream * 2.1) * 0.18,
                1.02 + stream * 0.16,
                Math.cos(stream * 1.7) * 0.16,
              ]}
              castShadow
            >
              <sphereGeometry args={[0.12 - stream * 0.02, 12, 12]} />
              <meshStandardMaterial color="#dff4fb" transparent opacity={0.7 - stream * 0.12} />
            </mesh>
          ))}
        </group>
        <GardenHouse position={[0, 0, -9.05]} scale={1.1} />
        <TulipField position={[-5.35, 0, 4.6]} width={6.4} depth={4.5} rows={6} columns={10} colorOffset={0} />
        <TulipField position={[5.35, 0, 4.6]} width={6.4} depth={4.5} rows={6} columns={10} colorOffset={2} />
        <TulipField position={[-5.45, 0, -1.7]} width={7.4} depth={5.1} rows={7} columns={11} colorOffset={4} />
        <TulipField position={[5.45, 0, -1.7]} width={7.4} depth={5.1} rows={7} columns={11} colorOffset={6} />
        <TulipField position={[-5.2, 0, -8.15]} width={5.9} depth={3.4} rows={5} columns={9} colorOffset={1} />
        <TulipField position={[5.2, 0, -8.15]} width={5.9} depth={3.4} rows={5} columns={9} colorOffset={3} />
        {!tulipCuddleActive ? (
          <Sommarskuggan
            position={[-4.9, 0, -7.4]}
            rotationY={0.24}
            scale={5.2}
            onClick={(event) => handleStructureClick(sommarskugganFun, event)}
          />
        ) : null}
        <group position={[0, 0, 6.8]} onClick={(event) => handleStructureClick(benchFun, event)}>
          <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.25, 0.12, 0.34]} />
            <meshStandardMaterial color="#885b3f" />
          </mesh>
          <mesh position={[0, 0.86, -0.12]} castShadow receiveShadow>
            <boxGeometry args={[2.25, 0.12, 0.28]} />
            <meshStandardMaterial color="#98684a" />
          </mesh>
          {[-0.88, 0.88].map((x) => (
            <group key={`bench-side-${x}`} position={[x, 0.28, 0.02]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.12, 0.58, 0.12]} />
                <meshStandardMaterial color="#67452f" />
              </mesh>
              <mesh position={[0, 0, -0.18]} castShadow receiveShadow>
                <boxGeometry args={[0.12, 0.58, 0.12]} />
                <meshStandardMaterial color="#67452f" />
              </mesh>
            </group>
          ))}
          {[-1.6, 1.6].map((x) => (
            <group key={`photo-post-${x}`} position={[x, 1.24, -0.26]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.18, 2.1, 0.18]} />
                <meshStandardMaterial color="#f3e8d0" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 2.18, -0.26]} castShadow receiveShadow>
            <boxGeometry args={[3.38, 0.18, 0.18]} />
            <meshStandardMaterial color="#f3e8d0" />
          </mesh>
          <mesh position={[0, 2.16, -0.18]} castShadow receiveShadow rotation={[0, 0, 0.14]}>
            <boxGeometry args={[0.82, 0.16, 0.08]} />
            <meshStandardMaterial color="#d46f78" />
          </mesh>
        </group>
        {[-3.9, 3.9].map((x) => (
          <mesh key={`hedge-front-${x}`} position={[x, 0.24, 8.05]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 0.34, 0.34]} />
            <meshStandardMaterial color="#6d994f" />
          </mesh>
        ))}
        {[-8.8, 8.8].map((x) => (
          <mesh key={`hedge-side-${x}`} position={[x, 0.24, -7.9]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.34, 0.34]} />
            <meshStandardMaterial color="#6c964e" />
          </mesh>
        ))}
        <Tree position={[-12.3, 0, 9.2]} scale={0.94} />
        <Tree position={[12.4, 0, 9.05]} scale={0.94} />
        <Tree position={[-12.4, 0, -10.1]} scale={1.02} />
        <Tree position={[12.2, 0, -10.1]} scale={1.02} />
        <Tree position={[-11.2, 0, -0.1]} scale={0.8} />
        <Tree position={[11.2, 0, -0.1]} scale={0.8} />
      </>
    );
  }

  if (scene.farmCaseId === "kvallsviken") {
    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <PlowedField
          position={[-13.2, 0, -1.3]}
          width={7.2}
          depth={10.6}
          rowCount={10}
          rotationY={0.08}
          soilColor="#816246"
          furrowColor="#614734"
        />
        <MeadowPatch
          position={[12.7, 0, -0.4]}
          width={8.2}
          depth={11.8}
          rotationY={-0.04}
          groundColor="#7ea779"
          tuftColor="#5e8758"
        />
        <Tractor position={[12.8, 0, 8.7]} rotationY={-0.44} bodyColor="#c05938" rimColor="#f0e3d2" />
        <HayBaleCluster position={[-11.3, 0, 6.1]} rotationY={0.18} baleColor="#d4bc74" />
        <MeadowPatch
          position={[9.4, 0, 5.4]}
          width={3.8}
          depth={3.4}
          rotationY={0.08}
          groundColor="#7ea275"
          tuftColor="#5d8356"
        />
        <mesh position={[0, -0.02, -2.4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[24, 8]} />
          <meshStandardMaterial color="#5d8fae" transparent opacity={0.88} />
        </mesh>
        <mesh position={[0, 0.08, 2]} receiveShadow>
          <boxGeometry args={[4.8, 0.16, 13]} />
          <meshStandardMaterial color="#c4a277" />
        </mesh>
        <mesh position={[-8, 0.18, -1]} receiveShadow>
          <boxGeometry args={[2.2, 0.2, 10]} />
          <meshStandardMaterial color="#9b7d5b" />
        </mesh>
        <group
          position={[-8, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("kva-boat-hall"), event)}
        >
          <Barn position={[0, 0, 0]} color="#6b8190" roofColor="#465660" scale={0.86} />
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("kva-boat-hall"))} position={[0, 2.65, 0]} className="world-chip">
            Bathallen
          </WorldHtmlLabel>
        </group>
        <group
          position={[8, 0, -6]}
          onClick={(event) => handleStructureClick(hideoutById("kva-net-shed"), event)}
        >
          <Barn position={[0, 0, 0]} color="#8e755d" roofColor="#554439" scale={0.74} />
          {[[-0.3, 1.2, 1.15], [0.2, 0.8, 1.08], [0.42, 1.44, 1.02]].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <torusGeometry args={[0.22 + index * 0.03, 0.03, 8, 18]} />
              <meshStandardMaterial color="#6d8ea1" />
            </mesh>
          ))}
        </group>
        <group
          position={[2, 0, -9]}
          onClick={(event) => handleStructureClick(hideoutById("kva-kelp-cellar"), event)}
        >
          <mesh position={[0, 0.34, 0]} castShadow>
            <boxGeometry args={[2.5, 0.68, 1.8]} />
            <meshStandardMaterial color="#617161" />
          </mesh>
          <mesh position={[0, 0.82, 0]} castShadow rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[1.85, 1.02, 4]} />
            <meshStandardMaterial color="#435248" />
          </mesh>
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("kva-kelp-cellar"))} position={[0, 2.25, 0]} className="world-chip">
            Tangkallaren
          </WorldHtmlLabel>
        </group>
        <group
          position={[10, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("kva-dance-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#b97a52" roofColor="#653d31" scale={0.9} />
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("kva-dance-barn"))} position={[0, 2.72, 0]} className="world-chip">
            Dansladan
          </WorldHtmlLabel>
        </group>
        <Tree position={[-10.4, 0, 6.8]} scale={0.85} />
        <Tree position={[10.5, 0, 6.2]} scale={0.82} />
        <Tree position={[4.6, 0, 7.8]} scale={0.74} />
        {clueInteractables.map((interactable) => (
          <ClueProp
            key={interactable.id}
            interactable={interactable}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
        {trackInteractables.map((interactable) => (
          <TrackProp
            key={interactable.id}
            interactable={interactable}
            magnifierEnabled={magnifierEnabled}
            discovered={discoveredInteractableIds.includes(interactable.id)}
            hideBeacon={hideGenericLabels}
            showBeaconLabel={shouldShowTrackBeaconLabel(
              interactable.id,
              discoveredInteractableIds,
              focusedInteractableId,
              nearbyInteractableId,
            )}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
      </>
    );
  }

  if (scene.farmCaseId === "granbacka") {
    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <PlowedField
          position={[-13.1, 0, 0.4]}
          width={7.4}
          depth={10.8}
          rowCount={10}
          rotationY={0.1}
          soilColor="#7f603f"
          furrowColor="#5d422b"
        />
        <MeadowPatch
          position={[12.6, 0, -0.1]}
          width={8}
          depth={11.6}
          rotationY={-0.06}
          groundColor="#93c56c"
          tuftColor="#709b50"
        />
        <Tractor position={[12.7, 0, 8.5]} rotationY={-0.54} bodyColor="#ca573d" rimColor="#eee4d2" />
        <HayBaleCluster position={[-10.8, 0, 6.3]} rotationY={0.24} baleColor="#ceb56c" />
        <MeadowPatch
          position={[8.8, 0, 5.3]}
          width={3.6}
          depth={3.2}
          rotationY={-0.1}
          groundColor="#8ebb70"
          tuftColor="#6e9954"
        />
        <Tree position={[-10.4, 0, 7.4]} scale={1.22} />
        <Tree position={[-7.8, 0, 8.3]} scale={0.96} />
        <Tree position={[9.6, 0, 7.2]} scale={1.08} />
        <Tree position={[10.6, 0, 3.4]} scale={0.92} />
        <Tree position={[-10.6, 0, 0.8]} scale={1.12} />
        <Tree position={[4.6, 0, -10.4]} scale={0.88} />
        <Tree position={[-11, 0, -6.2]} scale={0.98} />
        <Tree position={[-4.2, 0, -10.8]} scale={0.82} />
        <Tree position={[8.5, 0, -10.7]} scale={0.8} />
        <Tree position={[11.1, 0, -2.8]} scale={0.86} />
        <group
          position={[-8, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("gra-feed-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#9d7552" roofColor="#5c4637" scale={0.82} />
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("gra-feed-barn"))} position={[0, 2.62, 0]} className="world-chip">
            Foderboden
          </WorldHtmlLabel>
        </group>
        <group
          position={[2, 0, -9]}
          onClick={(event) => handleStructureClick(hideoutById("gra-bastu-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#8c6446" roofColor="#4a362b" scale={0.84} />
          {[[-0.24, 2.7, 0.1], [0.1, 3, -0.08], [0.34, 3.3, 0]].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <sphereGeometry args={[0.15 + index * 0.03, 12, 12]} />
              <meshStandardMaterial color="#dde4de" transparent opacity={0.78 - index * 0.1} />
            </mesh>
          ))}
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("gra-bastu-barn"))} position={[0, 2.68, 0]} className="world-chip">
            Bastulagarden
          </WorldHtmlLabel>
        </group>
        <group
          position={[8, 0, -6]}
          onClick={(event) => handleStructureClick(hideoutById("gra-log-stack"), event)}
        >
          {[[-0.38, 0.28, 0], [0, 0.28, 0.18], [0.36, 0.28, -0.12], [-0.2, 0.56, -0.2], [0.22, 0.56, 0.04]].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} rotation={[0, 0, 1.57]} castShadow>
              <cylinderGeometry args={[0.16, 0.16, 1.34, 10]} />
              <meshStandardMaterial color="#7b5e42" />
            </mesh>
          ))}
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("gra-log-stack"))} position={[0, 1.92, 0]} className="world-chip">
            Vedskjulet
          </WorldHtmlLabel>
        </group>
        <group
          position={[10, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("gra-hay-loft"), event)}
        >
          <Barn position={[0, 0, 0]} color="#b8925a" roofColor="#6b5137" scale={0.88} />
          <mesh position={[0, 1.18, 1.14]} castShadow>
            <boxGeometry args={[1.1, 1.2, 0.08]} />
            <meshStandardMaterial color="#694c38" />
          </mesh>
          <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("gra-hay-loft"))} position={[0, 2.72, 0]} className="world-chip">
            Holoftet
          </WorldHtmlLabel>
        </group>
        {clueInteractables.map((interactable) => (
          <ClueProp
            key={interactable.id}
            interactable={interactable}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
        {trackInteractables.map((interactable) => (
          <TrackProp
            key={interactable.id}
            interactable={interactable}
            magnifierEnabled={magnifierEnabled}
            discovered={discoveredInteractableIds.includes(interactable.id)}
            hideBeacon={hideGenericLabels}
            showBeaconLabel={shouldShowTrackBeaconLabel(
              interactable.id,
              discoveredInteractableIds,
              focusedInteractableId,
              nearbyInteractableId,
            )}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
      </>
    );
  }

  return (
    <>
      <PerimeterFence
        bounds={scene.bounds}
        gatePosition={gatePosition}
        sceneId={scene.sceneId}
        onGateClick={(event) => handleStructureClick(returnGate, event)}
      />
      <WelcomeSign
        position={welcomeSignPosition}
        label={welcomeSignLabel}
        sceneId={scene.sceneId}
        hideLabel={hideStaticLabels}
      />
      <PlowedField
        position={[-13.4, 0, -0.7]}
        width={7.6}
        depth={12.8}
        rowCount={12}
        rotationY={0.12}
        soilColor="#8b633e"
        furrowColor="#6a472b"
      />
      <MeadowPatch
        position={[12.8, 0, -0.2]}
        width={7.8}
        depth={11.8}
        rotationY={-0.06}
        groundColor="#98c771"
        tuftColor="#76a651"
      />
      <Tractor position={[12.8, 0, 8.6]} rotationY={-0.52} bodyColor="#d25c40" rimColor="#f0e7d4" />
      <HayBaleCluster position={[-11.4, 0, 6.2]} rotationY={0.16} baleColor="#d8c074" />
      <MeadowPatch
        position={[9.2, 0, 5.2]}
        width={4}
        depth={3.6}
        rotationY={-0.06}
        groundColor="#95c36c"
        tuftColor="#739f4e"
      />
      <Barn
        position={[-8.9, 0, -8]}
        color="#cf5d46"
        roofColor="#7b3326"
        onClick={(event) => handleStructureClick(hideoutById("sol-red-barn"), event)}
      />
      <Barn
        position={[7, 0, -6]}
        color="#c8a173"
        roofColor="#4f3b2f"
        scale={0.8}
        onClick={(event) => handleStructureClick(hideoutById("sol-tool-shed"), event)}
      />
      <Barn
        position={[10, 0, -8]}
        color="#9b7356"
        roofColor="#6c6f7d"
        scale={0.75}
        onClick={(event) => handleStructureClick(hideoutById("sol-rain-shelter"), event)}
      />
      <group
        position={[1, 0, -9]}
        onClick={(event) => handleStructureClick(hideoutById("sol-cellar"), event)}
      >
        <mesh position={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[2.6, 0.6, 1.8]} />
          <meshStandardMaterial color="#657354" />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[1.9, 1.1, 4]} />
          <meshStandardMaterial color="#4a4035" />
        </mesh>
        <WorldHtmlLabel hidden={shouldHideStaticLabel(hideoutById("sol-cellar"))} position={[0, 2.3, 0]} className="world-chip">
          Appelkallaren
        </WorldHtmlLabel>
      </group>
      {[
        [-2.35, 0.34, -4.9],
        [-1.7, 0.32, -4.55],
        [-1.1, 0.3, -5.1],
      ].map((position, index) => (
        <mesh key={index} position={position as [number, number, number]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.62, 14]} />
          <meshStandardMaterial color="#d8bf72" />
        </mesh>
      ))}
      <Tree position={[-10.5, 0, 5]} scale={1.3} />
      <Tree position={[-8.4, 0, 7.4]} />
      <Tree position={[9, 0, 5.4]} scale={1.1} />
      <Tree position={[10.4, 0, 2.2]} />
      <Tree position={[-1.5, 0, -8.5]} />
      <mesh position={[0, 0.06, 4]} receiveShadow>
        <boxGeometry args={[4.8, 0.12, 1.2]} />
        <meshStandardMaterial color="#cdb48b" />
      </mesh>
      {clueInteractables.map((interactable) => (
        <ClueProp
          key={interactable.id}
          interactable={interactable}
          onClick={(event) => {
            event.stopPropagation();
            onInteractableClick(interactable);
          }}
        />
      ))}
      {trackInteractables.map((interactable) => (
        <TrackProp
          key={interactable.id}
          interactable={interactable}
          magnifierEnabled={magnifierEnabled}
          discovered={discoveredInteractableIds.includes(interactable.id)}
          hideBeacon={hideGenericLabels}
          showBeaconLabel={shouldShowTrackBeaconLabel(
            interactable.id,
            discoveredInteractableIds,
            focusedInteractableId,
            nearbyInteractableId,
          )}
          onClick={(event) => {
            event.stopPropagation();
            onInteractableClick(interactable);
          }}
        />
      ))}
    </>
  );
}

function InteractiveLabels({
  scene,
  interactables,
  focusedInteractableId,
  nearbyInteractable,
  magnifierEnabled,
  activeVehicleLabel,
  onJump,
  hideGenericLabels,
  hideHud,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  focusedInteractableId: string | null;
  nearbyInteractable: WorldInteractable | null;
  magnifierEnabled: boolean;
  activeVehicleLabel: string | null;
  onJump: () => void;
  hideGenericLabels: boolean;
  hideHud: boolean;
}) {
  const hasTrackInteractables = interactables.some((item) => item.interactionType === "track");
  const nearbyInteractableId = nearbyInteractable?.id ?? null;
  const showJumpButton = !activeVehicleLabel && scene.kind !== "reveal";
  const nearbyPrompt =
    nearbyInteractable?.interactionType === "travel" && nearbyInteractable.locked
      ? `kolla ${nearbyInteractable.label.toLowerCase()}`
      : nearbyInteractable?.interactionType === "track" && !magnifierEnabled
        ? "sla pa forstoringsglaset vid det markerade sparet"
        : nearbyInteractable?.prompt.toLowerCase();

  return (
    <>
      {!hideGenericLabels
        ? interactables
            .filter((item) =>
              shouldShowGenericInteractableLabel({
                scene,
                interactable: item,
                focusedInteractableId,
                nearbyInteractableId,
              }),
            )
            .map((item) => (
              <WorldHtmlLabel
                key={`label-${item.id}`}
                position={[
                  item.position.x,
                  2.4,
                  item.position.z,
                ]}
                className={`world-chip ${
                  item.interactionType === "travel" || item.interactionType === "finishToilet"
                    ? "world-chip-strong"
                    : ""
                }`.trim()}
              >
                {item.label}
              </WorldHtmlLabel>
            ))
        : null}
      {scene.kind === "farm" && !hideHud ? (
        <Html fullscreen>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              {activeVehicleLabel
                ? `${activeVehicleLabel}: styr med WASD eller pilar, hall Shift for handbromssladd och tryck Enter for att hoppa ur.`
                : nearbyInteractable
                ? `Piltangenter/WASD for att ga. Space hoppar och Enter eller E later dig ${nearbyPrompt}.`
                : !hasTrackInteractables
                  ? scene.sceneId === "tulpanfarmen-farm"
                    ? "Promenera runt bland tulpanfalten, hoppa med Space och ga tillbaka genom parkgrinden nar du vill till overworlden."
                    : "Promenera runt i garden, hoppa med Space och ga tillbaka genom grinden nar du vill till overworlden."
                : magnifierEnabled
                  ? "Forstoringsglaset ar pa. Space hoppar. Folj de blinkande kryssen, ga nara sparet och tryck Enter."
                  : "Piltangenter/WASD for att ga, Space hoppar. Tryck F for forstoringsglaset och folj kryssmarkeringarna till sparen."}
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </Html>
      ) : null}
      {scene.kind === "overworld" && !hideHud ? (
        <Html fullscreen>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              {activeVehicleLabel
                ? `${activeVehicleLabel}: styr med WASD eller pilar, hall Shift for handbromssladd och tryck Enter for att hoppa ur.`
                : nearbyInteractable
                ? `Ga med pilarna eller WASD, hoppa med Space och tryck Enter eller E for att ${nearbyPrompt}.`
                : "Ga med pilarna eller WASD, hoppa med Space och stanna vid en gard eller Volvon for att trycka Enter."}
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </Html>
      ) : null}
      {scene.kind === "toilet" && !hideHud ? (
        <Html fullscreen>
          <div className="world-hud">
            <div className="world-chip world-hud-card">
              Ga med pilarna eller WASD, hoppa med Space och tryck Enter vid dassdorren.
            </div>
            {showJumpButton ? (
              <div className="world-hud-actions">
                <button type="button" className="world-tool-button" onClick={onJump}>
                  Hoppa
                </button>
              </div>
            ) : null}
          </div>
        </Html>
      ) : null}
      {nearbyInteractable && scene.kind !== "reveal" && !hideGenericLabels ? (
        <WorldHtmlLabel
          position={[nearbyInteractable.position.x, 3.1, nearbyInteractable.position.z]}
          className="world-chip world-chip-strong"
        >
          {`Enter/E: ${
            nearbyInteractable.interactionType === "track" && !magnifierEnabled
              ? "Vanta, forstoringsglaset kravs"
              : nearbyInteractable.interactionType === "track" && magnifierEnabled
                ? nearbyInteractable.prompt
              : nearbyInteractable.interactionType === "travel" && nearbyInteractable.locked
                ? `Kolla ${nearbyInteractable.label}`
                : nearbyInteractable.prompt
          }`}
        </WorldHtmlLabel>
      ) : null}
    </>
  );
}

function SceneRenderer({
  scene,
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
  const vehicleActors = scene.vehicleActors ?? [];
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
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [tulipCuddleActive, setTulipCuddleActive] = useState(false);
  const activeVehicleIdRef = useRef<string | null>(null);
  const vehicleCameraYawRef = useRef(0);
  const nearbyInteractable =
    scene.interactables.find((item) => item.id === nearbyInteractableId) ?? null;
  const activeVehicle = activeVehicleId ? vehicleById.get(activeVehicleId) ?? null : null;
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
      scene.sceneId !== "tulpanfarmen-farm" ||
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
  }, [activeDialogueId, activeDialogueVersion, scene.sceneId]);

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
    if (scene.kind === "reveal" || activeVehicleIdRef.current) {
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
    onPlayerPositionChange(scene.sceneId, toVectorLike(vehicleState.position));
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
    const clampedExitPosition = clampPositionToBounds(toVectorLike(exitPositionVector), scene.bounds);
    currentPositionRef.current.set(clampedExitPosition.x, clampedExitPosition.y, clampedExitPosition.z);
    lastPersistedPositionRef.current = clampedExitPosition;
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    clearDirectionalControls();
    syncActiveVehicleId(null);
    onPlayerPositionChange(scene.sceneId, clampedExitPosition);
    vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
  }

  function handleSceneInteractable(interactable: WorldInteractable) {
    if (interactable.interactionType !== "vehicle") {
      onInteractable(interactable);
      return;
    }

    const vehicle = vehicleByInteractableId.get(interactable.id);
    if (!vehicle) {
      onInteractable(interactable);
      return;
    }

    if (activeVehicleIdRef.current === vehicle.id) {
      exitVehicle(vehicle);
      return;
    }

    enterVehicle(vehicle);
    onInteractable(interactable);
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

  useEffect(() => {
    const initialPosition = getSafeScenePosition(playerPosition, scene.bounds, scene.spawnPosition);
    currentPositionRef.current = vec3(initialPosition);
    movementTargetRef.current = null;
    pendingInteractionRef.current = null;
    vehicleStatesRef.current = createVehicleStateMap(scene.vehicleActors);
    activeVehicleIdRef.current = null;
    setActiveVehicleId(null);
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
  }, [scene.kind, scene.sceneId]);

  useEffect(() => {
    return () => {
      vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
    };
  }, []);

  useEffect(() => {
    if (scene.kind === "reveal") {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase();

      if (key === "arrowup" || key === "w") {
        event.preventDefault();
        setDirectionalControl("up", true);
        syncFootMovementState();
        return;
      }

      if (key === "arrowdown" || key === "s") {
        event.preventDefault();
        setDirectionalControl("down", true);
        syncFootMovementState();
        return;
      }

      if (key === "arrowleft" || key === "a") {
        event.preventDefault();
        setDirectionalControl("left", true);
        syncFootMovementState();
        return;
      }

      if (key === "arrowright" || key === "d") {
        event.preventDefault();
        setDirectionalControl("right", true);
        syncFootMovementState();
        return;
      }

      if (key === "shift") {
        event.preventDefault();
        setDirectionalControl("handbrake", true);
        return;
      }

      if (key === "h" && activeVehicleIdRef.current && !event.repeat) {
        event.preventDefault();
        onVehicleHorn?.();
        return;
      }

      if (key === " " && !event.repeat) {
        event.preventDefault();

        if (activeVehicleIdRef.current) {
          interactionRequestedRef.current = true;
        } else {
          requestJump();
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
        scene.kind === "farm" &&
        hasTrackInteractables &&
        !activeVehicleIdRef.current
      ) {
        event.preventDefault();
        onToggleMagnifier();
      }
    }

    function handleKeyUp(event: KeyboardEvent) {
      const key = event.key.toLowerCase();

      if (key === "arrowup" || key === "w") {
        setDirectionalControl("up", false);
      }

      if (key === "arrowdown" || key === "s") {
        setDirectionalControl("down", false);
      }

      if (key === "arrowleft" || key === "a") {
        setDirectionalControl("left", false);
      }

      if (key === "arrowright" || key === "d") {
        setDirectionalControl("right", false);
      }

      if (key === "shift") {
        setDirectionalControl("handbrake", false);
      }

      syncFootMovementState();
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      keyStateRef.current = {
        up: false,
        down: false,
        left: false,
        right: false,
        handbrake: false,
      };
      interactionRequestedRef.current = false;
      setIsKeyboardMoving(false);
    };
  }, [hasTrackInteractables, onToggleMagnifier, onVehicleHorn, scene.kind]);

  function queueMovement(destinationNodeId: string, interaction?: WorldInteractable) {
    if (activeVehicleIdRef.current) {
      return;
    }

    const startNodeId = findNearestNodeId(scene.navigationNodes, toVectorLike(currentPositionRef.current));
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
    if (scene.kind === "reveal" || activeVehicleIdRef.current) {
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

    if (jumpRequestedRef.current && scene.kind !== "reveal" && !activeVehicleIdRef.current) {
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
      currentPositionRef.current.lerp(vec3(scene.spawnPosition), 0.05);

      if (progress >= 1 && !revealDoneRef.current) {
        revealDoneRef.current = true;
        onRevealReady();
      }
    } else {
      const keyboardVector = new THREE.Vector3(
        (keyStateRef.current.right ? 1 : 0) - (keyStateRef.current.left ? 1 : 0),
        0,
        (keyStateRef.current.down ? 1 : 0) - (keyStateRef.current.up ? 1 : 0),
      );
      const hasKeyboardInput = keyboardVector.lengthSq() > 0;

      if (activeVehicleIdRef.current) {
        const vehicle = vehicleById.get(activeVehicleIdRef.current);
        const vehicleState = vehicle
          ? vehicleStatesRef.current[activeVehicleIdRef.current]
          : null;

        if (!vehicle || !vehicleState) {
          syncActiveVehicleId(null);
          vehicleAudioChangeRef.current?.(inactiveVehicleEngineState);
        } else {
          const accelerate = keyStateRef.current.up ? 1 : 0;
          const brakeOrReverse = keyStateRef.current.down ? 1 : 0;
          const handbrake = keyStateRef.current.handbrake;
          const steerInput =
            (keyStateRef.current.left ? 1 : 0) - (keyStateRef.current.right ? 1 : 0);
          const currentForward = new THREE.Vector3(
            Math.sin(vehicleState.rotationY),
            0,
            Math.cos(vehicleState.rotationY),
          );
          const currentRight = new THREE.Vector3(
            Math.cos(vehicleState.rotationY),
            0,
            -Math.sin(vehicleState.rotationY),
          );
          let forwardSpeed = vehicleState.velocity.dot(currentForward);
          let lateralSpeed = vehicleState.velocity.dot(currentRight);

          if (accelerate > 0) {
            forwardSpeed += vehicle.physics.acceleration * delta;
          }

          if (brakeOrReverse > 0) {
            if (forwardSpeed > 0.18) {
              forwardSpeed = moveNumberTowards(
                forwardSpeed,
                0,
                vehicle.physics.brakePower * delta,
              );
            } else {
              forwardSpeed -= vehicle.physics.reverseAcceleration * delta;
            }
          }

          if (!accelerate && !brakeOrReverse) {
            forwardSpeed = moveNumberTowards(forwardSpeed, 0, vehicle.physics.drag * delta);
          }

          if (handbrake) {
            forwardSpeed = moveNumberTowards(
              forwardSpeed,
              0,
              vehicle.physics.handbrakeDrag * delta,
            );
          }

          forwardSpeed = THREE.MathUtils.clamp(
            forwardSpeed,
            -vehicle.physics.maxReverseSpeed,
            vehicle.physics.maxForwardSpeed,
          );

          const speedRatio = THREE.MathUtils.clamp(
            Math.abs(forwardSpeed) / vehicle.physics.maxForwardSpeed,
            0,
            1,
          );
          const targetSteerAngle = steerInput * (handbrake ? 0.76 : 0.62);
          vehicleState.steerAngle = THREE.MathUtils.lerp(
            vehicleState.steerAngle,
            targetSteerAngle,
            Math.min(1, delta * vehicle.physics.steerResponse),
          );

          const throttleIntent = accelerate > 0 ? 1 : brakeOrReverse > 0 ? -1 : 0;
          const isBraking =
            (brakeOrReverse > 0 && forwardSpeed > 0.18) || handbrake;

          if (steerInput !== 0 && (Math.abs(forwardSpeed) > 0.02 || throttleIntent !== 0)) {
            const reverseModifier =
              forwardSpeed < -0.08 || (Math.abs(forwardSpeed) <= 0.08 && throttleIntent < 0)
                ? -1
                : 1;
            const driftBoost =
              handbrake && speedRatio > 0.08 ? vehicle.physics.driftTurnBoost : 1;
            const effectiveSpeedRatio = Math.max(
              speedRatio,
              handbrake ? 0.34 : throttleIntent !== 0 ? 0.22 : 0,
            );
            const turnGrip = handbrake ? 0.72 : throttleIntent !== 0 ? 0.58 : 0.42;
            vehicleState.rotationY +=
              vehicleState.steerAngle *
              reverseModifier *
              vehicle.physics.turnRate *
              delta *
              (turnGrip + effectiveSpeedRatio * 1.04) *
              driftBoost;
          }

          const forward = new THREE.Vector3(
            Math.sin(vehicleState.rotationY),
            0,
            Math.cos(vehicleState.rotationY),
          );
          const right = new THREE.Vector3(
            Math.cos(vehicleState.rotationY),
            0,
            -Math.sin(vehicleState.rotationY),
          );
          const grip = handbrake ? vehicle.physics.handbrakeGrip : vehicle.physics.grip;
          lateralSpeed = THREE.MathUtils.lerp(
            lateralSpeed,
            0,
            Math.min(1, delta * grip),
          );

          if (handbrake && Math.abs(forwardSpeed) > 0.85 && steerInput !== 0) {
            lateralSpeed += steerInput * Math.abs(forwardSpeed) * 0.92 * delta;
          }

          vehicleState.velocity.copy(
            forward.clone().multiplyScalar(forwardSpeed).add(right.clone().multiplyScalar(lateralSpeed)),
          );

          const unclampedPosition = vehicleState.position
            .clone()
            .add(vehicleState.velocity.clone().multiplyScalar(delta));
          const clampedPosition = clampPositionToBounds(
            toVectorLike(unclampedPosition),
            scene.bounds,
          );

          if (
            Math.abs(clampedPosition.x - unclampedPosition.x) > 0.001 ||
            Math.abs(clampedPosition.z - unclampedPosition.z) > 0.001
          ) {
            vehicleState.velocity.multiplyScalar(0.12);
            forwardSpeed *= 0.12;
            lateralSpeed *= 0.08;
          }

          vehicleState.speed = vehicleState.velocity.dot(
            new THREE.Vector3(Math.sin(vehicleState.rotationY), 0, Math.cos(vehicleState.rotationY)),
          );
          vehicleState.position.set(clampedPosition.x, clampedPosition.y, clampedPosition.z);
          vehicleState.wheelSpin += vehicleState.speed * delta * 3;
          vehicleState.driftAmount = THREE.MathUtils.clamp(
            Math.abs(lateralSpeed) / Math.max(1.4, vehicle.physics.maxForwardSpeed * 0.34),
            0,
            1,
          );
          vehicleState.handbrakeAmount = THREE.MathUtils.lerp(
            vehicleState.handbrakeAmount,
            handbrake ? 1 : 0,
            Math.min(1, delta * 11),
          );
          vehicleState.bodyRoll = THREE.MathUtils.lerp(
            vehicleState.bodyRoll,
            -vehicleState.steerAngle * (0.06 + speedRatio * 0.17) +
              (handbrake ? steerInput * 0.05 : 0),
            Math.min(1, delta * 8),
          );
          const brakeLightTarget = THREE.MathUtils.clamp(
            (isBraking ? 0.82 : 0) + (handbrake ? 0.24 : 0),
            0,
            1,
          );
          const reverseLightTarget = brakeOrReverse > 0 && vehicleState.speed < -0.12 ? 1 : 0;
          vehicleState.brakeLightAmount = THREE.MathUtils.lerp(
            vehicleState.brakeLightAmount,
            brakeLightTarget,
            Math.min(1, delta * 10),
          );
          vehicleState.reverseLightAmount = THREE.MathUtils.lerp(
            vehicleState.reverseLightAmount,
            reverseLightTarget,
            Math.min(1, delta * 12),
          );
          currentPositionRef.current.copy(vehicleState.position);
          playerGroupRef.current.position.copy(vehicleState.position);
          playerGroupRef.current.rotation.set(0, vehicleState.rotationY, 0);

          if (interactionRequestedRef.current) {
            interactionRequestedRef.current = false;
            exitVehicle(vehicle);
          } else {
            vehicleAudioChangeRef.current?.({
              active: true,
              speedNormalized: speedRatio,
              throttleAmount:
                accelerate > 0 ? 1 : brakeOrReverse > 0 && vehicleState.speed < -0.12 ? 0.62 : 0,
              slipAmount: vehicleState.driftAmount,
              handbrake,
              reversing: reverseLightTarget > 0.2,
              brakeAmount: brakeLightTarget,
            });

            const currentPosition = toVectorLike(vehicleState.position);
            const movedSincePersist =
              distanceBetweenPosition(lastPersistedPositionRef.current, currentPosition) > 0.65;
            const enoughTimePassed = clock.elapsedTime - lastPersistedAtRef.current > 0.14;

            if (movedSincePersist && enoughTimePassed) {
              onPlayerPositionChange(scene.sceneId, currentPosition);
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

          const direction = movementTargetRef.current
            .clone()
            .sub(currentPositionRef.current);
          const distance = direction.length();

          if (distance <= 0.12) {
            currentPositionRef.current.copy(movementTargetRef.current);
            onPlayerPositionChange(scene.sceneId, nextNode.position);
            lastPersistedPositionRef.current = nextNode.position;
            lastPersistedAtRef.current = clock.elapsedTime;
            movementTargetRef.current = null;

            setWaypoints((currentWaypoints) => {
              const remaining = currentWaypoints.slice(1);

              if (remaining.length === 0 && pendingInteractionRef.current) {
                const readyInteraction = pendingInteractionRef.current;
                pendingInteractionRef.current = null;
                handleSceneInteractable(readyInteraction);
              }

              return remaining;
            });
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
          : magnifierFocusPoint ?? currentPositionRef.current;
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
      : new THREE.Vector3(
          0,
          scene.camera.height * zoomFactor,
          scene.camera.distance * zoomFactor,
        );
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

  const npcActors = scene.npcActors.map((npc) => {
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
        onPointerOut={() => setFocusedInteractableId((current) => (current === interactable?.id ? null : current))}
      >
        <ActorFigure
          primaryColor={npc.primaryColor}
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
        scene={scene}
        onGroundClick={handleGroundClick}
        focusPosition={toVectorLike(currentPositionRef.current)}
      />
      <WorldSceneGeometry
        scene={scene}
        interactables={scene.interactables}
        discoveredInteractableIds={discoveredInteractableIds}
        magnifierEnabled={magnifierEnabled}
        focusPosition={toVectorLike(currentPositionRef.current)}
        focusedInteractableId={focusedInteractableId}
        nearbyInteractableId={nearbyInteractableId}
        hideStaticLabels={hideStaticLabels}
        hideGenericLabels={hideGenericLabels}
        tulipCuddleActive={tulipCuddleActive}
        onInteractableClick={(interactable) => queueMovement(interactable.navigationNodeId, interactable)}
      />
      <OnkiActorEntity
        scene={scene}
        playerPositionRef={currentPositionRef}
        observedOnkiMomentIds={observedOnkiMomentIds}
        onOnkiObservation={onOnkiObservation}
        onOnkiSoundCue={onOnkiSoundCue}
      />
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
        <Html fullscreen>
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
        </Html>
      ) : null}
      {magnifierEnabled && scene.kind === "farm" && !activeVehicleId && !hideMagnifierOverlay ? (
        <MagnifierFocusOverlay focusTrack={magnifierFocusTrack} />
      ) : null}
      {overlayDebugConfig.enabled ? (
        <OverlayAuditPanel snapshot={overlayAuditSnapshot} />
      ) : null}
      {tulipCuddleActive ? (
        <TulipCuddleMoment avatarConfig={avatarConfig} character={character} />
      ) : null}
      <group ref={playerGroupRef} position={[playerPosition.x, playerPosition.y, playerPosition.z]}>
        <ActorFigure
          primaryColor={avatarConfig.primaryColor}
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

function FallbackSceneView({
  scene,
  character,
  interactables,
  onInteractable,
  onPlayerPositionChange,
  onVehicleAudioChange,
  onVehicleHorn,
  onRevealReady,
}: {
  scene: WorldLevelConfig;
  character: PlayerCharacter;
  interactables: WorldInteractable[];
  onInteractable: (interactable: WorldInteractable) => void;
  onPlayerPositionChange: (sceneId: SceneId, position: Vector3Like) => void;
  onVehicleAudioChange?: (state: VehicleEngineState) => void;
  onVehicleHorn?: () => void;
  onRevealReady: () => void;
}) {
  useEffect(() => {
    if (scene.kind === "reveal") {
      onRevealReady();
    }
  }, [onRevealReady, scene.kind]);

  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);
  const [jumpMessage, setJumpMessage] = useState<string | null>(null);
  const [vehicleStates, setVehicleStates] = useState<Record<string, VehicleActorState>>(
    createVehicleStateMap(scene.vehicleActors),
  );

  useEffect(() => {
    setActiveVehicleId(null);
    setJumpMessage(null);
    setVehicleStates(createVehicleStateMap(scene.vehicleActors));
    onVehicleAudioChange?.(inactiveVehicleEngineState);
  }, [scene.sceneId, scene.vehicleActors]);

  useEffect(() => {
    if (!activeVehicleId) {
      onVehicleAudioChange?.(inactiveVehicleEngineState);
      return;
    }

    onVehicleAudioChange?.({
      active: true,
      speedNormalized: 0.12,
      throttleAmount: 0.08,
      slipAmount: 0,
      handbrake: false,
      reversing: false,
      brakeAmount: 0,
    });
  }, [activeVehicleId, onVehicleAudioChange]);

  const sortedInteractables = [...interactables].sort((left, right) =>
    left.label.localeCompare(right.label),
  );
  const activeVehicle = scene.vehicleActors?.find((vehicle) => vehicle.id === activeVehicleId) ?? null;

  function moveFallbackVehicle(action: "forward" | "reverse" | "left" | "right" | "handbrake") {
    if (!activeVehicle) {
      return;
    }

    setVehicleStates((currentStates) => {
      const currentVehicleState = currentStates[activeVehicle.id];
      if (!currentVehicleState) {
        return currentStates;
      }

      const nextRotation =
        action === "left"
          ? currentVehicleState.rotationY + 0.42
          : action === "right"
            ? currentVehicleState.rotationY - 0.42
            : action === "handbrake"
              ? currentVehicleState.rotationY + 0.62
              : currentVehicleState.rotationY;
      const distance =
        action === "forward"
          ? 1.15
          : action === "reverse"
            ? -0.8
            : action === "handbrake"
              ? 0.6
              : 0;
      const translated = currentVehicleState.position.clone().add(
        new THREE.Vector3(Math.sin(nextRotation) * distance, 0, Math.cos(nextRotation) * distance),
      );
      const clamped = clampPositionToBounds(toVectorLike(translated), scene.bounds);
      const nextState: VehicleActorState = {
        ...currentVehicleState,
        position: vec3(clamped),
        rotationY: nextRotation,
        speed: action === "reverse" ? -0.8 : action === "handbrake" ? 1.2 : distance,
        driftAmount: action === "handbrake" ? 0.78 : action === "left" || action === "right" ? 0.28 : 0,
        handbrakeAmount: action === "handbrake" ? 1 : 0,
        bodyRoll: action === "left" ? -0.08 : action === "right" ? 0.08 : action === "handbrake" ? -0.16 : 0,
        brakeLightAmount: action === "handbrake" ? 1 : 0,
        reverseLightAmount: action === "reverse" ? 1 : 0,
      };

      onPlayerPositionChange(scene.sceneId, clamped);
      onVehicleAudioChange?.({
        active: true,
        speedNormalized: action === "reverse" ? 0.18 : action === "handbrake" ? 0.46 : 0.34,
        throttleAmount: action === "left" || action === "right" ? 0.24 : 0.68,
        slipAmount: action === "handbrake" ? 0.9 : action === "left" || action === "right" ? 0.24 : 0,
        handbrake: action === "handbrake",
        reversing: action === "reverse",
        brakeAmount: action === "handbrake" ? 1 : action === "reverse" ? 0.12 : 0,
      });
      return {
        ...currentStates,
        [activeVehicle.id]: nextState,
      };
    });
  }

  return (
    <div className="world-fallback">
      <div className="world-fallback-header">
        <strong>{scene.title}</strong>
        <span>{character.name} ror sig i fallback-laget for test eller icke-WebGL.</span>
      </div>
      <p className="placeholder-copy">
        Fallback-laget anvander knappar, sa alla figurer kan hoppa med Hoppa-knappen. I riktiga
        3D-vyn gar du med piltangenter eller WASD, hoppar med Space och interagerar med Enter eller E.
        Volvon far dessutom Shift-handbroms och H-tuta i 3D-vyn.
      </p>
      {jumpMessage ? <p className="placeholder-copy">{jumpMessage}</p> : null}
      {scene.kind === "reveal" ? (
        <p className="placeholder-copy">
          Reveal-laget kor som en liten fallback-scen. Overlayn fortsatter nar Onki ar redo.
        </p>
      ) : null}
      {activeVehicle ? (
        <div className="world-fallback-actions">
          <button type="button" className="world-action-button" onClick={() => moveFallbackVehicle("forward")}>
            Gasa fram
          </button>
          <button type="button" className="world-action-button" onClick={() => moveFallbackVehicle("left")}>
            Svang vanster
          </button>
          <button type="button" className="world-action-button" onClick={() => moveFallbackVehicle("right")}>
            Svang hoger
          </button>
          <button type="button" className="world-action-button" onClick={() => moveFallbackVehicle("reverse")}>
            Backa
          </button>
          <button type="button" className="world-action-button" onClick={() => moveFallbackVehicle("handbrake")}>
            Dra handbromsen
          </button>
          <button type="button" className="world-action-button" onClick={() => onVehicleHorn?.()}>
            Tuta
          </button>
          <button
            type="button"
            className="world-action-button"
            onClick={() => {
              const currentVehicleState = vehicleStates[activeVehicle.id];
              const exitPosition = currentVehicleState
                ? clampPositionToBounds(
                    toVectorLike(
                      currentVehicleState.position
                        .clone()
                        .add(applyYawToOffset(activeVehicle.exitOffset, currentVehicleState.rotationY)),
                    ),
                    scene.bounds,
                  )
                : activeVehicle.position;
              onPlayerPositionChange(scene.sceneId, exitPosition);
              setActiveVehicleId(null);
              onVehicleAudioChange?.(inactiveVehicleEngineState);
            }}
          >
            Hoppa ur Volvon
          </button>
        </div>
      ) : (
        <div className="world-fallback-actions">
          <button
            type="button"
            className="world-action-button"
            onClick={() => setJumpMessage(`${character.name} tar ett hopp i fallback-laget.`)}
          >
            Hoppa
          </button>
          {sortedInteractables.length > 0 ? (
            sortedInteractables.map((interactable) => (
              <button
                key={interactable.id}
                type="button"
                className="world-action-button"
                onClick={() => {
                  if (interactable.interactionType === "vehicle") {
                    const vehicle = scene.vehicleActors?.find(
                      (candidate) => candidate.interactableId === interactable.id,
                    );

                    if (vehicle) {
                      setActiveVehicleId(vehicle.id);
                    }
                  }

                  onPlayerPositionChange(scene.sceneId, interactable.position);
                  onInteractable(interactable);
                }}
              >
                {interactable.prompt}
              </button>
            ))
          ) : (
            <div className="world-action-button">
              Inga direkta interaktioner har. Promenera runt och anvand knappen till overworlden nar du vill tillbaka.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function WorldViewport(props: WorldViewportProps) {
  const overlayDebugConfig = useMemo(
    () =>
      parseOverlayDebugParams(
        typeof window === "undefined" ? "" : window.location.search,
        import.meta.env.DEV,
      ),
    [],
  );

  if (!supportsWebGL()) {
    return (
      <FallbackSceneView
        scene={props.scene}
        character={props.character}
        interactables={props.scene.interactables}
        onInteractable={props.onInteractable}
        onPlayerPositionChange={props.onPlayerPositionChange}
        onVehicleAudioChange={props.onVehicleAudioChange}
        onVehicleHorn={props.onVehicleHorn}
        onRevealReady={props.onRevealReady}
      />
    );
  }

  return (
    <div className="world-canvas-shell">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        camera={{ position: [0, 9, 9], fov: 44, near: 0.1, far: 180 }}
      >
        <SceneRenderer {...props} overlayDebugConfig={overlayDebugConfig} />
      </Canvas>
    </div>
  );
}
