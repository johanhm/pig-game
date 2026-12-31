import type { Vector3Like, WorldInteractable } from "../../domain/model";
import type { ThreeEvent } from "@react-three/fiber";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";

export function ClueProp({
  interactable,
  onClick,
}: {
  interactable: WorldInteractable;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  if (interactable.clueId === "sol-blue-bag") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.5, 0]} rotation={[0, 0.3, 0.2]} castShadow>
          <boxGeometry args={[0.45, 0.6, 0.18]} />
          <meshStandardMaterial color="#2f6da8" />
        </mesh>
        <mesh position={[0.1, 0.5, 0.11]} rotation={[0, 0.3, 0.2]} castShadow>
          <boxGeometry args={[0.12, 0.62, 0.2]} />
          <meshStandardMaterial color="#e8c34e" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "sol-apple") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.22, 0]} castShadow>
          <sphereGeometry args={[0.22, 16, 16]} />
          <meshStandardMaterial color="#c95d42" />
        </mesh>
        <mesh position={[0.08, 0.4, 0]} rotation={[0, 0, 0.6]} castShadow>
          <boxGeometry args={[0.04, 0.12, 0.04]} />
          <meshStandardMaterial color="#6c4f3c" />
        </mesh>
        <mesh position={[0.16, 0.42, 0]} rotation={[0, 0.2, -0.4]} castShadow>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial color="#7ea854" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-sill") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.18, 0]} castShadow>
          <cylinderGeometry args={[0.3, 0.3, 0.26, 18]} />
          <meshStandardMaterial color="#9ba8b5" />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.42, 0.06, 0.42]} />
          <meshStandardMaterial color="#d4c27c" />
        </mesh>
        <mesh position={[0.02, 0.42, 0]} rotation={[0, 0.2, 0]} castShadow>
          <capsuleGeometry args={[0.06, 0.32, 4, 8]} />
          <meshStandardMaterial color="#6a86a8" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-salt") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[-0.18, 0.28, 0]} castShadow>
          <boxGeometry args={[0.3, 0.56, 0.24]} />
          <meshStandardMaterial color="#e1dfd4" />
        </mesh>
        <mesh position={[0.16, 0.24, 0.06]} rotation={[0.1, 0.2, 0]} castShadow>
          <boxGeometry args={[0.26, 0.48, 0.2]} />
          <meshStandardMaterial color="#c9d2d7" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "kva-dance") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.08, 0]} receiveShadow castShadow>
          <boxGeometry args={[1.2, 0.16, 1.2]} />
          <meshStandardMaterial color="#bd8c55" />
        </mesh>
        <mesh position={[0.2, 0.24, -0.1]} castShadow>
          <torusGeometry args={[0.12, 0.035, 8, 16]} />
          <meshStandardMaterial color="#e6d47d" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "gra-steam") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.04, 0]} receiveShadow>
          <cylinderGeometry args={[0.44, 0.52, 0.08, 16]} />
          <meshStandardMaterial color="#8f806d" />
        </mesh>
        {[
          [-0.12, 0.28, 0],
          [0.1, 0.42, 0.06],
          [0.18, 0.6, -0.08],
        ].map((p, index) => (
          <mesh key={index} position={p as [number, number, number]} castShadow>
            <sphereGeometry args={[0.14 + index * 0.03, 12, 12]} />
            <meshStandardMaterial color="#dde5e1" transparent opacity={0.84 - index * 0.12} />
          </mesh>
        ))}
      </group>
    );
  }

  if (interactable.clueId === "gra-birch") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        {[-0.14, 0, 0.14].map((offset) => (
          <mesh key={offset} position={[offset, 0.26, 0]} rotation={[0, 0, 0.45]} castShadow>
            <capsuleGeometry args={[0.05, 0.44, 4, 8]} />
            <meshStandardMaterial color="#e2d8ba" />
          </mesh>
        ))}
        <mesh position={[0.06, 0.42, 0.02]} castShadow>
          <sphereGeometry args={[0.08, 8, 8]} />
          <meshStandardMaterial color="#6d8f5f" />
        </mesh>
      </group>
    );
  }

  if (interactable.clueId === "gra-lantern") {
    return (
      <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.32, 0.46, 0.32]} />
          <meshStandardMaterial color="#4c4036" />
        </mesh>
        <mesh position={[0, 0.34, 0]} castShadow>
          <boxGeometry args={[0.2, 0.28, 0.2]} />
          <meshStandardMaterial color="#f1c76a" emissive="#b07d2e" emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, 0.68, 0]} castShadow>
          <torusGeometry args={[0.12, 0.02, 8, 16]} />
          <meshStandardMaterial color="#4c4036" />
        </mesh>
      </group>
    );
  }

  return (
    <group position={[interactable.position.x, 0, interactable.position.z]} onClick={onClick}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.28, 10]} />
        <meshStandardMaterial color="#d7bf7f" />
      </mesh>
      <mesh position={[0, 0.56, 0]} castShadow>
        <cylinderGeometry args={[0.46, 0.46, 0.24, 10]} />
        <meshStandardMaterial color="#e7d197" />
      </mesh>
    </group>
  );
}

