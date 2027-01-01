import { useFrame } from "@react-three/fiber";
import { useRef, useState } from "react";
import type { Group } from "three";
import type { Vector3Like } from "../../domain/model";
import type { PetCompanion } from "../../domain/petCompanion";
import {
  stepPetFollow,
  type PetFollowPose,
  type PetGroundQuery,
} from "../../domain/world/petFollow";
import { lerpAngle } from "../shared/math";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import { AnimalBody } from "../actors/animals/AnimalBody";

export function PetCompanionActor({
  pet,
  getPlayer,
  ground,
  paused,
}: {
  pet: PetCompanion;
  getPlayer: () => { position: Vector3Like; yaw: number };
  ground: PetGroundQuery;
  paused: () => boolean;
}) {
  const group = useRef<Group>(null),
    pose = useRef<PetFollowPose | null>(null);
  const [visual, setVisual] = useState({ visible: false, walking: false });
  const status = useRef(visual);
  const accumulator = useRef(0.05);
  useFrame((_state, delta) => {
    const model = group.current;
    if (!model || paused()) return;
    // Bound the terrain/obstacle queries to 20 Hz and interpolate smoothly at
    // render speed. A suspended tab never executes a burst of catch-up steps.
    accumulator.current += Math.min(0.1, Math.max(0, delta));
    if (accumulator.current >= 0.05) {
      const player = getPlayer();
      pose.current = stepPetFollow(pose.current, player.position, player.yaw, 0.05, ground);
      accumulator.current = Math.min(0.05, accumulator.current - 0.05);
    }
    const next = pose.current;
    if (next) {
      const jump =
        !model.visible ||
        Math.hypot(model.position.x - next.position.x, model.position.z - next.position.z) > 4;
      if (jump) model.position.set(next.position.x, next.position.y, next.position.z);
      else {
        model.position.x += (next.position.x - model.position.x) * Math.min(1, delta * 14);
        model.position.z += (next.position.z - model.position.z) * Math.min(1, delta * 14);
        model.position.y += (next.position.y - model.position.y) * Math.min(1, delta * 10);
      }
      model.rotation.y = jump
        ? next.yaw
        : lerpAngle(model.rotation.y, next.yaw, Math.min(1, delta * 11));
    }
    model.visible = !!next;
    const value = { visible: !!next, walking: !!next?.walking };
    if (value.visible !== status.current.visible || value.walking !== status.current.walking) {
      status.current = value;
      setVisual(value);
    }
  });
  const dog = pet.species === "dog";
  return (
    <group name={`pet-companion:${pet.species}`} ref={group} visible={false}>
      <AnimalBody id={pet.species} lod="high" walking={visual.walking} />
      <group
        name="companion-collar"
        position={dog ? [0, 0.53, 0.3] : [0, 0.325, 0.192]}
        rotation={[Math.PI / 10, 0, 0]}
      >
        <mesh castShadow>
          <torusGeometry args={[dog ? 0.145 : 0.105, dog ? 0.017 : 0.013, 6, 16]} />
          <meshStandardMaterial color={dog ? "#466d91" : "#ad576b"} roughness={0.9} />
        </mesh>
        <mesh name="companion-brass-tag" position={[0, dog ? -0.13 : -0.095, 0.027]}>
          <sphereGeometry args={[dog ? 0.032 : 0.024, 8, 6]} />
          <meshStandardMaterial color="#d5b472" roughness={0.48} metalness={0.2} />
        </mesh>
      </group>
      {visual.visible && (
        <WorldHtmlLabel position={[0, dog ? 1.05 : 0.73, 0]} className="world-chip">
          {pet.name}
        </WorldHtmlLabel>
      )}
    </group>
  );
}
