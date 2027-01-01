import { type ThreeEvent, useFrame } from "@react-three/fiber";
import type { PlayerAvatarConfig, PlayerCharacter } from "../../domain/model";
import { useRef } from "react";
import * as THREE from "three";
import { ActorFigure } from "../actors/ActorFigure";
import { Html } from "@react-three/drei";

export function Sommarskuggan({
  position,
  rotationY = 0,
  scale = 1,
  onClick,
  pose = "default",
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
  pose?: "default" | "hug";
}) {
  const isHugPose = pose === "hug";
  const leftArmRotationZ = isHugPose ? 0.22 : 0.62;
  const rightArmRotationZ = isHugPose ? -0.22 : -0.62;
  const leftArmPosition: [number, number, number] = isHugPose
    ? [-0.34, 0.94, 0.36]
    : [-0.42, 0.84, 0.2];
  const rightArmPosition: [number, number, number] = isHugPose
    ? [0.34, 0.94, 0.36]
    : [0.42, 0.84, 0.2];

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale} onClick={onClick}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.92, 24]} />
        <meshStandardMaterial color="#090909" transparent opacity={0.22} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <capsuleGeometry args={[0.48, 0.96, 8, 16]} />
        <meshStandardMaterial color="#050505" roughness={0.96} />
      </mesh>
      <mesh position={[0, 0.3, 0.22]} scale={[0.9, 0.54, 0.72]} castShadow>
        <sphereGeometry args={[0.34, 18, 18]} />
        <meshStandardMaterial color="#080808" roughness={0.94} />
      </mesh>
      <mesh position={[0, 1.56, 0.08]} castShadow>
        <sphereGeometry args={[0.58, 20, 20]} />
        <meshStandardMaterial color="#060606" roughness={0.94} />
      </mesh>
      {[-0.3, 0.3].map((x) => (
        <mesh
          key={`ear-${x}`}
          position={[x, 2.02, -0.02]}
          rotation={[0.1, 0, x < 0 ? -0.2 : 0.2]}
          castShadow
        >
          <coneGeometry args={[0.18, 0.52, 14]} />
          <meshStandardMaterial color="#050505" roughness={0.92} />
        </mesh>
      ))}
      {[-0.28, 0.28].map((x) => (
        <mesh key={`paw-${x}`} position={[x, 0.08, 0.26]} scale={[0.36, 0.2, 0.46]} castShadow>
          <sphereGeometry args={[0.24, 14, 14]} />
          <meshStandardMaterial color="#070707" roughness={0.96} />
        </mesh>
      ))}
      {[leftArmPosition, rightArmPosition].map((armPosition, index) => (
        <mesh
          key={`arm-${index}`}
          position={armPosition}
          rotation={[0.16, 0, index === 0 ? leftArmRotationZ : rightArmRotationZ]}
          castShadow
        >
          <capsuleGeometry args={[0.08, 0.5, 6, 10]} />
          <meshStandardMaterial color="#070707" roughness={0.94} />
        </mesh>
      ))}
      <mesh position={[0.5, 0.92, -0.18]} rotation={[0.58, 0, -0.78]} castShadow>
        <capsuleGeometry args={[0.08, 0.72, 6, 10]} />
        <meshStandardMaterial color="#070707" roughness={0.94} />
      </mesh>
      <mesh position={[0, 1.42, 0.44]} scale={[0.64, 0.4, 0.36]} castShadow>
        <sphereGeometry args={[0.34, 18, 18]} />
        <meshStandardMaterial color="#111111" roughness={0.98} />
      </mesh>
      <mesh position={[0, 1.38, 0.68]} scale={[0.12, 0.08, 0.12]} castShadow>
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshStandardMaterial color="#1d1d1d" roughness={0.86} />
      </mesh>
      {[-0.2, 0.2].map((x) => (
        <mesh key={`eye-${x}`} position={[x, 1.62, 0.48]} scale={[0.16, 0.24, 0.1]} castShadow>
          <sphereGeometry args={[1, 14, 14]} />
          <meshStandardMaterial color="#f7dc45" emissive="#f2c317" emissiveIntensity={0.62} />
        </mesh>
      ))}
      {[-0.2, 0.2].flatMap((x) =>
        [-1, 0, 1].map((offset) => (
          <mesh
            key={`lash-${x}-${offset}`}
            position={[x + offset * 0.045, 1.84, 0.5]}
            rotation={[0.08, 0, (x < 0 ? -1 : 1) * (0.72 - Math.abs(offset) * 0.18)]}
            castShadow
          >
            <capsuleGeometry args={[0.012, 0.14, 4, 8]} />
            <meshStandardMaterial color="#faf9f3" roughness={0.56} />
          </mesh>
        )),
      )}
      {[-1, 0, 1].flatMap((offset) => [
        <mesh
          key={`whisker-left-${offset}`}
          position={[-0.38, 1.44 + offset * 0.08, 0.58]}
          rotation={[0, 0.04, -1.2 + offset * 0.18]}
          castShadow
        >
          <cylinderGeometry args={[0.012, 0.012, 0.72, 8]} />
          <meshStandardMaterial color="#f9f9f4" roughness={0.6} />
        </mesh>,
        <mesh
          key={`whisker-right-${offset}`}
          position={[0.38, 1.44 + offset * 0.08, 0.58]}
          rotation={[0, -0.04, 1.2 - offset * 0.18]}
          castShadow
        >
          <cylinderGeometry args={[0.012, 0.012, 0.72, 8]} />
          <meshStandardMaterial color="#f9f9f4" roughness={0.6} />
        </mesh>,
      ])}
    </group>
  );
}

