import { Fragment, useEffect, useMemo, useRef, type ReactNode } from "react";
import { createPortal, useFrame, type ThreeEvent } from "@react-three/fiber";
import * as T from "three";
import type { TrailerState } from "../../../domain/farmActivity/tow";
import type { VehicleActorState } from "../../shared/vehicleState";
import { disposeModel, requireJoint, getModelMaterials } from "../models/geometry";
import {
  createFarmTractorModel,
  createFarmTrailerModel,
  createHayBaleModel,
  TRACTOR_STEER_JOINTS,
  TRACTOR_WHEEL_JOINTS,
  TRAILER_WHEEL_JOINTS,
  type FarmVehicleLod,
} from "./tractorModel";

/** Reads the existing vehicle simulation's accepted pose, never performs movement. */
export function FarmTractor({
  state,
  lod = "high",
  color,
  occupied = false,
  ghost = false,
  driver,
  onInteract,
}: {
  state: VehicleActorState;
  lod?: FarmVehicleLod;
  color?: string;
  occupied?: boolean;
  ghost?: boolean;
  driver?: ReactNode;
  onInteract?: () => void;
}) {
  const root = useRef<T.Group>(null);
  const model = useMemo(() => {
    const tractor = createFarmTractorModel(lod, color);
    if (ghost) {
      for (const mat of getModelMaterials(tractor)) {
        mat.transparent = true;
        mat.opacity = 0.3;
        mat.depthWrite = false;
      }
      tractor.traverse((object) => {
        if (object instanceof T.Mesh) {
          object.castShadow = false;
          object.raycast = () => undefined;
        }
      });
    }
    return tractor;
  }, [lod, color, ghost]);
  const rig = useMemo(
    () => ({
      steer: TRACTOR_STEER_JOINTS.map((name) => requireJoint(model, name)),
      spin: TRACTOR_WHEEL_JOINTS.map((name) => requireJoint(model, name)),
      seat: requireJoint(model, "driver-seat"),
    }),
    [model],
  );
  useEffect(() => () => disposeModel(model), [model]);
  useFrame(() => {
    if (!root.current) return;
    root.current.position.copy(state.position);
    root.current.rotation.y = state.rotationY;
    rig.steer.forEach((o) => (o.rotation.y = state.steerAngle * 0.8));
    rig.spin.forEach((o) => (o.rotation.x = state.wheelSpin));
  });
  return (
    <group
      ref={root}
      position={state.position}
      rotation={[0, state.rotationY, 0]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (onInteract) {
          event.stopPropagation();
          onInteract();
        }
      }}
    >
      <primitive object={model} dispose={null} />
      {occupied
        ? createPortal(
            driver ?? (
              <group>
                <mesh position={[0, 0.22, 0]}>
                  <capsuleGeometry args={[0.18, 0.32, 4, 10]} />
                  <meshStandardMaterial color="#518ca4" />
                </mesh>
                <mesh position={[0, 0.62, 0]}>
                  <sphereGeometry args={[0.19, 16, 12]} />
                  <meshStandardMaterial color="#e9b888" />
                </mesh>
                <mesh position={[0, 0.8, 0]}>
                  <sphereGeometry args={[0.2, 14, 10]} />
                  <meshStandardMaterial color="#d7a643" />
                </mesh>
              </group>
            ),
            rig.seat,
          )
        : null}
    </group>
  );
}
export function FarmTrailer({
  trailer,
  rollingSpeed = 0,
  readTrailer,
  readSpeed,
  lod = "high",
  onInteract,
}: {
  trailer: TrailerState;
  rollingSpeed?: number;
  readTrailer?: () => TrailerState;
  readSpeed?: () => number;
  lod?: FarmVehicleLod;
  onInteract?: () => void;
}) {
  const root = useRef<T.Group>(null);
  const model = useMemo(() => createFarmTrailerModel(lod), [lod]);
  const hay = useMemo(() => [createHayBaleModel(lod), createHayBaleModel(lod)], [lod]);
  const rig = useMemo(
    () => ({
      wheels: TRAILER_WHEEL_JOINTS.map((name) => requireJoint(model, name)),
      cargo: [requireJoint(model, "cargo-A"), requireJoint(model, "cargo-B")],
    }),
    [model],
  );
  useEffect(
    () => () => {
      disposeModel(model);
      hay.forEach(disposeModel);
    },
    [model, hay],
  );
  useFrame((_, dt) => {
    if (!root.current) return;
    const live = readTrailer?.() ?? trailer;
    const speed = readSpeed?.() ?? rollingSpeed;
    root.current.position.set(live.pose.position.x, live.pose.position.y, live.pose.position.z);
    root.current.rotation.y = live.pose.yaw;
    rig.wheels.forEach(
      (wheel) =>
        (wheel.rotation.x += live.attachedTo
          ? Math.max(-20, Math.min(20, speed)) * Math.min(0.1, dt) * 3
          : 0),
    );
  });
  return (
    <group
      ref={root}
      position={[trailer.pose.position.x, trailer.pose.position.y, trailer.pose.position.z]}
      rotation={[0, trailer.pose.yaw, 0]}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (onInteract) {
          event.stopPropagation();
          onInteract();
        }
      }}
    >
      <primitive object={model} dispose={null} />
      {trailer.cargo === "hay"
        ? rig.cargo.map((socket, i) => (
            <Fragment key={socket.name}>
              {createPortal(<primitive object={hay[i]} dispose={null} />, socket)}
            </Fragment>
          ))
        : null}
    </group>
  );
}
export function HayBale({
  position,
  lod = "high",
}: {
  position: readonly [number, number, number];
  lod?: FarmVehicleLod;
}) {
  const model = useMemo(() => createHayBaleModel(lod), [lod]);
  useEffect(() => () => disposeModel(model), [model]);
  return (
    <group position={position}>
      <primitive object={model} dispose={null} />
    </group>
  );
}
