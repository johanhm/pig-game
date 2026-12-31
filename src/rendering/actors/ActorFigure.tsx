import { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

export function ActorFigure({
  primaryColor,
  secondaryColor,
  isWalking,
  avatarStyle,
  jumpAmountRef,
  hairStyle = "default",
  eyeStyle = "default",
  foreheadStar = false,
  scale = 1,
  pose = "default",
}: {
  primaryColor: string;
  secondaryColor: string;
  isWalking: boolean;
  avatarStyle: "human" | "hen" | "unicorn" | "trex";
  jumpAmountRef?: { current: number };
  hairStyle?: "default" | "sweptLong" | "hamnaLong";
  eyeStyle?: "default" | "rainbow";
  foreheadStar?: boolean;
  scale?: number;
  pose?: "default" | "hug";
}) {
  const groupRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftLegRef = useRef<THREE.Group>(null);
  const rightLegRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const jawRef = useRef<THREE.Group>(null);
  const hasSweptHair = hairStyle === "sweptLong";
  const hasHamnaHair = hairStyle === "hamnaLong";
  const isHugPose = pose === "hug";
  const isHen = avatarStyle === "hen";
  const isUnicorn = avatarStyle === "unicorn";
  const isTrex = avatarStyle === "trex";

  useFrame(({ clock }) => {
    if (!groupRef.current) {
      return;
    }

    const t = clock.getElapsedTime();
    const walkSwing = isWalking ? Math.sin(t * 8.4) : Math.sin(t * 2.2) * 0.12;
    const jumpAmount = jumpAmountRef?.current ?? 0;
    const jumpPose = Math.min(1, jumpAmount / 0.86);
    const cuddleBounce = isHugPose ? Math.sin(t * 6.2) * 0.03 : 0;
    groupRef.current.position.y = isWalking
      ? Math.abs(Math.sin(t * 8.4)) * 0.07
      : Math.sin(t * 2.2) * 0.02 + cuddleBounce;
    groupRef.current.rotation.y = isWalking ? Math.sin(t * 6) * 0.04 : isHugPose ? 0.03 : 0;
    groupRef.current.rotation.x = isHen ? -jumpPose * 0.08 : 0;
    groupRef.current.rotation.z = isHen
      ? Math.sin(t * (jumpPose > 0 ? 16 : 3.4)) * 0.05 * jumpPose
      : 0;

    if (isUnicorn) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 : Math.sin(t * 2.8) * 0.04 + jumpPose * 0.08;
        headRef.current.rotation.z = isWalking
          ? Math.sin(t * 4.4) * 0.05
          : Math.sin(t * 2.2) * 0.03;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose ? -0.18 : walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose ? -0.14 : -walkSwing * 0.34 - jumpPose * 0.54;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.16 : -walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.12 : walkSwing * 0.3 + jumpPose * 0.48;
      }

      if (tailRef.current) {
        tailRef.current.rotation.x = -0.38 + Math.sin(t * 3.6) * 0.07;
        tailRef.current.rotation.y = Math.sin(t * 2.8) * 0.08;
      }

      return;
    }

    if (isTrex) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.16 : Math.sin(t * 3.1) * 0.05 + jumpPose * 0.06;
        headRef.current.rotation.z = isWalking
          ? Math.sin(t * 4.8) * 0.03
          : Math.sin(t * 2.1) * 0.02;
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose
          ? -0.56
          : 0.42 + walkSwing * 0.18 - jumpPose * 0.18;
        leftArmRef.current.rotation.z = isHugPose ? 0.32 : 0.12;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose
          ? -0.56
          : 0.42 - walkSwing * 0.18 - jumpPose * 0.18;
        rightArmRef.current.rotation.z = isHugPose ? -0.32 : -0.12;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose ? 0.08 : -walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose ? 0.08 : walkSwing * 0.34 + jumpPose * 0.54;
      }

      if (tailRef.current) {
        tailRef.current.rotation.y = -0.16 + Math.sin(t * 3.5) * 0.12;
        tailRef.current.rotation.z = Math.sin(t * 2.7) * 0.06;
      }

      if (jawRef.current) {
        jawRef.current.rotation.x = isHugPose ? 0.12 : 0.05 + Math.max(0, Math.sin(t * 2.6)) * 0.08;
      }

      return;
    }

    if (!isHen) {
      if (headRef.current) {
        headRef.current.rotation.x = isHugPose ? 0.18 + Math.sin(t * 5.6) * 0.03 : jumpPose * 0.12;
        headRef.current.rotation.z = isHugPose
          ? -0.12 + Math.sin(t * 5.2) * 0.02
          : -0.04 + (isWalking ? Math.sin(t * 4.6) * 0.03 : Math.sin(t * 2.4) * 0.04);
      }

      if (leftArmRef.current) {
        leftArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4) * 0.06
          : walkSwing * 0.42 - jumpPose * 1.05;
        leftArmRef.current.rotation.y = isHugPose ? -0.18 : 0;
        leftArmRef.current.rotation.z = isHugPose ? 0.96 : 0;
      }

      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = isHugPose
          ? -0.28 + Math.sin(t * 6.4 + 0.45) * 0.06
          : -walkSwing * 0.42 - jumpPose * 1.05;
        rightArmRef.current.rotation.y = isHugPose ? 0.18 : 0;
        rightArmRef.current.rotation.z = isHugPose ? -0.96 : 0;
      }

      if (leftLegRef.current) {
        leftLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2) * 0.02
          : -walkSwing * 0.3 + jumpPose * 0.64;
      }

      if (rightLegRef.current) {
        rightLegRef.current.rotation.x = isHugPose
          ? 0.08 + Math.sin(t * 6.2 + 0.35) * 0.02
          : walkSwing * 0.3 + jumpPose * 0.64;
      }
    }
  });

  if (isHen) {
    return (
      <group ref={groupRef} scale={scale}>
        <mesh position={[0, 1, 0]} scale={[1, 0.92, 1.08]} castShadow>
          <sphereGeometry args={[0.55, 20, 20]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0.45, 1.25, 0.1]} scale={[1.04, 0.94, 0.92]} castShadow>
          <sphereGeometry args={[0.3, 18, 18]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0.06, 1.02, 0.36]} rotation={[0, 0, -0.4]} castShadow>
          <sphereGeometry args={[0.22, 14, 14]} />
          <meshStandardMaterial color="#f2e4cf" />
        </mesh>
        <mesh position={[0.06, 1.02, -0.36]} rotation={[0, 0, 0.4]} castShadow>
          <sphereGeometry args={[0.22, 14, 14]} />
          <meshStandardMaterial color="#f2e4cf" />
        </mesh>
        <mesh position={[0.78, 1.2, 0.1]} rotation={[0, 0, -0.4]} castShadow>
          <coneGeometry args={[0.16, 0.38, 4]} />
          <meshStandardMaterial color="#e39b3f" />
        </mesh>
        <mesh position={[0.59, 1.33, 0.13]} castShadow>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshStandardMaterial color="#241d16" />
        </mesh>
        <mesh position={[0.59, 1.33, -0.03]} castShadow>
          <sphereGeometry args={[0.05, 12, 12]} />
          <meshStandardMaterial color="#241d16" />
        </mesh>
        <mesh position={[0.56, 1.14, 0.06]} scale={[1, 1.24, 0.74]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#cf544b" />
        </mesh>
        <mesh position={[-0.42, 1.18, -0.08]} rotation={[0.1, 0, 0.7]} castShadow>
          <coneGeometry args={[0.14, 0.42, 4]} />
          <meshStandardMaterial color="#cf544b" />
        </mesh>
        <mesh position={[-0.56, 1.18, 0.18]} rotation={[0, 0, 0.9]} castShadow>
          <coneGeometry args={[0.13, 0.34, 4]} />
          <meshStandardMaterial color="#fff5e6" />
        </mesh>
        <mesh position={[-0.54, 1.1, -0.18]} rotation={[0, 0, 0.85]} castShadow>
          <coneGeometry args={[0.12, 0.3, 4]} />
          <meshStandardMaterial color="#fff5e6" />
        </mesh>
        <mesh position={[0.2, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.5, 8]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[-0.1, 0.25, 0]} castShadow>
          <cylinderGeometry args={[0.05, 0.05, 0.5, 8]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
      </group>
    );
  }

  if (isUnicorn) {
    return (
      <group ref={groupRef} scale={scale}>
        <group ref={tailRef} position={[0, 1.26, -0.82]}>
          <mesh rotation={[-0.38, 0, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.48, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
        </group>
        <mesh position={[0, 1.16, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <capsuleGeometry args={[0.31, 0.78, 6, 12]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[0, 1.2, 0.04]} castShadow>
          <capsuleGeometry args={[0.2, 0.5, 6, 12]} />
          <meshStandardMaterial color="#fef4ff" />
        </mesh>
        <group ref={leftArmRef} position={[-0.24, 0.72, 0.34]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.24, 0.72, 0.34]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={leftLegRef} position={[-0.24, 0.72, -0.32]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.24, 0.72, -0.32]}>
          <mesh position={[0, 0.26, 0]} castShadow>
            <capsuleGeometry args={[0.07, 0.46, 4, 8]} />
            <meshStandardMaterial color="#8a6a55" />
          </mesh>
          <mesh position={[0, -0.08, 0.06]} castShadow>
            <boxGeometry args={[0.16, 0.1, 0.24]} />
            <meshStandardMaterial color="#735648" />
          </mesh>
        </group>
        <group ref={headRef} position={[0, 1.72, 0.62]}>
          <mesh castShadow>
            <capsuleGeometry args={[0.22, 0.34, 6, 12]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <mesh position={[0, -0.18, -0.36]} rotation={[0.68, 0, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.48, 4, 8]} />
            <meshStandardMaterial color="#fef4ff" />
          </mesh>
          <mesh position={[0, 0.2, -0.12]} rotation={[0.28, 0, 0]} castShadow>
            <capsuleGeometry args={[0.06, 0.46, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[0, 0.48, 0.02]} rotation={[0.2, 0, 0]} castShadow>
            <coneGeometry args={[0.08, 0.42, 6]} />
            <meshStandardMaterial
              color={secondaryColor}
              emissive={secondaryColor}
              emissiveIntensity={0.22}
            />
          </mesh>
          <mesh position={[-0.16, 0.1, 0.04]} rotation={[0, 0, -0.36]} castShadow>
            <capsuleGeometry args={[0.06, 0.18, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[0.16, 0.1, 0.04]} rotation={[0, 0, 0.36]} castShadow>
            <capsuleGeometry args={[0.06, 0.18, 4, 8]} />
            <meshStandardMaterial color="#ff83b7" />
          </mesh>
          <mesh position={[-0.09, 0.05, 0.2]} castShadow>
            <sphereGeometry args={[0.034, 10, 10]} />
            <meshStandardMaterial color="#23303b" />
          </mesh>
          <mesh position={[0.09, 0.05, 0.2]} castShadow>
            <sphereGeometry args={[0.034, 10, 10]} />
            <meshStandardMaterial color="#23303b" />
          </mesh>
        </group>
      </group>
    );
  }

  if (isTrex) {
    return (
      <group ref={groupRef} scale={scale}>
        <group ref={tailRef} position={[0, 1.36, -0.78]}>
          <mesh rotation={[0.08, 0, Math.PI / 2]} castShadow>
            <capsuleGeometry args={[0.12, 0.78, 6, 10]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
        </group>
        <group position={[0, 0.12, 0]}>
          <group ref={leftLegRef} position={[-0.18, 0.5, 0.04]}>
            <mesh position={[0, 0.42, 0]} castShadow>
              <capsuleGeometry args={[0.12, 0.54, 4, 8]} />
              <meshStandardMaterial color="#5d4332" />
            </mesh>
            <mesh position={[0.02, 0.02, 0.16]} castShadow>
              <boxGeometry args={[0.22, 0.12, 0.36]} />
              <meshStandardMaterial color="#463328" />
            </mesh>
          </group>
          <group ref={rightLegRef} position={[0.18, 0.5, -0.04]}>
            <mesh position={[0, 0.42, 0]} castShadow>
              <capsuleGeometry args={[0.12, 0.54, 4, 8]} />
              <meshStandardMaterial color="#5d4332" />
            </mesh>
            <mesh position={[0.02, 0.02, 0.16]} castShadow>
              <boxGeometry args={[0.22, 0.12, 0.36]} />
              <meshStandardMaterial color="#463328" />
            </mesh>
          </group>
        </group>
        <mesh position={[0, 1.54, -0.04]} rotation={[0.18, 0, 0]} castShadow>
          <capsuleGeometry args={[0.36, 0.94, 6, 12]} />
          <meshStandardMaterial color={primaryColor} />
        </mesh>
        <mesh position={[0, 1.5, 0.2]} castShadow>
          <capsuleGeometry args={[0.2, 0.48, 6, 10]} />
          <meshStandardMaterial color="#a7c96f" />
        </mesh>
        <group ref={leftArmRef} position={[-0.3, 1.54, 0.3]}>
          <mesh position={[0, -0.1, 0.02]} rotation={[0, 0, 0.18]} castShadow>
            <capsuleGeometry args={[0.05, 0.18, 4, 8]} />
            <meshStandardMaterial color="#93b861" />
          </mesh>
        </group>
        <group ref={rightArmRef} position={[0.3, 1.54, 0.3]}>
          <mesh position={[0, -0.1, 0.02]} rotation={[0, 0, -0.18]} castShadow>
            <capsuleGeometry args={[0.05, 0.18, 4, 8]} />
            <meshStandardMaterial color="#93b861" />
          </mesh>
        </group>
        <group ref={headRef} position={[0, 2.14, 0.46]}>
          <mesh position={[0, 0.06, 0.08]} rotation={[0.08, 0, 0]} castShadow>
            <capsuleGeometry args={[0.28, 0.62, 6, 12]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <mesh position={[0, -0.08, 0.42]} castShadow>
            <boxGeometry args={[0.48, 0.22, 0.44]} />
            <meshStandardMaterial color={primaryColor} />
          </mesh>
          <group ref={jawRef} position={[0, -0.14, 0.4]}>
            <mesh position={[0, -0.03, 0.03]} castShadow>
              <boxGeometry args={[0.44, 0.12, 0.38]} />
              <meshStandardMaterial color="#d6e6af" />
            </mesh>
          </group>
          <mesh position={[-0.12, 0.12, 0.28]} castShadow>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#1e2517" />
          </mesh>
          <mesh position={[0.12, 0.12, 0.28]} castShadow>
            <sphereGeometry args={[0.04, 10, 10]} />
            <meshStandardMaterial color="#1e2517" />
          </mesh>
          <mesh position={[-0.12, 0.12, 0.31]} castShadow>
            <sphereGeometry args={[0.01, 8, 8]} />
            <meshStandardMaterial color="#fffce9" />
          </mesh>
          <mesh position={[0.12, 0.12, 0.31]} castShadow>
            <sphereGeometry args={[0.01, 8, 8]} />
            <meshStandardMaterial color="#fffce9" />
          </mesh>
        </group>
      </group>
    );
  }

  return (
    <group ref={groupRef} scale={scale}>
      <group position={[0, 0.22, 0]}>
        <group ref={leftLegRef} position={[-0.18, 0.46, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.44, 4, 8]} />
            <meshStandardMaterial color="#3f342c" />
          </mesh>
          <mesh position={[0, -0.02, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.12, 0.34]} />
            <meshStandardMaterial color="#2d251f" />
          </mesh>
        </group>
        <group ref={rightLegRef} position={[0.18, 0.46, 0]}>
          <mesh position={[0, 0.38, 0]} castShadow>
            <capsuleGeometry args={[0.11, 0.44, 4, 8]} />
            <meshStandardMaterial color="#3f342c" />
          </mesh>
          <mesh position={[0, -0.02, 0.08]} castShadow receiveShadow>
            <boxGeometry args={[0.22, 0.12, 0.34]} />
            <meshStandardMaterial color="#2d251f" />
          </mesh>
        </group>
      </group>
      <mesh position={[0, 1.02, 0]} castShadow>
        <boxGeometry args={[0.64, 0.32, 0.42]} />
        <meshStandardMaterial color="#47372c" />
      </mesh>
      <mesh position={[0, 1.56, 0]} castShadow>
        <capsuleGeometry args={[0.34, 0.74, 6, 12]} />
        <meshStandardMaterial color={primaryColor} />
      </mesh>
      <mesh position={[0, 1.46, 0.08]} castShadow>
        <boxGeometry args={[0.56, 0.42, 0.18]} />
        <meshStandardMaterial color="#f0e4d0" />
      </mesh>
      <mesh position={[0, 1.94, 0]} castShadow>
        <boxGeometry args={[0.88, 0.16, 0.36]} />
        <meshStandardMaterial color={secondaryColor} />
      </mesh>
      <group ref={leftArmRef} position={[-0.46, 1.76, 0]}>
        <mesh position={[0, -0.26, 0]} castShadow rotation={[0, 0, 0.12]}>
          <capsuleGeometry args={[0.08, 0.54, 4, 8]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0, -0.62, 0.02]} castShadow rotation={[0, 0, 0.1]}>
          <capsuleGeometry args={[0.07, 0.44, 4, 8]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
      </group>
      <group ref={rightArmRef} position={[0.46, 1.76, 0]}>
        <mesh position={[0, -0.26, 0]} castShadow rotation={[0, 0, -0.12]}>
          <capsuleGeometry args={[0.08, 0.54, 4, 8]} />
          <meshStandardMaterial color={secondaryColor} />
        </mesh>
        <mesh position={[0, -0.62, 0.02]} castShadow rotation={[0, 0, -0.1]}>
          <capsuleGeometry args={[0.07, 0.44, 4, 8]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
      </group>
      <mesh position={[0, 2.22, 0]} castShadow>
        <cylinderGeometry args={[0.12, 0.12, 0.12, 10]} />
        <meshStandardMaterial color="#efcfb5" />
      </mesh>
      <group ref={headRef} position={[0, 2.54, 0.02]}>
        <mesh castShadow>
          <sphereGeometry args={[0.34, 18, 18]} />
          <meshStandardMaterial color="#efcfb5" />
        </mesh>
        {hasHamnaHair ? (
          <>
            <mesh position={[0.01, 0.16, -0.04]} scale={[1.08, 1.26, 1.04]} castShadow>
              <sphereGeometry args={[0.37, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.01, 0.36, 0.08]} rotation={[0, 0, -0.03]} castShadow>
              <boxGeometry args={[0.74, 0.13, 0.64]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[-0.26, -0.08, -0.03]} rotation={[0, 0, 0.14]} castShadow>
              <capsuleGeometry args={[0.09, 0.62, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.26, -0.08, -0.03]} rotation={[0, 0, -0.14]} castShadow>
              <capsuleGeometry args={[0.09, 0.62, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0, -0.18, -0.09]} castShadow>
              <capsuleGeometry args={[0.12, 0.9, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        ) : hasSweptHair ? (
          <>
            <mesh position={[0.02, 0.16, -0.04]} scale={[1.06, 1.2, 1.02]} castShadow>
              <sphereGeometry args={[0.36, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.02, 0.33, 0.08]} rotation={[0, 0, -0.08]} castShadow>
              <boxGeometry args={[0.7, 0.12, 0.6]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[-0.23, -0.02, -0.02]} rotation={[0, 0, 0.24]} castShadow>
              <capsuleGeometry args={[0.08, 0.38, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0.22, -0.03, -0.02]} rotation={[0, 0, -0.34]} castShadow>
              <capsuleGeometry args={[0.08, 0.46, 4, 8]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        ) : (
          <>
            <mesh position={[0, 0.2, 0.02]} castShadow>
              <sphereGeometry args={[0.35, 18, 18]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
            <mesh position={[0, 0.36, 0.04]} castShadow>
              <boxGeometry args={[0.76, 0.12, 0.62]} />
              <meshStandardMaterial color={secondaryColor} />
            </mesh>
          </>
        )}
        <mesh position={[0.12, -0.02, 0.3]} castShadow>
          <boxGeometry args={[0.08, 0.12, 0.08]} />
          <meshStandardMaterial color="#ddb89d" />
        </mesh>
        {eyeStyle === "rainbow" ? (
          <>
            <mesh position={[-0.1, 0.04, 0.282]} castShadow>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#fffaf2" />
            </mesh>
            <mesh position={[0.1, 0.04, 0.282]} castShadow>
              <sphereGeometry args={[0.048, 10, 10]} />
              <meshStandardMaterial color="#fffaf2" />
            </mesh>
            <mesh position={[-0.1, 0.04, 0.314]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#67a8ff" emissive="#67a8ff" emissiveIntensity={0.22} />
            </mesh>
            <mesh position={[0.1, 0.04, 0.314]} castShadow>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshStandardMaterial color="#67a8ff" emissive="#67a8ff" emissiveIntensity={0.22} />
            </mesh>
            <mesh position={[-0.118, 0.056, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ff6487" />
            </mesh>
            <mesh position={[-0.085, 0.03, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ffd45d" />
            </mesh>
            <mesh position={[-0.1, 0.066, 0.324]} castShadow>
              <sphereGeometry args={[0.01, 8, 8]} />
              <meshStandardMaterial color="#72da8b" />
            </mesh>
            <mesh position={[0.082, 0.056, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ff6487" />
            </mesh>
            <mesh position={[0.115, 0.03, 0.324]} castShadow>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#ffd45d" />
            </mesh>
            <mesh position={[0.1, 0.066, 0.324]} castShadow>
              <sphereGeometry args={[0.01, 8, 8]} />
              <meshStandardMaterial color="#72da8b" />
            </mesh>
          </>
        ) : (
          <>
            <mesh position={[-0.1, 0.04, 0.28]} castShadow>
              <sphereGeometry args={[0.04, 10, 10]} />
              <meshStandardMaterial color="#231d18" />
            </mesh>
            <mesh position={[0.1, 0.04, 0.28]} castShadow>
              <sphereGeometry args={[0.04, 10, 10]} />
              <meshStandardMaterial color="#231d18" />
            </mesh>
          </>
        )}
        {foreheadStar ? (
          <mesh position={[0, 0.16, 0.314]} rotation={[Math.PI / 4, 0, 0]} castShadow>
            <octahedronGeometry args={[0.075, 0]} />
            <meshStandardMaterial color="#ffd54f" emissive="#ffd54f" emissiveIntensity={0.24} />
          </mesh>
        ) : null}
        <mesh position={[0, -0.12, 0.28]} castShadow>
          <boxGeometry args={[0.16, 0.04, 0.04]} />
          <meshStandardMaterial color="#9a6150" />
        </mesh>
      </group>
      <mesh position={[0, 2.86, -0.04]} castShadow>
        <boxGeometry args={[0.82, 0.08, 0.22]} />
        <meshStandardMaterial color="#d7c7ad" />
      </mesh>
    </group>
  );
}
