import { type ReactNode, useRef } from "react";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import type { SceneId, WorldLevelConfig } from "../../domain/model";
import * as THREE from "three";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";

export function Barn({
  position,
  color,
  roofColor,
  scale = 1,
  children,
  onClick,
}: {
  position: [number, number, number];
  color: string;
  roofColor: string;
  scale?: number;
  children?: ReactNode;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <group position={position} scale={scale} onClick={onClick}>
      <mesh position={[0, 1.1, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 2.2, 2.2]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 2.5, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.2, 1.6, 4]} />
        <meshStandardMaterial color={roofColor} />
      </mesh>
      <mesh position={[0, 0.82, 1.13]} castShadow>
        <boxGeometry args={[0.8, 1.56, 0.08]} />
        <meshStandardMaterial color="#4e3426" />
      </mesh>
      {children}
    </group>
  );
}

export function GardenHouse({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.12, 0]} receiveShadow castShadow>
        <boxGeometry args={[7.6, 0.22, 4.8]} />
        <meshStandardMaterial color="#d7c49b" />
      </mesh>
      <mesh position={[0, 1.72, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.8, 3.2, 3.2]} />
        <meshStandardMaterial color="#f5f0e5" />
      </mesh>
      <mesh position={[-2.15, 1.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 2.3, 2.1]} />
        <meshStandardMaterial color="#efe7d6" />
      </mesh>
      <mesh position={[2.15, 1.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.6, 2.3, 2.1]} />
        <meshStandardMaterial color="#efe7d6" />
      </mesh>
      <mesh position={[0, 3.28, -0.66]} rotation={[0.58, 0, 0]} castShadow>
        <boxGeometry args={[5.3, 0.18, 2.44]} />
        <meshStandardMaterial color="#b94b49" />
      </mesh>
      <mesh position={[0, 3.28, 0.66]} rotation={[-0.58, 0, 0]} castShadow>
        <boxGeometry args={[5.3, 0.18, 2.44]} />
        <meshStandardMaterial color="#b94b49" />
      </mesh>
      <mesh position={[0, 3.84, 0]} castShadow>
        <boxGeometry args={[5.02, 0.16, 0.22]} />
        <meshStandardMaterial color="#8d3437" />
      </mesh>
      <mesh position={[0, 0.98, 1.68]} castShadow>
        <boxGeometry args={[1.06, 1.86, 0.12]} />
        <meshStandardMaterial color="#7d5540" />
      </mesh>
      <mesh position={[0, 0.22, 2.05]} receiveShadow castShadow>
        <boxGeometry args={[2.12, 0.14, 0.74]} />
        <meshStandardMaterial color="#e7dcc3" />
      </mesh>
      {[-1.38, 1.12, 0, 1.38].map((offsetX) => (
        <mesh key={`window-${offsetX}`} position={[offsetX, 1.78, 1.67]} castShadow>
          <boxGeometry args={[0.66, 0.88, 0.12]} />
          <meshStandardMaterial color="#d9eef8" emissive="#9bc3d3" emissiveIntensity={0.1} />
        </mesh>
      ))}
      {[-2.15, 2.08, 2.15].map((offsetX) => (
        <mesh key={`upper-window-${offsetX}`} position={[offsetX, 2.3, 1.66]} castShadow>
          <boxGeometry args={[0.54, 0.62, 0.12]} />
          <meshStandardMaterial color="#d9eef8" emissive="#9bc3d3" emissiveIntensity={0.08} />
        </mesh>
      ))}
      <mesh position={[-2.16, 1.24, 1.12]} castShadow>
        <boxGeometry args={[1.1, 1.42, 0.1]} />
        <meshStandardMaterial color="#d5efd9" emissive="#9ecaa2" emissiveIntensity={0.08} />
      </mesh>
      <mesh position={[2.16, 1.24, 1.12]} castShadow>
        <boxGeometry args={[1.1, 1.42, 0.1]} />
        <meshStandardMaterial color="#d5efd9" emissive="#9ecaa2" emissiveIntensity={0.08} />
      </mesh>
    </group>
  );
}

