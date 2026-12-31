import type {
  PlayerCharacter,
  SceneId,
  Vector3Like,
  VehicleEngineState,
  WorldInteractable,
  WorldLevelConfig,
} from "../../domain/model";
import { useEffect, useState } from "react";
import {
  applyYawToOffset,
  createVehicleStateMap,
  inactiveVehicleEngineState,
  type VehicleActorState,
} from "../shared/vehicleState";
import * as THREE from "three";
import { clampPositionToBounds } from "../../domain/navigation";
import { toVectorLike, vec3 } from "../shared/math";

export function FallbackSceneView({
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
  const [vehicleStates, setVehicleStates] = useState<Record<string, VehicleActorState>>(() =>
    createVehicleStateMap(scene.vehicleActors),
  );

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
  const activeVehicle =
    scene.vehicleActors?.find((vehicle) => vehicle.id === activeVehicleId) ?? null;

  function moveFallbackVehicle(action: "forward" | "reverse" | "left" | "right" | "handbrake") {
    if (!activeVehicle) {
      return;
    }

    const currentVehicleState = vehicleStates[activeVehicle.id];
    if (!currentVehicleState) return;

    const nextRotation =
      action === "left"
        ? currentVehicleState.rotationY + 0.42
        : action === "right"
          ? currentVehicleState.rotationY - 0.42
          : action === "handbrake"
            ? currentVehicleState.rotationY + 0.62
            : currentVehicleState.rotationY;
    const distance =
      action === "forward" ? 1.15 : action === "reverse" ? -0.8 : action === "handbrake" ? 0.6 : 0;
    const translated = currentVehicleState.position
      .clone()
      .add(
        new THREE.Vector3(Math.sin(nextRotation) * distance, 0, Math.cos(nextRotation) * distance),
      );
    const clamped = clampPositionToBounds(toVectorLike(translated), scene.bounds);
    const nextState: VehicleActorState = {
      ...currentVehicleState,
      position: vec3(clamped),
      rotationY: nextRotation,
      speed: action === "reverse" ? -0.8 : action === "handbrake" ? 1.2 : distance,
      driftAmount:
        action === "handbrake" ? 0.78 : action === "left" || action === "right" ? 0.28 : 0,
      handbrakeAmount: action === "handbrake" ? 1 : 0,
      bodyRoll:
        action === "left" ? -0.08 : action === "right" ? 0.08 : action === "handbrake" ? -0.16 : 0,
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
    setVehicleStates({ ...vehicleStates, [activeVehicle.id]: nextState });
  }

  return (
    <div className="world-fallback">
      <div className="world-fallback-header">
        <strong>{scene.title}</strong>
        <span>{character.name} ror sig i fallback-laget for test eller icke-WebGL.</span>
      </div>
      <p className="placeholder-copy">
        Fallback-laget anvander knappar, sa alla figurer kan hoppa med Hoppa-knappen. I riktiga
        3D-vyn gar du med piltangenter eller WASD, hoppar med Space och interagerar med Enter eller
        E. Volvon far dessutom Shift-handbroms och H-tuta i 3D-vyn.
      </p>
      {jumpMessage ? <p className="placeholder-copy">{jumpMessage}</p> : null}
      {scene.kind === "reveal" ? (
        <p className="placeholder-copy">
          Reveal-laget kor som en liten fallback-scen. Overlayn fortsatter nar Onki ar redo.
        </p>
      ) : null}
      {activeVehicle ? (
        <div className="world-fallback-actions">
          <button
            type="button"
            className="world-action-button"
            onClick={() => moveFallbackVehicle("forward")}
          >
            Gasa fram
          </button>
          <button
            type="button"
            className="world-action-button"
            onClick={() => moveFallbackVehicle("left")}
          >
            Svang vanster
          </button>
          <button
            type="button"
            className="world-action-button"
            onClick={() => moveFallbackVehicle("right")}
          >
            Svang hoger
          </button>
          <button
            type="button"
            className="world-action-button"
            onClick={() => moveFallbackVehicle("reverse")}
          >
            Backa
          </button>
          <button
            type="button"
            className="world-action-button"
            onClick={() => moveFallbackVehicle("handbrake")}
          >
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
                        .add(
                          applyYawToOffset(activeVehicle.exitOffset, currentVehicleState.rotationY),
                        ),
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
              Inga direkta interaktioner har. Promenera runt och anvand knappen till overworlden nar
              du vill tillbaka.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
