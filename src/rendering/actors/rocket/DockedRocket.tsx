import { useEffect, useMemo } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import type { Vector3Like } from "../../../domain/model";
import { disposeModel } from "../models/geometry";
import { createRocketModel } from "./rocketModel";
/** Placement adapter. The caller resolves the normal world interaction before boarding. */
export function DockedRocket({
  position,
  yaw,
  onInteract,
}: {
  position: Vector3Like;
  yaw: number;
  onInteract: () => void;
}) {
  const model = useMemo(createRocketModel, []);
  useEffect(() => () => disposeModel(model), [model]);
  return (
    <group
      position={[position.x, position.y, position.z]}
      rotation={[0, yaw, 0]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        event.stopPropagation();
        onInteract();
      }}
    >
      <primitive object={model} dispose={null} />
    </group>
  );
}