export function getWelcomeSignLabel(scene: WorldLevelConfig) {
  switch (scene.sceneId) {
    case "solglantan-farm":
      return "Solglantan";
    case "kvallsviken-farm":
      return "Kvallsviken";
    case "granbacka-farm":
      return "Granbacka";
    case "tulpanfarmen-farm":
      return "Tulpanfarmen";
    default:
      return scene.title.replace(" i 3D", "");
  }
}

export function getWelcomeSignPosition(
  scene: WorldLevelConfig,
  gatePosition: [number, number, number],
): [number, number, number] {
  switch (scene.sceneId) {
    case "kvallsviken-farm":
      return [5.4, 0, gatePosition[2] - 0.88];
    case "tulpanfarmen-farm":
      return [-6.1, 0, gatePosition[2] - 1.04];
    case "granbacka-farm":
      return [-5.5, 0, gatePosition[2] - 0.92];
    case "solglantan-farm":
    default:
      return [-5.3, 0, gatePosition[2] - 0.9];
  }
}

export function WelcomeSign({
  position,
  label,
  sceneId,
  hideLabel,
}: {
  position: [number, number, number];
  label: string;
  sceneId: SceneId;
  hideLabel: boolean;
}) {
  const motifRef = useRef<THREE.Group>(null);
  const lanternGlowRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const fishWaveRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();

    if (motifRef.current) {
      if (sceneId === "solglantan-farm") {
        motifRef.current.position.y = 2.94 + Math.sin(time * 2.2) * 0.09;
        motifRef.current.rotation.z = Math.sin(time * 1.7) * 0.12;
      } else if (sceneId === "kvallsviken-farm") {
        motifRef.current.position.y = 2.96 + Math.sin(time * 3.1) * 0.14;
        motifRef.current.rotation.z = Math.sin(time * 2.6) * 0.24;
        motifRef.current.rotation.y = Math.sin(time * 1.5) * 0.38;
      } else if (sceneId === "granbacka-farm") {
        motifRef.current.position.y = 2.92 + Math.sin(time * 1.6) * 0.05;
        motifRef.current.rotation.z = Math.sin(time * 1.35) * 0.22;
      } else {
        motifRef.current.position.y = 2.95 + Math.sin(time * 1.9) * 0.06;
        motifRef.current.rotation.z = Math.sin(time * 1.5) * 0.18;
      }
    }

    if (lanternGlowRef.current) {
      lanternGlowRef.current.emissiveIntensity =
        0.42 + Math.sin(time * 7.4) * 0.08 + Math.sin(time * 3.3) * 0.04;
    }

    if (fishWaveRef.current) {
      fishWaveRef.current.rotation.z = Math.sin(time * 2.3) * 0.08;
      fishWaveRef.current.position.y = -0.16 + Math.sin(time * 3.1) * 0.04;
    }
  });

  const boardColor =
    sceneId === "kvallsviken-farm"
      ? "#d9c9aa"
      : sceneId === "granbacka-farm"
        ? "#cfbe9f"
        : sceneId === "tulpanfarmen-farm"
          ? "#efe0bf"
          : "#e5d1af";
  const postColor =
    sceneId === "granbacka-farm"
      ? "#7a5c3f"
      : sceneId === "kvallsviken-farm"
        ? "#87654b"
        : "#8a6240";
  const trimColor =
    sceneId === "tulpanfarmen-farm"
      ? "#b96a73"
      : sceneId === "kvallsviken-farm"
        ? "#5f7f95"
        : sceneId === "granbacka-farm"
          ? "#6f8f5d"
          : "#ba6b4d";

  return (
    <group position={position}>
      {[-0.84, 0.84].map((x) => (
        <mesh key={`sign-post-${x}`} position={[x, 0.82, -0.02]} castShadow receiveShadow>
          <boxGeometry args={[0.18, 1.64, 0.18]} />
          <meshStandardMaterial color={postColor} />
        </mesh>
      ))}
      <mesh position={[0, 1.62, 0]} castShadow receiveShadow>
        <boxGeometry args={[3.68, 1.54, 0.26]} />
        <meshStandardMaterial color={boardColor} />
      </mesh>
      <mesh position={[0, 1.62, 0.12]} castShadow receiveShadow>
        <boxGeometry args={[3.28, 1.14, 0.08]} />
        <meshStandardMaterial color="#f7edd7" />
      </mesh>
      <mesh position={[0, 2.42, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[3.84, 0.16, 0.22]} />
        <meshStandardMaterial color={postColor} />
      </mesh>
      <mesh position={[0, 0.18, -0.02]} receiveShadow castShadow>
        <boxGeometry args={[2.44, 0.14, 0.94]} />
        <meshStandardMaterial color="#cbb18a" />
      </mesh>
      <mesh position={[0, 0.22, 0.42]} receiveShadow castShadow>
        <boxGeometry args={[2.82, 0.08, 0.22]} />
        <meshStandardMaterial color={trimColor} />
      </mesh>

      <group ref={motifRef} position={[0, 2.94, 0.04]}>
        {sceneId === "solglantan-farm" ? (
          <>
            <mesh position={[0, 0, 0]} castShadow>
              <sphereGeometry args={[0.3, 18, 18]} />
              <meshStandardMaterial color="#cf5f43" />
            </mesh>
            <mesh position={[0.11, 0.34, 0]} rotation={[0, 0, 0.58]} castShadow>
              <boxGeometry args={[0.05, 0.16, 0.05]} />
              <meshStandardMaterial color="#714a35" />
            </mesh>
            <mesh position={[0.22, 0.38, 0]} rotation={[0.18, 0.2, -0.42]} castShadow>
              <sphereGeometry args={[0.11, 10, 10]} />
              <meshStandardMaterial color="#7eab58" />
            </mesh>
          </>
        ) : null}

        {sceneId === "kvallsviken-farm" ? (
          <>
            <group ref={fishWaveRef} position={[0, -0.16, 0.02]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                <torusGeometry args={[0.28, 0.03, 8, 28, Math.PI]} />
                <meshStandardMaterial color="#76a9c7" transparent opacity={0.75} />
              </mesh>
            </group>
            <mesh position={[0, 0.08, 0]} rotation={[0.1, 0, Math.PI / 2]} castShadow>
              <capsuleGeometry args={[0.15, 0.5, 6, 12]} />
              <meshStandardMaterial color="#8aa4b9" />
            </mesh>
            <mesh position={[0.38, 0.08, 0]} rotation={[0, 0, -0.28]} castShadow>
              <coneGeometry args={[0.18, 0.26, 3]} />
              <meshStandardMaterial color="#70889e" />
            </mesh>
            <mesh position={[-0.16, 0.11, 0.14]} castShadow>
              <sphereGeometry args={[0.03, 8, 8]} />
              <meshStandardMaterial color="#24313c" />
            </mesh>
          </>
        ) : null}

        {sceneId === "granbacka-farm" ? (
          <>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.4, 0.52, 0.4]} />
              <meshStandardMaterial color="#524338" />
            </mesh>
            <mesh position={[0, 0.44, 0]} castShadow>
              <boxGeometry args={[0.22, 0.3, 0.22]} />
              <meshStandardMaterial
                ref={lanternGlowRef}
                color="#f0cc77"
                emissive="#cc8f2d"
                emissiveIntensity={0.48}
              />
            </mesh>
            <mesh position={[0, 0.78, 0]} castShadow>
              <torusGeometry args={[0.12, 0.025, 10, 18]} />
              <meshStandardMaterial color="#524338" />
            </mesh>
            <mesh position={[-0.34, 0.14, 0]} rotation={[0, 0, 0.34]} castShadow>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
              <meshStandardMaterial color="#7b9d63" />
            </mesh>
            <mesh position={[0.34, 0.08, 0]} rotation={[0, 0, -0.36]} castShadow>
              <capsuleGeometry args={[0.05, 0.26, 4, 8]} />
              <meshStandardMaterial color="#7b9d63" />
            </mesh>
          </>
        ) : null}

        {sceneId === "tulpanfarmen-farm" ? (
          <>
            <mesh position={[0, -0.02, 0]} castShadow>
              <cylinderGeometry args={[0.04, 0.04, 0.86, 8]} />
              <meshStandardMaterial color="#6f9a4d" />
            </mesh>
            {[
              { position: [-0.13, 0.28, 0], rotation: [0.18, 0.1, -0.42] },
              { position: [0.13, 0.28, 0], rotation: [0.18, -0.1, 0.42] },
              { position: [0, 0.44, 0], rotation: [0.08, 0, 0] },
            ].map((petal, index) => (
              <mesh
                key={`tulip-petal-${index}`}
                position={petal.position as [number, number, number]}
                rotation={petal.rotation as [number, number, number]}
                castShadow
              >
                <sphereGeometry args={[0.16, 12, 12]} />
                <meshStandardMaterial color={index === 2 ? "#f08798" : "#dc6478"} />
              </mesh>
            ))}
            <mesh position={[0.18, 0.12, 0]} rotation={[0.3, 0.1, 0.48]} castShadow>
              <sphereGeometry args={[0.09, 10, 10]} />
              <meshStandardMaterial color="#81ab60" />
            </mesh>
          </>
        ) : null}
      </group>

      <WorldHtmlLabel hidden={hideLabel} position={[0, 1.66, 0.16]} className="world-sign-label">
        <>
          <strong>Valkommen till</strong>
          <span>{label}</span>
        </>
      </WorldHtmlLabel>
    </group>
  );
}

