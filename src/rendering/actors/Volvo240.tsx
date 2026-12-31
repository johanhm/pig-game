import type { VehicleActorConfig } from "../../domain/model";
import type { VehicleActorState } from "../shared/vehicleState";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useRef } from "react";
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
  const shellRef = useRef<THREE.Group>(null);
  const wheelSteerRefs = useRef<Array<THREE.Group | null>>([]);
  const wheelSpinRefs = useRef<Array<THREE.Group | null>>([]);
  const dustRefs = useRef<Array<THREE.Mesh | null>>([]);
  const dustMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const frontLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const rearLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const reverseLightMaterialRefs = useRef<Array<THREE.MeshStandardMaterial | null>>([]);

  useFrame((_, delta) => {
    if (rootRef.current) {
      rootRef.current.position.set(state.position.x, state.position.y + 0.08, state.position.z);
      rootRef.current.rotation.y = state.rotationY;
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
      <group ref={shellRef}>
        <mesh position={[0, 0.62, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.9, 0.62, 5.2]} />
          <meshStandardMaterial color={vehicle.bodyColor} />
        </mesh>
        <mesh position={[0, 1.18, 0.1]} castShadow receiveShadow>
          <boxGeometry args={[2.55, 0.78, 2.65]} />
          <meshStandardMaterial color={vehicle.bodyColor} />
        </mesh>
        <mesh position={[0, 1.15, -0.12]} castShadow>
          <boxGeometry args={[2.36, 0.6, 2.32]} />
          <meshStandardMaterial color="#8eb0bb" transparent opacity={0.56} />
        </mesh>
        <mesh position={[0, 0.4, 2.58]} castShadow>
          <boxGeometry args={[2.7, 0.34, 0.16]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[0, 0.34, -2.58]} castShadow>
          <boxGeometry args={[2.64, 0.26, 0.16]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[-1.22, 0.5, -0.2]} castShadow>
          <boxGeometry args={[0.08, 0.72, 2.9]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        <mesh position={[1.22, 0.5, -0.2]} castShadow>
          <boxGeometry args={[0.08, 0.72, 2.9]} />
          <meshStandardMaterial color={vehicle.trimColor} />
        </mesh>
        {[
          [-0.78, 0.68, 2.28],
          [0.78, 0.68, 2.28],
        ].map((position, index) => (
          <mesh key={index} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.16, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                frontLightMaterialRefs.current[index] = value;
              }}
              color="#f6edb8"
              emissive="#f7ec8d"
              emissiveIntensity={occupied ? 0.34 : 0}
            />
          </mesh>
        ))}
        {[
          [-0.86, 0.38, -2.28],
          [0.86, 0.38, -2.28],
        ].map((position, index) => (
          <mesh key={index} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.13, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                rearLightMaterialRefs.current[index] = value;
              }}
              color="#b53434"
              emissive="#ff4b3b"
              emissiveIntensity={occupied ? 0.2 : 0}
            />
          </mesh>
        ))}
        {[
          [-0.36, 0.34, -2.36],
          [0.36, 0.34, -2.36],
        ].map((position, index) => (
          <mesh key={`reverse-${index}`} position={position as [number, number, number]} castShadow>
            <sphereGeometry args={[0.09, 12, 12]} />
            <meshStandardMaterial
              ref={(value) => {
                reverseLightMaterialRefs.current[index] = value;
              }}
              color="#f5f1df"
              emissive="#fff6cf"
              emissiveIntensity={0}
            />
          </mesh>
        ))}
        {occupied ? (
          <group position={[0, 1.05, 0.18]}>
            <mesh castShadow>
              <capsuleGeometry args={[0.16, 0.34, 4, 10]} />
              <meshStandardMaterial color={driverColor} />
            </mesh>
            <mesh position={[0, 0.42, 0]} castShadow>
              <sphereGeometry args={[0.16, 12, 12]} />
              <meshStandardMaterial color="#f7cfb4" />
            </mesh>
          </group>
        ) : null}
        {[
          { x: -1.18, z: 1.66, front: true },
          { x: 1.18, z: 1.66, front: true },
          { x: -1.18, z: -1.68, front: false },
          { x: 1.18, z: -1.68, front: false },
        ].map((wheel, index) => (
          <group
            key={index}
            ref={(value) => {
              wheelSteerRefs.current[index] = value;
            }}
            position={[wheel.x, 0.34, wheel.z]}
          >
            <group
              ref={(value) => {
                wheelSpinRefs.current[index] = value;
              }}
            >
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.33, 0.33, 0.34, 18]} />
                <meshStandardMaterial color="#232323" />
              </mesh>
              <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.18, 0.18, 0.35, 10]} />
                <meshStandardMaterial color="#a6a6a6" />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </group>
  );
}
