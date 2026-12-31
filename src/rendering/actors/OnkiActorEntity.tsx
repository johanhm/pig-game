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
import { useEffect, useMemo, useRef } from "react";
import { createOnkiModel } from "./models/heroModels";
import { disposeModel, getModelMaterials, requireJoint } from "./models/geometry";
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
  const model = useMemo(createOnkiModel, []);
  useEffect(() => () => disposeModel(model), [model]);
  const bodyRef = { current: requireJoint(model, "body") };
  const headRef = { current: requireJoint(model, "head") };
  const tailRef = { current: requireJoint(model, "tail") };
  const legRefs = { current: [0, 1, 2, 3].map((index) => requireJoint(model, `leg_${index}`)) };
  const materials = useMemo(() => getModelMaterials(model), [model]);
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

    materials.forEach((material) => {
      const transparent = visibility < 0.999;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
      material.opacity = visibility;
      material.depthWrite = visibility > 0.4;
      // All material roles follow the same sighting visibility; highlights cannot leak the hidden actor.
      const isSkin = material.name === "skin" || material.name === "skinBlush";
      const isAccent = material.name === "accent" || material.name === "eyeHighlight";
      const isSolid = sequence.appearance === "solid";
      material.color.set(
        material.name === "skinBlush" && isSolid
          ? "#cc8b96"
          : material.name === "eyeHighlight" && isSolid
            ? "#fff4de"
            : isSkin
              ? palette.skin
              : isAccent
                ? palette.accent
                : material.name === "hoof"
                  ? palette.hoof
                  : palette.detail,
      );
      material.emissive.set(isSkin || isAccent ? palette.emissive : "#000000");
      material.emissiveIntensity = isSkin
        ? palette.emissiveIntensity
        : isAccent
          ? palette.emissiveIntensity * 0.75
          : 0;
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

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={model} dispose={null} />
    </group>
  );
}