export function TrackProp({
  interactable,
  magnifierEnabled,
  discovered,
  hideBeacon,
  showBeaconLabel,
  onClick,
}: {
  interactable: WorldInteractable;
  magnifierEnabled: boolean;
  discovered: boolean;
  hideBeacon: boolean;
  showBeaconLabel: boolean;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const isHighlighted = magnifierEnabled || discovered;
  const mudColor =
    interactable.caseId === "kvallsviken"
      ? "#5e656b"
      : interactable.caseId === "granbacka"
        ? "#645846"
        : "#6a4a37";
  const accentColor = isHighlighted ? "#f0d775" : "#9e8360";
  const showBeacon = !discovered;
  const beaconHeight = interactable.trackType === "snout" ? 0.96 : 0.84;

  if (interactable.trackType === "snout") {
    return (
      <group
        position={[
          interactable.position.x,
          interactable.position.y ?? 0.7,
          interactable.position.z,
        ]}
        onClick={onClick}
      >
        <mesh castShadow>
          <planeGeometry args={[0.72, 0.72]} />
          <meshStandardMaterial
            color={mudColor}
            transparent
            opacity={isHighlighted ? 0.95 : 0.78}
          />
        </mesh>
        <mesh position={[-0.14, 0.02, 0.01]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#2f2119" />
        </mesh>
        <mesh position={[0.14, 0.02, 0.01]} castShadow>
          <sphereGeometry args={[0.08, 12, 12]} />
          <meshStandardMaterial color="#2f2119" />
        </mesh>
        <mesh position={[0, 0, -0.01]}>
          <ringGeometry args={[0.34, 0.42, 24]} />
          <meshBasicMaterial
            color={accentColor}
            transparent
            opacity={isHighlighted ? 0.58 : 0.22}
          />
        </mesh>
        {showBeacon && !hideBeacon ? (
          <WorldHtmlLabel
            position={[0, beaconHeight, 0]}
            className={`track-beacon ${magnifierEnabled ? "is-active" : ""} ${
              showBeaconLabel ? "" : "is-compact"
            }`.trim()}
          >
            <span className="track-beacon-x" aria-hidden="true">
              X
            </span>
            {showBeaconLabel ? (
              <span className="track-beacon-label">
                {magnifierEnabled ? "Spar" : "Mojligt spar"}
              </span>
            ) : null}
          </WorldHtmlLabel>
        ) : null}
      </group>
    );
  }

  return (
    <group position={[interactable.position.x, 0.03, interactable.position.z]} onClick={onClick}>
      {[
        [-0.2, 0, 0.16],
        [0.16, 0, -0.04],
        [0.38, 0, 0.2],
      ].map((offset, index) => (
        <group
          key={index}
          position={offset as [number, number, number]}
          rotation={[-Math.PI / 2, 0.2 * index, 0]}
        >
          <mesh position={[0, 0, 0]} castShadow>
            <capsuleGeometry args={[0.08, 0.16, 4, 8]} />
            <meshStandardMaterial
              color={mudColor}
              emissive={accentColor}
              emissiveIntensity={isHighlighted ? 0.16 : 0}
            />
          </mesh>
          <mesh position={[0.1, 0, 0.12]} castShadow>
            <capsuleGeometry args={[0.08, 0.16, 4, 8]} />
            <meshStandardMaterial
              color={mudColor}
              emissive={accentColor}
              emissiveIntensity={isHighlighted ? 0.16 : 0}
            />
          </mesh>
        </group>
      ))}
      {showBeacon && !hideBeacon ? (
        <WorldHtmlLabel
          position={[0.18, beaconHeight, 0.08]}
          className={`track-beacon ${magnifierEnabled ? "is-active" : ""} ${
            showBeaconLabel ? "" : "is-compact"
          }`.trim()}
        >
          <span className="track-beacon-x" aria-hidden="true">
            X
          </span>
          {showBeaconLabel ? (
            <span className="track-beacon-label">{magnifierEnabled ? "Spar" : "Mojligt spar"}</span>
          ) : null}
        </WorldHtmlLabel>
      ) : null}
    </group>
  );
}

export function RoadSegment({
  start,
  end,
  width = 2.2,
  color = "#cdb48b",
  shoulderColor = "#8d7354",
}: {
  start: Vector3Like;
  end: Vector3Like;
  width?: number;
  color?: string;
  shoulderColor?: string;
}) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const length = Math.hypot(dx, dz);
  const centerX = (start.x + end.x) / 2;
  const centerZ = (start.z + end.z) / 2;
  const rotationY = Math.atan2(dx, dz);

  return (
    <group position={[centerX, 0, centerZ]} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[width + 0.42, 0.035, length + 0.18]} />
        <meshStandardMaterial color={shoulderColor} />
      </mesh>
      <mesh position={[0, 0.04, 0]} receiveShadow>
        <boxGeometry args={[width, 0.04, length]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.065, 0]} receiveShadow>
        <boxGeometry args={[0.18, 0.01, Math.max(1.4, length * 0.64)]} />
        <meshStandardMaterial color="#f5e2b7" />
      </mesh>
    </group>
  );
}

