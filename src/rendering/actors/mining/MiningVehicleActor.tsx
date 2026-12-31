import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as T from "three";
import { disposeModel, getModelMaterials, requireJoint } from "../models/geometry";
import { createMinerModel, MINER_ROLLERS, type MinerLod } from "./minerModel";
import { DRILL_MODEL_CENTER, DRILL_MODEL_SCALE } from "../../../domain/mining";

/** Render-only projection of the pure mining domain. Position is the game body center.
 * Actual movement/excavation/terrain collision remain exclusively domain-owned. */
export interface MinerVisualPose {
  readonly position: readonly [number, number, number];
  readonly heading: readonly [number, number, number];
  readonly moving: -1 | 0 | 1;
  readonly drilling: boolean;
}
export const MINER_PLAY_SCALE = DRILL_MODEL_SCALE;
export const MINER_BODY_CENTER = DRILL_MODEL_CENTER;
const center = new T.Vector3(...MINER_BODY_CENTER);
export function minerDisplayRotation(heading: MinerVisualPose["heading"]) {
  if (!heading.every(Number.isFinite) || Math.hypot(...heading) < 0.00001)
    return new T.Quaternion();
  const [x, y, z] = heading;
  return new T.Quaternion().setFromEuler(
    new T.Euler(-Math.atan2(y, Math.hypot(x, z)), Math.atan2(x, z), 0, "YXZ"),
  );
}
export function MiningVehicleActor({
  pose,
  lod = "high",
  scale = MINER_PLAY_SCALE,
  onInteract,
}: {
  pose: MinerVisualPose;
  lod?: MinerLod;
  scale?: number;
  onInteract?: () => void;
}) {
  const root = useRef<T.Group>(null);
  const model = useMemo(() => createMinerModel(lod), [lod]);
  const rig = useMemo(
    () => ({
      drill: requireJoint(model, "drill"),
      rollers: MINER_ROLLERS.map((name) => requireJoint(model, name)),
      body: requireJoint(model, "body"),
      glow: getModelMaterials(model).find((m) => m.name === "glow"),
    }),
    [model],
  );
  const target = useMemo(() => minerDisplayRotation(pose.heading), [pose.heading]);
  const [initialRotation] = useState(target);
  useEffect(() => () => disposeModel(model), [model]);
  useFrame((_, delta) => {
    if (!root.current) return;
    const dt = Math.max(0, Math.min(0.1, delta));
    root.current.position.set(...pose.position);
    // Render only the accepted yaw/pitch pose. Quaternion interpolation can
    // introduce unproved roll between poses and exceed the pitch hull.
    root.current.quaternion.copy(target);
    rig.drill.rotation.z += pose.drilling ? dt * 6 : 0;
    for (const roller of rig.rollers) roller.rotation.x += pose.moving * dt * 5;
    rig.body.position.y = pose.drilling ? Math.sin(rig.drill.rotation.z * 6) * 0.025 : 0;
    if (rig.glow)
      rig.glow.emissiveIntensity = pose.drilling
        ? 0.85 + Math.sin(rig.drill.rotation.z * 2) * 0.1
        : 0.6;
  });
  return (
    <group
      ref={root}
      position={pose.position}
      quaternion={initialRotation}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (onInteract) {
          event.stopPropagation();
          onInteract();
        }
      }}
    >
      <group scale={scale}>
        <group position={center.clone().negate()}>
          <primitive object={model} dispose={null} />
        </group>
      </group>
    </group>
  );
}