export function TulipCuddleMoment({
  avatarConfig,
  character,
}: {
  avatarConfig: PlayerAvatarConfig;
  character: PlayerCharacter;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const playerRef = useRef<THREE.Group>(null);
  const shadowRef = useRef<THREE.Group>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const cuddlePulse = (Math.sin(t * 5.4) + 1) / 2;

    if (rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 2.4) * 0.04;
    }

    if (playerRef.current) {
      playerRef.current.position.x = 2.2 + Math.sin(t * 4.4) * 0.03;
      playerRef.current.position.z = 2 + Math.cos(t * 3.9) * 0.03;
      playerRef.current.rotation.y = -0.72 + Math.sin(t * 3.4) * 0.03;
    }

    if (shadowRef.current) {
      shadowRef.current.position.x = Math.sin(t * 1.6) * 0.06;
      shadowRef.current.position.z = Math.cos(t * 1.4) * 0.04;
      shadowRef.current.rotation.y = 0.28 + Math.sin(t * 2.1) * 0.03;
    }

    if (glowRef.current) {
      glowRef.current.scale.setScalar(1 + cuddlePulse * 0.1);
      const material = glowRef.current.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.opacity = 0.14 + cuddlePulse * 0.1;
      }
    }
  });

  return (
    <group ref={rootRef} position={[-4.9, 0, -7.4]} rotation={[0, -0.16, 0]}>
      <mesh position={[0.12, 0.05, 0.18]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[4.9, 40]} />
        <meshStandardMaterial color="#080808" transparent opacity={0.16} />
      </mesh>
      <mesh ref={glowRef} position={[0.18, 0.14, 0.18]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.8, 5.1, 48]} />
        <meshStandardMaterial
          color="#f7dc45"
          transparent
          opacity={0.18}
          emissive="#f7dc45"
          emissiveIntensity={0.18}
        />
      </mesh>
      <group ref={shadowRef}>
        <Sommarskuggan position={[0, 0, 0]} rotationY={0.28} scale={5.2} />
      </group>
      <group ref={playerRef} position={[2.2, 0, 2]} rotation={[0, -0.72, 0]}>
        <ActorFigure
          primaryColor={avatarConfig.primaryColor}
          characterId={character.id}
          secondaryColor={avatarConfig.secondaryColor}
          isWalking={false}
          avatarStyle={character.avatarStyle}
          outfit={avatarConfig.outfit}
          hairStyle={
            character.id === "hamna"
              ? "hamnaLong"
              : character.id === "jennie"
                ? "sweptLong"
                : "default"
          }
          eyeStyle={character.id === "hamna" ? "rainbow" : "default"}
          foreheadStar={character.id === "hamna"}
          scale={avatarConfig.scale}
        />
      </group>
      <Html center position={[0.5, 9.4, 1]}>
        <div className="world-cuddle-callout">shhhhhh</div>
      </Html>
    </group>
  );
}
