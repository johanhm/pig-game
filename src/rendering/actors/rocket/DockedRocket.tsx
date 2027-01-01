import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";
import type { ThreeEvent } from "@react-three/fiber";
import type { Vector3Like } from "../../../domain/model";
import { disposeModel } from "../models/geometry";
import { createRocketModel } from "./rocketModel";
/** Placement adapter. The caller resolves the normal world interaction before boarding. */
export function DockedRocket({
  position,
  yaw,
  onInteract,
  airborne = false,
  motion,
}: {
  position: Vector3Like;
  yaw: number;
  onInteract: () => void;
  airborne?: boolean;
  motion?: MutableRefObject<Vector3Like | null>;
}) {
  const model = useMemo(createRocketModel, []);
  const group = useRef<Group>(null);
  useFrame(() => {
    const p = motion?.current;
    if (p) group.current?.position.set(p.x, p.y, p.z);
  });
  useEffect(() => () => disposeModel(model), [model]);
  return (
    <group
      ref={group}
      position={[position.x, position.y, position.z]}
      rotation={[0, yaw, 0]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        onInteract();
      }}
    >
      <group rotation={[airborne ? Math.PI * 0.28 : 0, 0, 0]}>
        <primitive object={model} dispose={null} />
      </group>
    </group>
  );
}
