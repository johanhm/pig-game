import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { RocketFlight } from "../../../domain/rocket/flight";
import { disposeModel, requireJoint } from "../models/geometry";
import { createRocketModel } from "./rocketModel";

const stars = Array.from({ length: 72 }, (_, i) => {
  const phi = i * 2.399963,
    y = 1 - (2 * (i + 0.5)) / 72,
    r = Math.sqrt(1 - y * y);
  return [r * Math.cos(phi) * 55, y * 55, r * Math.sin(phi) * 55] as const;
});
const starPositions = new Float32Array(stars.flat());
const islands = Array.from({ length: 13 }, (_, i) => {
  const angle = i * 2.399963,
    y = 0.85 - (1.7 * (i + 0.5)) / 13,
    r = Math.sqrt(1 - y * y);
  return new T.Vector3(r * Math.cos(angle), y, r * Math.sin(angle));
});

export function RocketFlightScene({ flight }: { flight: RocketFlight }) {
  const model = useMemo(createRocketModel, []);
  const cameraInitialized = useRef(false);
  const rocket = useRef<T.Group>(null),
    planet = useRef<T.Group>(null);
  useEffect(() => () => disposeModel(model), [model]);
  const space = flight.phase === "orbit" || flight.progress > 0.68;
  useFrame(({ camera }, dt) => {
    if (!rocket.current || !planet.current) return;
    if (!cameraInitialized.current) {
      camera.position.set(8, 6, 12);
      cameraInitialized.current = true;
    }
    const lerp = Math.min(1, dt * 6);
    rocket.current.rotation.z = T.MathUtils.lerp(
      rocket.current.rotation.z,
      -flight.bank * 0.45,
      lerp,
    );
    rocket.current.rotation.x = T.MathUtils.lerp(
      rocket.current.rotation.x,
      space ? flight.orbitHeight * 0.19 : 0,
      lerp,
    );
    rocket.current.rotation.y = T.MathUtils.lerp(
      rocket.current.rotation.y,
      flight.turn * 0.8,
      lerp,
    );
    rocket.current.position.y = T.MathUtils.lerp(
      rocket.current.position.y,
      space ? flight.orbitHeight * 0.75 : flight.progress * 1.4,
      lerp,
    );
    rocket.current.position.x = T.MathUtils.lerp(
      rocket.current.position.x,
      flight.turn * 1.3,
      lerp,
    );
    if (space) {
      planet.current.position.x = -6 + Math.sin(flight.orbitAngle) * 2.5;
      planet.current.position.y = -7 - flight.orbitHeight * 1.4;
    }
    planet.current.rotation.y = flight.orbitAngle;
    planet.current.rotation.x = 0.32 + flight.orbitHeight * 0.28;
    const dust = requireJoint(model, "stardust");
    dust.visible =
      flight.phase === "launch" || flight.phase === "orbit" || flight.phase === "return";
    dust.rotation.y += dt * 2;
    dust.scale.setScalar(0.85 + Math.sin(dust.rotation.y * 4) * 0.16);
    camera.position.lerp(new T.Vector3(8, 6, 12), lerp);
    camera.lookAt(0, 2.75, 0);
  });
  return (
    <>
      <color attach="background" args={[space ? "#08152f" : "#91c7e9"]} />
      <ambientLight intensity={2.2} />
      <directionalLight position={[5, 10, 7]} intensity={3} />
      <directionalLight position={[-8, 2, -4]} intensity={1.2} color="#a6badf" />
      {space ? (
        <>
          <points>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[starPositions, 3]} />
            </bufferGeometry>
            <pointsMaterial color="#f6f1dc" size={0.14} sizeAttenuation />
          </points>
          <group ref={planet} position={[-6, -7, -13]}>
            <mesh>
              <sphereGeometry args={[8, 40, 28]} />
              <meshStandardMaterial color="#347cab" roughness={0.95} />
            </mesh>
            {islands.map((v, i) => (
              <mesh
                key={i}
                position={v.clone().multiplyScalar(7.85)}
                quaternion={new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v)}
                scale={[1.6 + (i % 3), 0.25, 1.5 + (i % 4) * 0.3]}
              >
                <sphereGeometry args={[1, 14, 10]} />
                <meshStandardMaterial color={["#72a550", "#99be65", "#568f62"][i % 3]} />
              </mesh>
            ))}
          </group>
          <mesh position={[9, 7, -24]}>
            <sphereGeometry args={[1.6, 20, 16]} />
            <meshStandardMaterial color="#e7cda6" roughness={1} />
          </mesh>
        </>
      ) : (
        <>
          <group ref={planet} visible={false} />
          <mesh position={[0, -0.12 - flight.progress * 5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[14, 48]} />
            <meshStandardMaterial color="#75a65e" />
          </mesh>
          <mesh position={[0, -0.1 - flight.progress * 5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[2.8, 32]} />
            <meshStandardMaterial color="#adbbc0" />
          </mesh>
          {[-9, -5, 6, 10].map((x, i) => (
            <group position={[x, -flight.progress * 5, -7]} key={x}>
              <mesh position={[0, 1, 0]}>
                <cylinderGeometry args={[0.15, 0.22, 2, 8]} />
                <meshStandardMaterial color="#654f36" />
              </mesh>
              <mesh position={[0, 2.4 + i * 0.2, 0]}>
                <coneGeometry args={[1.25, 3, 12]} />
                <meshStandardMaterial color="#39745b" />
              </mesh>
            </group>
          ))}
        </>
      )}
      <group ref={rocket}>
        <primitive object={model} dispose={null} />
      </group>
    </>
  );
}
