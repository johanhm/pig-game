import type {
  OnkiAppearance,
  OnkiBehaviorBeat,
  OnkiBehaviorState,
  OnkiObservation,
  OnkiSoundCue,
  WorldLevelConfig,
} from "../../domain/model";
import {
  distanceBetweenPosition,
  lerpAngle,
  lerpNumber,
  smoothStep,
  toVectorLike,
} from "../shared/math";
import * as THREE from "three";
import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";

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

export function OnkiActorEntity({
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
            distanceBetweenPosition(playerPosition, sighting.triggerPosition) <=
              sighting.triggerRadius && nowMs - cooldownStartedAt >= sighting.cooldownMs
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
    if (currentBeat.soundCue && !sequence.soundCueBeatIndexes.includes(pose.beatIndex)) {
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
    let lift: number;
    let headPitch: number;
    let headLift = 0;
    let headForward = 0;
    let bodyRoll = 0;
    let tailSwing: number;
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
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[-0.46, -0.02, 0]} scale={[0.86, 0.72, 0.82]} castShadow>
          <sphereGeometry args={[0.44, 18, 18]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[0.48, 0.02, 0]} scale={[0.84, 0.74, 0.82]} castShadow>
          <sphereGeometry args={[0.46, 18, 18]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[0, -0.12, 0]} scale={[0.92, 0.52, 0.74]} castShadow>
          <sphereGeometry args={[0.48, 16, 16]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(accentMaterialsRef, value)}
            color="#f5c9cb"
          />
        </mesh>
      </group>
      <group ref={headRef} position={[0.86, 1.05, 0.02]}>
        <mesh scale={[0.96, 0.84, 0.84]} castShadow>
          <sphereGeometry args={[0.44, 18, 18]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[0.06, 0.28, 0.22]} rotation={[0, 0, -0.52]} castShadow>
          <coneGeometry args={[0.14, 0.32, 4]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[0.06, 0.28, -0.2]} rotation={[0, 0, -0.26]} castShadow>
          <coneGeometry args={[0.14, 0.32, 4]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(skinMaterialsRef, value)}
            color="#e4a7ac"
          />
        </mesh>
        <mesh position={[0.42, -0.04, 0.02]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.2, 0.18, 0.34, 18]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(accentMaterialsRef, value)}
            color="#f5c9cb"
          />
        </mesh>
        <mesh position={[0.53, -0.05, 0.08]} castShadow>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(detailMaterialsRef, value)}
            color="#3e2b22"
          />
        </mesh>
        <mesh position={[0.53, -0.05, -0.04]} castShadow>
          <sphereGeometry args={[0.04, 10, 10]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(detailMaterialsRef, value)}
            color="#3e2b22"
          />
        </mesh>
        <mesh position={[0.18, 0.08, 0.17]} castShadow>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(detailMaterialsRef, value)}
            color="#3e2b22"
          />
        </mesh>
        <mesh position={[0.18, 0.08, -0.13]} castShadow>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial
            ref={(value) => registerMaterial(detailMaterialsRef, value)}
            color="#3e2b22"
          />
        </mesh>
      </group>
      <mesh ref={tailRef} position={[-0.72, 1.18, 0]} rotation={[0, 0, 0.9]} castShadow>
        <torusGeometry args={[0.14, 0.035, 8, 16]} />
        <meshStandardMaterial
          ref={(value) => registerMaterial(hoofMaterialsRef, value)}
          color="#8a6556"
        />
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
          <meshStandardMaterial
            ref={(value) => registerMaterial(hoofMaterialsRef, value)}
            color="#8a6556"
          />
        </mesh>
      ))}
    </group>
  );
}
