import type { Vector3Like, WorldLevelConfig } from "../../domain/model";
import { getSceneBaseColors } from "./palette";
import { type ReactNode, useMemo } from "react";
import { seededNoise } from "../shared/math";
import * as THREE from "three";
import type { ThreeEvent } from "@react-three/fiber";

export function GroundPlane({
  scene,
  onGroundClick,
  focusPosition,
}: {
  scene: WorldLevelConfig;
  onGroundClick: (position: Vector3Like) => void;
  focusPosition: Vector3Like;
}) {
  const colors = getSceneBaseColors(scene);

  if (scene.kind === "overworld") {
    const tileSize = 42;
    const tileRadius = 4;
    const centerX = Math.round(focusPosition.x / tileSize) * tileSize;
    const centerZ = Math.round(focusPosition.z / tileSize) * tileSize;
    const tiles: ReactNode[] = [];

    for (let offsetX = -tileRadius; offsetX <= tileRadius; offsetX += 1) {
      for (let offsetZ = -tileRadius; offsetZ <= tileRadius; offsetZ += 1) {
        const tileX = centerX + offsetX * tileSize;
        const tileZ = centerZ + offsetZ * tileSize;
        const tileSeed = seededNoise(tileX * 0.021 + tileZ * 0.017 + 0.8);
        const tileColor = new THREE.Color(colors.ground)
          .offsetHSL(0, -0.02 + tileSeed * 0.03, (tileSeed - 0.5) * 0.06)
          .getStyle();

        tiles.push(
          <mesh
            key={`ground-${tileX}-${tileZ}`}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[tileX, 0, tileZ]}
            receiveShadow
            onClick={(event) => {
              event.stopPropagation();
              onGroundClick({
                x: event.point.x,
                y: 0,
                z: event.point.z,
              });
            }}
          >
            <planeGeometry args={[tileSize + 4, tileSize + 4, 1, 1]} />
            <meshStandardMaterial color={tileColor} />
          </mesh>,
        );
      }
    }

    return <>{tiles}</>;
  }

  const width = scene.bounds.maxX - scene.bounds.minX;
  const depth = scene.bounds.maxZ - scene.bounds.minZ;

  return (
    <mesh
      rotation={[-Math.PI / 2, 0, 0]}
      position={[0, -0.02, 0]}
      receiveShadow
      onClick={(event) => {
        event.stopPropagation();
        onGroundClick({
          x: event.point.x,
          y: 0,
          z: event.point.z,
        });
      }}
    >
      <planeGeometry args={[width + 10, depth + 10, 1, 1]} />
      <meshStandardMaterial color={colors.ground} />
    </mesh>
  );
}

export function Tree({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const seed = position[0] * 0.63 + position[2] * 0.41 + scale * 1.73;
  const leanX = (seededNoise(seed + 1.1) - 0.5) * 0.08;
  const leanZ = (seededNoise(seed + 2.7) - 0.5) * 0.08;
  const crownRotation = seededNoise(seed + 3.4) * Math.PI * 2;
  const shadowScale = 1 + seededNoise(seed + 4.9) * 0.24;
  const crownTiers = [
    { y: 1.45, radius: 1.12, height: 1.12, dark: "#284e33", light: "#4a7a4e" },
    { y: 2.05, radius: 0.9, height: 1.04, dark: "#2f6039", light: "#5d8d58" },
    { y: 2.62, radius: 0.68, height: 0.9, dark: "#346b3f", light: "#72a365" },
  ] as const;

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.045, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.14 * shadowScale, 24]} />
        <meshBasicMaterial color="#22361f" transparent opacity={0.18} />
      </mesh>
      <mesh position={[0.14, 0.03, 0.08]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.8, 20]} />
        <meshBasicMaterial color="#3d5f34" transparent opacity={0.1} />
      </mesh>
      <group rotation={[leanX, crownRotation, leanZ]}>
        <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.28, 0.38, 0.2, 10]} />
          <meshStandardMaterial color="#65472f" roughness={1} />
        </mesh>
        <mesh position={[0, 0.94, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.2, 1.54, 10]} />
          <meshStandardMaterial color="#7a5836" roughness={1} />
        </mesh>
        {crownTiers.map((tier, index) => {
          const xOffset = (seededNoise(seed + 6.1 + index) - 0.5) * 0.12;
          const zOffset = (seededNoise(seed + 8.8 + index) - 0.5) * 0.12;

          return (
            <group key={`${tier.y}-${tier.radius}`}>
              <mesh position={[xOffset, tier.y, zOffset]} castShadow>
                <coneGeometry args={[tier.radius, tier.height, 14]} />
                <meshStandardMaterial color={tier.dark} roughness={1} />
              </mesh>
              <mesh position={[xOffset * 0.45, tier.y + 0.08, zOffset * 0.45]} castShadow>
                <coneGeometry args={[tier.radius * 0.74, tier.height * 0.76, 14]} />
                <meshStandardMaterial color={tier.light} roughness={0.96} />
              </mesh>
            </group>
          );
        })}
        <mesh position={[0, 3.16, 0]} castShadow>
          <coneGeometry args={[0.34, 0.72, 14]} />
          <meshStandardMaterial color="#7cab69" roughness={0.94} />
        </mesh>
      </group>
    </group>
  );
}

