import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, MeshStandardMaterial } from "three";
import { createAnimalGeometry, type AnimalId } from "./animalGeometry";
import type { AnimalLod } from "./animalPrimitives";
/** Standalone visual rig; callers own position, locomotion, and physics. */
export function AnimalBody({
  id,
  lod = "high",
  walking = false,
  phase = 0,
}: {
  id: AnimalId;
  lod?: AnimalLod;
  walking?: boolean;
  phase?: number;
}) {
  const rig = useMemo(() => createAnimalGeometry(id, lod), [id, lod]);
  const material = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }),
    [],
  );
  const groups = useRef(new Map<string, Group>());
  useEffect(
    () => () => {
      rig.forEach((node) => node.geometry.dispose());
    },
    [rig],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    for (const node of rig) {
      const group = groups.current.get(node.name);
      if (!group) continue;
      group.rotation.x =
        node.name === "head" && (id === "hen" || id === "rooster")
          ? walking
            ? 0.09 * Math.sin(t * 8)
            : 1.05 * Math.pow(Math.max(0, Math.sin(t * 1.4)), 8)
          : node.stride * (walking ? 0.27 * Math.sin(t * 7) : 0);
      group.rotation.y = node.name === "tail" ? 0.16 * Math.sin(t * (walking ? 6 : 1.6)) : 0;
      group.rotation.z = node.name.startsWith("wing-")
        ? (node.name.endsWith("right") ? 1 : -1) * 0.025 * Math.sin(t * 1.7)
        : 0;
    }
  });
  return (
    <group>
      {rig.map((node) => (
        <group
          key={node.name}
          position={node.pivot}
          ref={(group) => {
            if (group) groups.current.set(node.name, group);
            else groups.current.delete(node.name);
          }}
        >
          <mesh
            geometry={node.geometry}
            material={material}
            castShadow
            receiveShadow
            dispose={null}
          />
        </group>
      ))}
    </group>
  );
}