export function Tractor({
  position,
  rotationY = 0,
  bodyColor = "#c84f39",
  rimColor = "#f2ead7",
}: {
  position: [number, number, number];
  rotationY?: number;
  bodyColor?: string;
  rimColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.72, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.74, 1.18]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      <mesh position={[-0.28, 1.18, -0.02]} castShadow receiveShadow>
        <boxGeometry args={[0.94, 0.82, 1.02]} />
        <meshStandardMaterial color="#f1e8d2" />
      </mesh>
      <mesh position={[-0.3, 1.2, 0.48]} castShadow>
        <boxGeometry args={[0.82, 0.48, 0.08]} />
        <meshStandardMaterial color="#a6d0e1" emissive="#7fb1c7" emissiveIntensity={0.08} />
      </mesh>
      <mesh position={[-0.98, 0.64, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.54, 0.48, 0.9]} />
        <meshStandardMaterial color={bodyColor} />
      </mesh>
      <mesh position={[0.9, 0.92, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.48, 0.18, 0.72]} />
        <meshStandardMaterial color="#c9b28f" />
      </mesh>
      <mesh position={[1.12, 1.16, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.48, 8]} />
        <meshStandardMaterial color="#4b4d53" />
      </mesh>
      <mesh position={[1.12, 1.46, -0.18]} castShadow receiveShadow>
        <cylinderGeometry args={[0.08, 0.06, 0.18, 8]} />
        <meshStandardMaterial color="#696c73" />
      </mesh>
      {[
        [-0.6, 0.3, 0.58, 0.42],
        [-0.6, 0.3, -0.58, 0.42],
        [0.74, 0.24, 0.54, 0.28],
        [0.74, 0.24, -0.54, 0.28],
      ].map((wheel, index) => (
        <group
          key={`tractor-wheel-${index}`}
          position={[wheel[0], wheel[1], wheel[2]] as [number, number, number]}
        >
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[wheel[3], wheel[3], 0.24, 18]} />
            <meshStandardMaterial color="#25211f" />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[wheel[3] * 0.45, wheel[3] * 0.45, 0.26, 16]} />
            <meshStandardMaterial color={rimColor} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function HayBaleCluster({
  position,
  rotationY = 0,
  baleColor = "#d7bf72",
}: {
  position: [number, number, number];
  rotationY?: number;
  baleColor?: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {[
        [-0.58, 0.3, 0, 0.42],
        [0, 0.28, 0.18, 0.38],
        [0.52, 0.3, -0.08, 0.4],
        [-0.14, 0.78, -0.1, 0.34],
      ].map((bale, index) => (
        <group
          key={`hay-bale-${index}`}
          position={[bale[0], bale[1], bale[2]] as [number, number, number]}
          rotation={[0, index % 2 === 0 ? Math.PI / 2 : 0.12, Math.PI / 2]}
        >
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[bale[3], bale[3], 0.72, 18]} />
            <meshStandardMaterial color={baleColor} />
          </mesh>
          <mesh position={[0, 0, -0.37]} castShadow receiveShadow>
            <circleGeometry args={[bale[3] * 0.94, 18]} />
            <meshStandardMaterial color="#c49c56" />
          </mesh>
          <mesh position={[0, 0, 0.37]} castShadow receiveShadow>
            <circleGeometry args={[bale[3] * 0.94, 18]} />
            <meshStandardMaterial color="#c49c56" />
          </mesh>
        </group>
      ))}
    </group>
  );
}