const tulipColors = [
  "#e84672",
  "#ff6b4a",
  "#ff9d1e",
  "#ffd447",
  "#f7f1dd",
  "#ff6fa7",
  "#b94de1",
  "#7d5cff",
] as const;

function Tulip({
  position,
  color,
  scale = 1,
  rotationY = 0,
}: {
  position: [number, number, number];
  color: string;
  scale?: number;
  rotationY?: number;
}) {
  const bloomLift = 0.82;

  return (
    <group position={position} scale={scale} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.018, 0.026, 0.64, 7]} />
        <meshStandardMaterial color="#4b7837" roughness={1} />
      </mesh>
      <mesh position={[-0.075, 0.24, 0.02]} rotation={[0.16, 0.28, 0.96]} castShadow>
        <capsuleGeometry args={[0.018, 0.24, 4, 6]} />
        <meshStandardMaterial color="#6fa04c" roughness={1} />
      </mesh>
      <mesh position={[0.082, 0.28, -0.01]} rotation={[-0.14, -0.24, -0.92]} castShadow>
        <capsuleGeometry args={[0.018, 0.26, 4, 6]} />
        <meshStandardMaterial color="#85b160" roughness={1} />
      </mesh>
      <mesh
        position={[0, bloomLift, -0.018]}
        rotation={[0.12, 0, 0]}
        scale={[0.58, 0.9, 0.62]}
        castShadow
      >
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.68} />
      </mesh>
      <mesh
        position={[-0.055, bloomLift + 0.02, 0.01]}
        rotation={[0.22, 0.18, -0.34]}
        scale={[0.42, 0.86, 0.46]}
        castShadow
      >
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.62} />
      </mesh>
      <mesh
        position={[0.055, bloomLift + 0.02, 0.01]}
        rotation={[0.22, -0.18, 0.34]}
        scale={[0.42, 0.86, 0.46]}
        castShadow
      >
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color={color} roughness={0.62} />
      </mesh>
      <mesh
        position={[0, bloomLift + 0.08, 0.04]}
        rotation={[-0.08, 0, 0]}
        scale={[0.34, 0.78, 0.38]}
        castShadow
      >
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshStandardMaterial color="#fff3dd" roughness={0.5} />
      </mesh>
    </group>
  );
}

