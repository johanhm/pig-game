import type { VehicleActorConfig } from "../../domain/model";
import type { VehicleActorState } from "../shared/vehicleState";
import { createPortal, type ThreeEvent, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { createClassicRoadModel } from "./models/classicRoadModels";
import { createVolvoModel } from "./models/heroModels";
import { disposeModel, getModelMaterials, requireJoint } from "./models/geometry";
import * as THREE from "three";

export function Volvo240({
  vehicle,
  state,
  occupied,
  driverColor,
  onClick,
}: {
  vehicle: VehicleActorConfig;
  state: VehicleActorState;
  occupied: boolean;
  driverColor: string;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const model = useMemo(
    () =>
      vehicle.model === "volvo240"
        ? createVolvoModel(vehicle.bodyColor, vehicle.trimColor)
        : createClassicRoadModel(vehicle.model, vehicle.bodyColor, vehicle.trimColor),
    [vehicle.model, vehicle.bodyColor, vehicle.trimColor],
  );
  useEffect(() => () => disposeModel(model), [model]);
  const shellRef = { current: requireJoint(model, "shell") };
  const wheelSteerRefs = {
    current: [0, 1, 2, 3].map((index) => requireJoint(model, `wheelSteer_${index}`)),
  };
  const wheelSpinRefs = {
    current: [0, 1, 2, 3].map((index) => requireJoint(model, `wheelSpin_${index}`)),
  };
  const dustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const dustMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const lights = useMemo(() => getModelMaterials(model), [model]);
  const frontLightMaterialRefs = {
    current: lights.filter((material) => material.name === "headlight"),
  };
  const rearLightMaterialRefs = {
    current: lights.filter((material) => material.name === "rearLight"),
  };
  const reverseLightMaterialRefs = {
    current: lights.filter((material) => material.name === "reverseLight"),
  };

  useFrame((_, delta) => {
    if (rootRef.current) {
      rootRef.current.position.set(state.position.x, state.position.y + 0.08, state.position.z);
      rootRef.current.rotation.set(
        state.terrainPitch ?? 0,
        state.rotationY,
        state.terrainRoll ?? 0,
        "YXZ",
      );
    }

    if (shellRef.current) {
      shellRef.current.position.y = THREE.MathUtils.lerp(
        shellRef.current.position.y,
        Math.min(0.07, Math.abs(state.speed) * 0.006) + state.handbrakeAmount * 0.025,
        Math.min(1, delta * 8),
      );
      shellRef.current.rotation.z = THREE.MathUtils.lerp(
        shellRef.current.rotation.z,
        state.bodyRoll,
        Math.min(1, delta * 8),
      );
      shellRef.current.rotation.x = THREE.MathUtils.lerp(
        shellRef.current.rotation.x,
        -Math.min(0.06, Math.abs(state.speed) * 0.0035) + state.handbrakeAmount * 0.02,
        Math.min(1, delta * 6),
      );
    }

    wheelSteerRefs.current.forEach((wheelRef, index) => {
      if (wheelRef) {
        wheelRef.rotation.y = index < 2 ? state.steerAngle : 0;
      }
    });

    wheelSpinRefs.current.forEach((wheelRef) => {
      if (wheelRef) {
        wheelRef.rotation.x = state.wheelSpin;
      }
    });

    const dustStrength = Math.min(1, state.driftAmount * 1.18 + state.handbrakeAmount * 0.5);
    dustRefs.current.forEach((dustRef, index) => {
      const material = dustMaterialRefs.current[index];
      if (!dustRef || !material) {
        return;
      }

      dustRef.visible = dustStrength > 0.06;
      dustRef.position.set((index - 1) * 0.88, 0.14 + index * 0.03, -2.05 - index * 0.32);
      dustRef.scale.setScalar(0.48 + dustStrength * 1.18 + index * 0.14);
      material.opacity = dustStrength * (0.2 - index * 0.035);
    });

    const frontLightIntensity = occupied ? 0.34 + Math.min(0.24, Math.abs(state.speed) * 0.04) : 0;
    frontLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = frontLightIntensity;
      }
    });

    const rearLightIntensity = (occupied ? 0.2 : 0) + state.brakeLightAmount * 1.08;
    rearLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = rearLightIntensity;
      }
    });

    reverseLightMaterialRefs.current.forEach((material) => {
      if (material) {
        material.emissiveIntensity = state.reverseLightAmount * 0.9;
      }
    });
  });

  return (
    <group ref={rootRef} onClick={onClick}>
      {[-0.9, 0, 0.9].map((offset, index) => (
        <mesh
          key={`dust-${offset}`}
          ref={(value) => {
            dustRefs.current[index] = value;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
        >
          <circleGeometry args={[0.7, 16]} />
          <meshStandardMaterial
            ref={(value) => {
              dustMaterialRefs.current[index] = value;
            }}
            color="#d9ccb0"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
      <primitive object={model} dispose={null} />
      {occupied
        ? createPortal(
            <group position={vehicle.model === "scania-v8" ? [0, 1.6, 1] : [0, 1.05, 0.18]}>
              <mesh castShadow>
                <capsuleGeometry args={[0.16, 0.34, 4, 10]} />
                <meshStandardMaterial color={driverColor} />
              </mesh>
              <mesh position={[0, 0.42, 0]} castShadow>
                <sphereGeometry args={[0.16, 16, 12]} />
                <meshStandardMaterial color="#f7cfb4" />
              </mesh>
            </group>,
            shellRef.current,
          )
        : null}
    </group>
  );
}