export function PerimeterFence({
  bounds,
  gatePosition,
  onGateClick,
  sceneId,
}: {
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  gatePosition: [number, number, number];
  onGateClick?: (event: ThreeEvent<MouseEvent>) => void;
  sceneId: string;
}) {
  const isTulip = sceneId === "tulpanfarmen-farm";
  const fenceColor = isTulip ? "#fff8eb" : sceneId === "kvallsviken-farm" ? "#e7ddcb" : "#e5d5ba";
  const trimColor = isTulip ? "#d7c6a5" : sceneId === "granbacka-farm" ? "#8d7151" : "#9a7655";
  const inset = 0.62;
  const frontZ = Math.min(bounds.maxZ - inset, gatePosition[2]);
  const backZ = bounds.minZ + inset;
  const leftX = bounds.minX + inset;
  const rightX = bounds.maxX - inset;
  const gateHalfWidth = isTulip ? 2.2 : 1.9;
  const leftSpanCenter = (leftX + (gatePosition[0] - gateHalfWidth)) / 2;
  const leftSpanWidth = Math.max(0.5, gatePosition[0] - gateHalfWidth - leftX);
  const rightSpanCenter = (gatePosition[0] + gateHalfWidth + rightX) / 2;
  const rightSpanWidth = Math.max(0.5, rightX - (gatePosition[0] + gateHalfWidth));
  const sideDepth = backZ - frontZ;
  const backWidth = rightX - leftX;

  return (
    <group>
      <mesh position={[0, 0.46, backZ]} castShadow receiveShadow>
        <boxGeometry args={[backWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[0, 0.82, backZ]} castShadow receiveShadow>
        <boxGeometry args={[backWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftX, 0.46, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftX, 0.82, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightX, 0.46, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightX, 0.82, (frontZ + backZ) / 2]} castShadow receiveShadow>
        <boxGeometry args={[0.08, 0.08, Math.abs(sideDepth)]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftSpanCenter, 0.46, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[leftSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[leftSpanCenter, 0.82, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[leftSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightSpanCenter, 0.46, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[rightSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      <mesh position={[rightSpanCenter, 0.82, frontZ]} castShadow receiveShadow>
        <boxGeometry args={[rightSpanWidth, 0.08, 0.08]} />
        <meshStandardMaterial color={fenceColor} />
      </mesh>
      {[
        [leftX, 0.56, backZ],
        [rightX, 0.56, backZ],
        [leftX, 0.56, frontZ],
        [rightX, 0.56, frontZ],
        [gatePosition[0] - gateHalfWidth, 0.56, frontZ],
        [gatePosition[0] + gateHalfWidth, 0.56, frontZ],
      ].map((post, index) => (
        <mesh
          key={`fence-post-${index}`}
          position={post as [number, number, number]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.14, 1, 0.14]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
      ))}
      <group position={gatePosition} onClick={onGateClick}>
        <mesh position={[-gateHalfWidth, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 1.06, 0.16]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
        <mesh position={[gateHalfWidth, 0.56, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.16, 1.06, 0.16]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
        <mesh position={[0, 1.02, 0]} castShadow receiveShadow>
          <boxGeometry args={[gateHalfWidth * 2 + 0.18, 0.14, 0.18]} />
          <meshStandardMaterial color={trimColor} />
        </mesh>
      </group>
    </group>
  );
}
