import type { Vector3Like, WorldInteractable } from "../../domain/model";
import * as THREE from "three";
import { clampPositionToBounds } from "../../domain/navigation";

export function vec3(position: Vector3Like) {
  return new THREE.Vector3(position.x, position.y, position.z);
}

export function toVectorLike(vector: THREE.Vector3): Vector3Like {
  return {
    x: Number(vector.x.toFixed(3)),
    y: Number(vector.y.toFixed(3)),
    z: Number(vector.z.toFixed(3)),
  };
}

export function distanceBetweenPosition(a: Vector3Like, b: Vector3Like) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function lerpNumber(start: number, end: number, progress: number) {
  return start + (end - start) * progress;
}

export function lerpAngle(start: number, end: number, progress: number) {
  const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
  return start + delta * progress;
}

export function faceGroupUpright(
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

export function smoothStep(progress: number) {
  return progress * progress * (3 - 2 * progress);
}

export function moveNumberTowards(current: number, target: number, maxDelta: number) {
  if (current < target) {
    return Math.min(current + maxDelta, target);
  }

  if (current > target) {
    return Math.max(current - maxDelta, target);
  }

  return current;
}

function isFiniteVectorLike(position: Vector3Like | null | undefined): position is Vector3Like {
  return (
    !!position &&
    Number.isFinite(position.x) &&
    Number.isFinite(position.y) &&
    Number.isFinite(position.z)
  );
}

export function getSafeScenePosition(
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

export function seededNoise(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453123;
  return value - Math.floor(value);
}

export function findNearbyInteractable(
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
