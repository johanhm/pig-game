import type {
  PlayerCharacter,
  SceneId,
  Vector3Like,
  VehicleEngineState,
  WorldInteractable,
  WorldLevelConfig,
  WorldVehiclePose,
} from "../../domain/model";
import type { OpenWorldRenderView } from "../../domain/world/types";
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
  worldView,
  worldVehicle,
  onWorldVehicleChange,
  character,
  interactables,
  onInteractable,
  onPlayerPositionChange,
  onVehicleAudioChange,
  onVehicleHorn,
  onRevealReady,
}: {
  scene: WorldLevelConfig;
  worldView: OpenWorldRenderView;
  worldVehicle: WorldVehiclePose | null;
  onWorldVehicleChange: (position: Vector3Like, vehicle: WorldVehiclePose) => void;
  character: PlayerCharacter;
  interactables: WorldInteractable[];
  onInteractable: (interactable: WorldInteractable, position?: Vector3Like) => void;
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

  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(
    worldVehicle?.occupied ? (scene.vehicleActors?.[0]?.id ?? null) : null,
  );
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

  const regionId = worldView.currentRegionId;
  const localInteractions = new Set(
    worldView.interactionBindings
      .filter((binding) => binding.regionId === regionId)
      .map((binding) => binding.interactableId),
  );
  const sortedInteractables = interactables
    .filter((item) => localInteractions.has(item.id) || item.interactionType === "vehicle")
    .sort((left, right) => left.label.localeCompare(right.label));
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

    onWorldVehicleChange(clamped, { position: clamped, rotationY: nextRotation, occupied: true });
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
      {scene.kind === "reveal" || scene.kind === "toilet" ? null : activeVehicle ? (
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
              if (currentVehicleState)
                onWorldVehicleChange(exitPosition, {
                  position: toVectorLike(currentVehicleState.position),
                  rotationY: currentVehicleState.rotationY,
                  occupied: false,
                });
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
          {worldView.regions
            .filter((region) => region.id !== regionId)
            .map((region) => (
              <button
                type="button"
                className="world-action-button"
                key={region.id}
                data-region-id={region.id}
                onClick={() =>
                  onPlayerPositionChange(scene.sceneId, {
                    x: region.origin.x + region.localScene.spawnPosition.x,
                    y: 0,
                    z: region.origin.z + region.localScene.spawnPosition.z,
                  })
                }
              >
                {region.id === "tulpanfarmen"
                  ? "Besok Tulpanfarmen"
                  : `Res till ${region.localScene.title.replace(" i 3D", "")}`}
              </button>
            ))}
          {regionId ? (
            <button
              type="button"
              className="world-action-button"
              onClick={() => {
                const region = worldView.regions.find((region) => region.id === regionId)!;
                onPlayerPositionChange(scene.sceneId, {
                  x: region.origin.x,
                  y: 0,
                  z: region.bounds.maxZ + 3,
                });
              }}
            >
              Ga genom grinden
            </button>
          ) : null}
          {sortedInteractables.length > 0 ? (
            sortedInteractables.map((interactable) => (
              <button
                key={interactable.id}
                data-interactable-id={interactable.id}
                type="button"
                className="world-action-button"
                onClick={() => {
                  if (interactable.interactionType === "vehicle") {
                    const vehicle = scene.vehicleActors?.find(
                      (candidate) => candidate.interactableId === interactable.id,
                    );

                    if (vehicle) {
                      setActiveVehicleId(vehicle.id);
                      onWorldVehicleChange(vehicle.position, {
                        position: vehicle.position,
                        rotationY: vehicle.rotationY,
                        occupied: true,
                      });
                    }
                  }

                  const position =
                    interactable.interactionType === "rocket"
                      ? (scene.navigationNodes.find(
                          (node) => node.id === interactable.navigationNodeId,
                        )?.position ?? interactable.position)
                      : interactable.position;
                  onPlayerPositionChange(scene.sceneId, position);
                  onInteractable(interactable, position);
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
