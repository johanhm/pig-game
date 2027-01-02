import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import type { AirplaneFlight } from "../../../domain/airplane/flight";
import type { AirplaneParking } from "../../../domain/model";

/** Original toy bush plane with a high wing, tail, wheels and propeller. */
export function AirplaneActor({
  parking,
  flight,
  onInteract,
}: {
  parking: AirplaneParking;
  flight?: AirplaneFlight;
  onInteract: () => void;
}) {
  const propeller = useRef<Group>(null);
  useFrame((_, dt) => {
    if (propeller.current && flight)
      propeller.current.rotation.z += dt * (10 + Math.abs(flight.speed) * 2);
  });
  const p = flight?.position ?? parking.position;
  return (
    <group
      name="grasshopper-airplane"
      position={[p.x, p.y, p.z]}
      rotation={[0, flight?.yaw ?? parking.yaw, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onInteract();
      }}
    >
      <group rotation={[-(flight?.pitch ?? 0), 0, flight?.bank ?? 0]}>
        <mesh position={[0, 0.88, 0]} scale={[0.69, 0.67, 1.52]} castShadow>
          <sphereGeometry args={[1, 18, 12]} />
          <meshStandardMaterial color="#da8b37" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.21, 0.17]} scale={[0.59, 0.48, 0.8]} castShadow>
          <sphereGeometry args={[1, 14, 9]} />
          <meshStandardMaterial color="#8fd1df" roughness={0.26} metalness={0.13} />
        </mesh>
        <mesh position={[0, 1.55, 0.18]} castShadow>
          <boxGeometry args={[4.5, 0.15, 0.86]} />
          <meshStandardMaterial color="#f6e5bb" />
        </mesh>
        {[-1, 1].map((side) => (
          <group key={side}>
            <mesh position={[side * 1.78, 1.55, 0.18]} castShadow>
              <boxGeometry args={[0.68, 0.16, 0.9]} />
              <meshStandardMaterial color="#456f82" />
            </mesh>
            <mesh position={[side * 0.65, 0.37, 0.45]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.29, 0.29, 0.2, 12]} />
              <meshStandardMaterial color="#293236" />
            </mesh>
            <mesh position={[side * 0.43, 0.48, 0.45]} rotation={[0, 0, -side * 0.3]} castShadow>
              <boxGeometry args={[0.09, 0.55, 0.09]} />
              <meshStandardMaterial color="#c3b9a2" />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 1.02, -1.23]} castShadow>
          <boxGeometry args={[1.65, 0.11, 0.45]} />
          <meshStandardMaterial color="#f6e5bb" />
        </mesh>
        <mesh position={[0, 1.34, -1.25]} castShadow>
          <boxGeometry args={[0.13, 0.7, 0.42]} />
          <meshStandardMaterial color="#456f82" />
        </mesh>
        <mesh position={[0, 0.32, -1.25]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.19, 0.19, 0.16, 10]} />
          <meshStandardMaterial color="#293236" />
        </mesh>
        <group ref={propeller} position={[0, 0.87, 1.48]}>
          <mesh>
            <boxGeometry args={[0.14, 1.31, 0.07]} />
            <meshStandardMaterial color="#5b493c" />
          </mesh>
          <mesh>
            <boxGeometry args={[1.31, 0.14, 0.07]} />
            <meshStandardMaterial color="#5b493c" />
          </mesh>
          <mesh>
            <sphereGeometry args={[0.17, 10, 8]} />
            <meshStandardMaterial color="#f1d290" />
          </mesh>
        </group>
      </group>
    </group>
  );
}
export function GrassAirstrip({ strip }: { strip: AirplaneParking }) {
  const { position: p, yaw } = strip;
  return (
    <group name="grass-airstrip" position={[p.x, p.y + 0.025, p.z]} rotation={[0, yaw, 0]}>
      {[-2.65, 2.65].map((x) => (
        <mesh key={x} position={[x, 0, 2.5]} receiveShadow>
          <boxGeometry args={[0.12, 0.025, 8]} />
          <meshStandardMaterial color="#e7ddaa" />
        </mesh>
      ))}
      {[0, 2, 4, 6].map((z) => (
        <mesh key={z} position={[0, 0, z]} receiveShadow>
          <boxGeometry args={[0.17, 0.025, 0.75]} />
          <meshStandardMaterial color="#e7ddaa" />
        </mesh>
      ))}
    </group>
  );
}