export function TulipField({
  position,
  rotationY = 0,
  width = 8.6,
  depth = 5.8,
  rows = 8,
  columns = 13,
  colorOffset = 0,
  onClick,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  depth?: number;
  rows?: number;
  columns?: number;
  colorOffset?: number;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const tulips = useMemo(() => {
    const items: Array<{
      color: string;
      position: [number, number, number];
      rotationY: number;
      scale: number;
    }> = [];
    const rowGap = depth / (rows + 1);
    const columnGap = width / (columns + 1);

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const index = row * columns + column;
        const seed = index * 1.37 + width * 0.11 + depth * 0.09;
        const bandColor = tulipColors[(row + colorOffset) % tulipColors.length];
        const accentColor =
          (column + row) % 7 === 0
            ? tulipColors[(row + colorOffset + 3) % tulipColors.length]
            : bandColor;

        items.push({
          color: accentColor,
          position: [
            -width / 2 + columnGap * (column + 1) + (seededNoise(seed + 1.2) - 0.5) * 0.1,
            0,
            -depth / 2 + rowGap * (row + 1) + (seededNoise(seed + 2.8) - 0.5) * 0.1,
          ],
          rotationY: seededNoise(seed + 5.2) * Math.PI * 2,
          scale: 0.92 + seededNoise(seed + 6.7) * 0.26,
        });
      }
    }

    return items;
  }, [colorOffset, columns, depth, rows, width]);

  const fenceInsetX = width / 2 + 0.28;
  const fenceInsetZ = depth / 2 + 0.28;
  const postXPositions = useMemo(() => {
    const count = Math.max(4, Math.round(width / 1.5));
    return Array.from(
      { length: count },
      (_, index) => -fenceInsetX + (index / (count - 1)) * fenceInsetX * 2,
    );
  }, [fenceInsetX, width]);
  const postZPositions = useMemo(() => {
    const count = Math.max(4, Math.round(depth / 1.5));
    return Array.from(
      { length: count },
      (_, index) => -fenceInsetZ + (index / (count - 1)) * fenceInsetZ * 2,
    );
  }, [depth, fenceInsetZ]);

  return (
    <group position={position} rotation={[0, rotationY, 0]} onClick={onClick}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width + 0.42, 0.12, depth + 0.42]} />
        <meshStandardMaterial color="#6c4c34" roughness={1} />
      </mesh>
      <mesh position={[0, 0.08, 0]} receiveShadow>
        <boxGeometry args={[width, 0.06, depth]} />
        <meshStandardMaterial color="#7b553a" roughness={1} />
      </mesh>
      <mesh position={[0, 0.12, -depth / 2 + 0.18]} receiveShadow>
        <boxGeometry args={[width, 0.025, 0.18]} />
        <meshStandardMaterial color="#8a6546" roughness={1} />
      </mesh>
      {[-width / 2 + 0.38, width / 2 - 0.38].map((hedgeX) => (
        <mesh key={hedgeX} position={[hedgeX, 0.16, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.24, 0.22, depth - 0.1]} />
          <meshStandardMaterial color="#5d8a48" roughness={1} />
        </mesh>
      ))}
      {[-depth / 2 + 0.12, depth / 2 - 0.12].map((hedgeZ) => (
        <mesh key={hedgeZ} position={[0, 0.16, hedgeZ]} castShadow receiveShadow>
          <boxGeometry args={[width - 0.1, 0.22, 0.24]} />
          <meshStandardMaterial color="#628f4b" roughness={1} />
        </mesh>
      ))}
      {tulips.map((tulip, index) => (
        <Tulip
          key={`${tulip.position.join("-")}-${index}`}
          position={tulip.position}
          color={tulip.color}
          rotationY={tulip.rotationY}
          scale={tulip.scale}
        />
      ))}
      {postXPositions.flatMap((x, index) => [
        <mesh key={`post-top-${index}`} position={[x, 0.54, -fenceInsetZ]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
        <mesh key={`post-bottom-${index}`} position={[x, 0.54, fenceInsetZ]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
      ])}
      {postZPositions.flatMap((z, index) => [
        <mesh key={`post-left-${index}`} position={[-fenceInsetX, 0.54, z]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
        <mesh key={`post-right-${index}`} position={[fenceInsetX, 0.54, z]} castShadow>
          <boxGeometry args={[0.12, 0.84, 0.12]} />
          <meshStandardMaterial color="#f4ecdc" roughness={1} />
        </mesh>,
      ])}
      {[
        {
          position: [0, 0.48, -fenceInsetZ],
          size: [width + 0.56, 0.07, 0.07],
          rotation: [0, 0, 0],
        },
        {
          position: [0, 0.84, -fenceInsetZ],
          size: [width + 0.56, 0.07, 0.07],
          rotation: [0, 0, 0],
        },
        { position: [0, 0.48, fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        { position: [0, 0.84, fenceInsetZ], size: [width + 0.56, 0.07, 0.07], rotation: [0, 0, 0] },
        {
          position: [-fenceInsetX, 0.48, 0],
          size: [depth + 0.56, 0.07, 0.07],
          rotation: [0, Math.PI / 2, 0],
        },
        {
          position: [-fenceInsetX, 0.84, 0],
          size: [depth + 0.56, 0.07, 0.07],
          rotation: [0, Math.PI / 2, 0],
        },
        {
          position: [fenceInsetX, 0.48, 0],
          size: [depth + 0.56, 0.07, 0.07],
          rotation: [0, Math.PI / 2, 0],
        },
        {
          position: [fenceInsetX, 0.84, 0],
          size: [depth + 0.56, 0.07, 0.07],
          rotation: [0, Math.PI / 2, 0],
        },
      ].map((rail, index) => (
        <mesh
          key={`rail-${index}`}
          position={rail.position as [number, number, number]}
          rotation={rail.rotation as [number, number, number]}
          castShadow
        >
          <boxGeometry args={rail.size as [number, number, number]} />
          <meshStandardMaterial color="#fff7ea" roughness={0.92} />
        </mesh>
      ))}
    </group>
  );
}

export function PlowedField({
  position,
  width,
  depth,
  rowCount = 10,
  rotationY = 0,
  soilColor = "#8f6844",
  furrowColor = "#6b472d",
}: {
  position: [number, number, number];
  width: number;
  depth: number;
  rowCount?: number;
  rotationY?: number;
  soilColor?: string;
  furrowColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width, 0.06, depth]} />
        <meshStandardMaterial color={soilColor} />
      </mesh>
      {Array.from({ length: rowCount }, (_, index) => {
        const progress = rowCount <= 1 ? 0 : index / (rowCount - 1);
        const z = -depth / 2 + progress * depth;

        return (
          <mesh key={`furrow-${index}`} position={[0, 0.055, z]} receiveShadow>
            <boxGeometry args={[width * 0.96, 0.025, Math.max(0.12, depth / (rowCount * 2.4))]} />
            <meshStandardMaterial color={furrowColor} />
          </mesh>
        );
      })}
    </group>
  );
}

export function MeadowPatch({
  position,
  width,
  depth,
  rotationY = 0,
  groundColor = "#8fbe69",
  tuftColor = "#6f9e4f",
}: {
  position: [number, number, number];
  width: number;
  depth: number;
  rotationY?: number;
  groundColor?: string;
  tuftColor?: string;
}) {
  const tuftPositions = useMemo(
    () =>
      Array.from({ length: 16 }, (_, index) => {
        const baseSeed = index * 2.17 + width * 0.13 + depth * 0.09;
        return {
          x: (seededNoise(baseSeed + 0.6) - 0.5) * (width * 0.82),
          z: (seededNoise(baseSeed + 1.1) - 0.5) * (depth * 0.82),
          scale: 0.72 + seededNoise(baseSeed + 1.8) * 0.52,
          rotationY: seededNoise(baseSeed + 2.4) * Math.PI,
        };
      }),
    [depth, width],
  );

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width, 0.05, depth]} />
        <meshStandardMaterial color={groundColor} />
      </mesh>
      {tuftPositions.map((tuft, index) => (
        <group
          key={`meadow-tuft-${index}`}
          position={[tuft.x, 0.16, tuft.z]}
          rotation={[0, tuft.rotationY, 0]}
          scale={tuft.scale}
        >
          <mesh castShadow>
            <coneGeometry args={[0.14, 0.42, 5]} />
            <meshStandardMaterial color={tuftColor} />
          </mesh>
          <mesh position={[0.06, 0, 0.04]} rotation={[0, 0.5, 0]} castShadow>
            <coneGeometry args={[0.1, 0.34, 5]} />
            <meshStandardMaterial color={tuftColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
