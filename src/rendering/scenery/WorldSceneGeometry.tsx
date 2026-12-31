import type {
  Vector3Like,
  WorldBounds,
  WorldInteractable,
  WorldLevelConfig,
} from "../../domain/model";
import type { ThreeEvent } from "@react-three/fiber";
import { shouldShowStaticStructureLabel, shouldShowTrackBeaconLabel } from "../overlays/visibility";
import { getInteractableSeed, getOverworldRoadStyle, getOverworldTeaserPalette } from "./palette";
import { ClueProp, HayBaleCluster, RoadSegment, TrackProp, Tractor } from "./Props";
import { seededNoise } from "../shared/math";
import { MeadowPatch, PlowedField, Tree, TulipField } from "./Nature";
import {
  Barn,
  GardenHouse,
  getWelcomeSignLabel,
  getWelcomeSignPosition,
  PerimeterFence,
  WelcomeSign,
} from "./Buildings";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import { Sommarskuggan } from "./TulipCuddleMoment";
import { intersectsSiteReserve } from "./worldStreaming";
import { DECORATIVE_WATER_Y } from "./surfaceLevels";

export function WorldSceneGeometry({
  scene,
  interactables,
  discoveredInteractableIds,
  magnifierEnabled,
  focusPosition,
  focusedInteractableId,
  nearbyInteractableId,
  hideStaticLabels,
  hideGenericLabels,
  tulipCuddleActive = false,
  excludedSceneryBounds = [],
  onInteractableClick,
}: {
  scene: WorldLevelConfig;
  interactables: WorldInteractable[];
  discoveredInteractableIds: string[];
  magnifierEnabled: boolean;
  focusPosition: Vector3Like;
  focusedInteractableId: string | null;
  nearbyInteractableId: string | null;
  hideStaticLabels: boolean;
  hideGenericLabels: boolean;
  tulipCuddleActive?: boolean;
  excludedSceneryBounds?: readonly WorldBounds[];
  onInteractableClick: (interactable: WorldInteractable) => void;
}) {
  function handleStructureClick(
    interactable: WorldInteractable | undefined,
    event: ThreeEvent<MouseEvent>,
  ) {
    event.stopPropagation();
    if (interactable) {
      onInteractableClick(interactable);
    }
  }

  function shouldHideStaticLabel(interactable: WorldInteractable | undefined) {
    return (
      hideStaticLabels ||
      !shouldShowStaticStructureLabel(interactable?.id, focusedInteractableId, nearbyInteractableId)
    );
  }

  if (scene.kind === "overworld") {
    const travelItems = interactables.filter((item) => item.interactionType === "travel");
    const teaserItems = interactables.filter((item) => item.interactionType === "teaser");
    const vehicleItems = interactables.filter((item) => item.interactionType === "vehicle");
    const nodeMap = new Map(scene.navigationNodes.map((node) => [node.id, node]));
    const renderedLinks = new Set<string>();
    const roadSegments = scene.navigationNodes.flatMap((node) =>
      node.links.flatMap((linkedNodeId) => {
        const linkedNode = nodeMap.get(linkedNodeId);

        if (!linkedNode) {
          return [];
        }

        const segmentKey = [node.id, linkedNodeId].sort().join("|");
        if (renderedLinks.has(segmentKey)) {
          return [];
        }

        renderedLinks.add(segmentKey);
        const roadStyle = getOverworldRoadStyle(node.id, linkedNodeId);

        return [
          {
            key: segmentKey,
            start: node.position,
            end: linkedNode.position,
            ...roadStyle,
          },
        ];
      }),
    );
    const sceneryCellSize = 26;
    const sceneryRadius = 4;
    const sceneryCenterX = Math.round(focusPosition.x / sceneryCellSize) * sceneryCellSize;
    const sceneryCenterZ = Math.round(focusPosition.z / sceneryCellSize) * sceneryCellSize;

    return (
      <>
        {roadSegments.map((segment) => (
          <RoadSegment
            key={segment.key}
            start={segment.start}
            end={segment.end}
            width={segment.width}
            color={segment.color}
            shoulderColor={segment.shoulderColor}
          />
        ))}
        <mesh position={[0, 0.055, 0]} receiveShadow>
          <cylinderGeometry args={[2, 2.28, 0.08, 24]} />
          <meshStandardMaterial color="#c7ab7c" />
        </mesh>
        <mesh position={[0, 0.09, 0]} receiveShadow>
          <torusGeometry args={[1.26, 0.12, 10, 22]} />
          <meshStandardMaterial color="#f2ddb3" />
        </mesh>
        {Array.from({ length: (sceneryRadius * 2 + 1) ** 2 }, (_, index) => {
          const span = sceneryRadius * 2 + 1;
          const offsetX = Math.floor(index / span) - sceneryRadius;
          const offsetZ = (index % span) - sceneryRadius;
          const worldX = sceneryCenterX + offsetX * sceneryCellSize;
          const worldZ = sceneryCenterZ + offsetZ * sceneryCellSize;
          const treeSeed = worldX * 0.043 + worldZ * 0.037;

          if (Math.abs(worldX) < 18 && Math.abs(worldZ) < 18) {
            return null;
          }

          if (seededNoise(treeSeed + 0.7) < 0.52) {
            return null;
          }

          const firstPosition: [number, number, number] = [
            worldX + (seededNoise(treeSeed + 1.4) - 0.5) * 8,
            0,
            worldZ + (seededNoise(treeSeed + 2.1) - 0.5) * 8,
          ];
          const firstScale = 0.84 + seededNoise(treeSeed + 3.2) * 0.58;
          const secondPosition: [number, number, number] = [
            worldX + (seededNoise(treeSeed + 4.4) - 0.5) * 10,
            0,
            worldZ + (seededNoise(treeSeed + 5.7) - 0.5) * 10,
          ];
          const secondScale = 0.72 + seededNoise(treeSeed + 6.3) * 0.42;
          const outsideReserve = (p: [number, number, number], scale: number) =>
            !intersectsSiteReserve(
              { x: p[0], y: p[1], z: p[2] },
              1.4 * scale,
              excludedSceneryBounds,
            );
          return (
            <group key={`overworld-tree-${worldX}-${worldZ}`}>
              {outsideReserve(firstPosition, firstScale) ? (
                <Tree position={firstPosition} scale={firstScale} />
              ) : null}
              {seededNoise(treeSeed + 5.1) > 0.76 && outsideReserve(secondPosition, secondScale) ? (
                <Tree position={secondPosition} scale={secondScale} />
              ) : null}
            </group>
          );
        })}
        {vehicleItems.map((vehicleSpot) => (
          <group
            key={vehicleSpot.id}
            position={[vehicleSpot.position.x, 0, vehicleSpot.position.z]}
          >
            <mesh position={[0, 0.03, 0]} receiveShadow>
              <boxGeometry args={[3.8, 0.06, 6]} />
              <meshStandardMaterial color="#a89477" />
            </mesh>
            <mesh position={[0, 0.07, 0]} receiveShadow>
              <boxGeometry args={[3.15, 0.02, 5.15]} />
              <meshStandardMaterial color="#e9dcc0" />
            </mesh>
          </group>
        ))}
        {travelItems.map((travel) => {
          const isTulipFarm = travel.destinationSceneId === "tulpanfarmen-farm";
          const palette =
            travel.caseId === "solglantan"
              ? { body: "#d56a46", roof: "#6f3a2c", scale: 0.55 }
              : travel.caseId === "kvallsviken"
                ? {
                    body: travel.locked ? "#7f95a1" : "#6d8fa2",
                    roof: "#42545e",
                    scale: 0.5,
                  }
                : {
                    body: travel.locked ? "#8d8878" : "#8e7358",
                    roof: "#56453a",
                    scale: 0.5,
                  };

          return (
            <group
              key={travel.id}
              position={[travel.position.x, 0, travel.position.z]}
              onClick={(event) => {
                event.stopPropagation();
                onInteractableClick(travel);
              }}
            >
              {isTulipFarm ? (
                <>
                  <GardenHouse position={[0, 0, 0.68]} scale={0.3} />
                  <TulipField
                    position={[-1.5, 0, -0.92]}
                    width={2.2}
                    depth={1.7}
                    rows={3}
                    columns={4}
                    colorOffset={0}
                  />
                  <TulipField
                    position={[1.5, 0, -0.92]}
                    width={2.2}
                    depth={1.7}
                    rows={3}
                    columns={4}
                    colorOffset={3}
                  />
                </>
              ) : (
                <Barn
                  position={[0, 0, 0]}
                  color={palette.body}
                  roofColor={palette.roof}
                  scale={palette.scale}
                />
              )}
              {travel.caseId === "kvallsviken" ? (
                <mesh position={[0, 0.04, 2.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
                  <planeGeometry args={[2.8, 2.6]} />
                  <meshStandardMaterial color="#5f91b0" transparent opacity={0.85} />
                </mesh>
              ) : null}
              {travel.caseId === "granbacka" ? (
                <>
                  <Tree position={[-1.8, 0, 0.6]} scale={0.8} />
                  <Tree position={[1.6, 0, -0.3]} scale={0.72} />
                </>
              ) : null}
              <WorldHtmlLabel
                hidden={shouldHideStaticLabel(travel)}
                position={[0, isTulipFarm ? 2.7 : 2.5, 0]}
                className={`world-chip ${travel.locked ? "" : "world-chip-strong"}`.trim()}
              >
                {travel.locked ? `${travel.label} (last)` : travel.label}
              </WorldHtmlLabel>
            </group>
          );
        })}
        {teaserItems.map((teaser) => {
          const palette = getOverworldTeaserPalette(teaser);
          const teaserSeed = getInteractableSeed(teaser);

          return (
            <group
              key={teaser.id}
              position={[teaser.position.x, 0, teaser.position.z]}
              onClick={(event) => {
                event.stopPropagation();
                onInteractableClick(teaser);
              }}
            >
              <mesh position={[0, 0.02, 0.2]} receiveShadow>
                <boxGeometry args={[5.4, 0.1, 4.8]} />
                <meshStandardMaterial color={palette.field} />
              </mesh>
              <Barn
                position={[0, 0, 0]}
                color={palette.body}
                roofColor={palette.roof}
                scale={palette.scale}
              >
                <mesh position={[0, 1.05, -1.22]} castShadow>
                  <boxGeometry args={[1.1, 0.74, 0.1]} />
                  <meshStandardMaterial color={palette.trim} />
                </mesh>
              </Barn>
              {[
                [-2.7, 0, 2.1],
                [2.9, 0, -1.7],
                [3.3, 0, 2.5],
              ].map((offset, index) => {
                const treeScale = 0.7 + seededNoise(teaserSeed + index * 2.1) * 0.4;
                if (seededNoise(teaserSeed + index * 3.7 + 1.9) < 0.28) {
                  return null;
                }

                return (
                  <Tree
                    key={`${teaser.id}-tree-${index}`}
                    position={offset as [number, number, number]}
                    scale={treeScale}
                  />
                );
              })}
            </group>
          );
        })}
      </>
    );
  }

  if (scene.kind === "toilet") {
    const door = interactables[0];

    if (scene.farmCaseId === "kvallsviken") {
      return (
        <>
          <mesh
            position={[0, DECORATIVE_WATER_Y, -1]}
            rotation={[-Math.PI / 2, 0, 0]}
            receiveShadow
          >
            <planeGeometry args={[8, 10]} />
            <meshStandardMaterial color="#628cab" transparent opacity={0.92} />
          </mesh>
          <mesh position={[0, 0.12, 1.2]} receiveShadow>
            <boxGeometry args={[5.8, 0.24, 1.4]} />
            <meshStandardMaterial color="#b38c62" />
          </mesh>
          <group
            position={[-1, 0, -3]}
            onClick={(event) => {
              event.stopPropagation();
              if (door) {
                onInteractableClick(door);
              }
            }}
          >
            <Barn position={[0, 0, 0]} color="#8c654a" roofColor="#4c3d32" scale={0.64} />
            <WorldHtmlLabel
              hidden={shouldHideStaticLabel(door)}
              position={[0, 2.45, 0]}
              className="world-chip world-chip-strong"
            >
              Bryggdasset
            </WorldHtmlLabel>
          </group>
        </>
      );
    }

    if (scene.farmCaseId === "granbacka") {
      return (
        <>
          <Tree position={[-3.8, 0, 0.6]} scale={1.15} />
          <Tree position={[3.4, 0, 0.4]} scale={1.05} />
          <Tree position={[-1.8, 0, -4]} scale={0.9} />
          <group
            position={[0, 0, -3]}
            onClick={(event) => {
              event.stopPropagation();
              if (door) {
                onInteractableClick(door);
              }
            }}
          >
            <Barn position={[0, 0, 0]} color="#8b6b4d" roofColor="#47392e" scale={0.7} />
            <WorldHtmlLabel
              hidden={shouldHideStaticLabel(door)}
              position={[0, 2.55, 0]}
              className="world-chip world-chip-strong"
            >
              Grantoppsdasset
            </WorldHtmlLabel>
          </group>
        </>
      );
    }

    return (
      <>
        <Tree position={[-3.6, 0, 0]} scale={1.05} />
        <Tree position={[3.8, 0, 0]} scale={1.1} />
        <group
          position={[0, 0, -3]}
          onClick={(event) => {
            event.stopPropagation();
            if (door) {
              onInteractableClick(door);
            }
          }}
        >
          <Barn position={[0, 0, 0]} color="#ab7650" roofColor="#654534" scale={0.7} />
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(door)}
            position={[0, 2.6, 0]}
            className="world-chip world-chip-strong"
          >
            Dassdorren
          </WorldHtmlLabel>
        </group>
      </>
    );
  }

  if (scene.kind === "reveal") {
    if (scene.farmCaseId === "kvallsviken") {
      return (
        <>
          <mesh position={[0, 1.4, -5.6]} receiveShadow>
            <boxGeometry args={[7.8, 3.4, 0.5]} />
            <meshStandardMaterial color="#4d5660" />
          </mesh>
          <mesh position={[0, 0.08, -2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.2, 7.4]} />
            <meshStandardMaterial color="#6a5a48" />
          </mesh>
          <mesh position={[-2.1, 0.5, -4.4]} castShadow>
            <boxGeometry args={[1.2, 1, 1.2]} />
            <meshStandardMaterial color="#9a7a54" />
          </mesh>
          <mesh position={[2, 1, -4.8]} castShadow>
            <cylinderGeometry args={[0.16, 0.16, 2, 8]} />
            <meshStandardMaterial color="#c8a46b" />
          </mesh>
          <mesh position={[2, 1.62, -4.8]} castShadow>
            <torusGeometry args={[0.32, 0.06, 8, 16]} />
            <meshStandardMaterial color="#e5d6a2" />
          </mesh>
          {[
            [-1.2, 0.24, -4.45],
            [-0.65, 0.2, -4.2],
            [-0.18, 0.22, -4.48],
          ].map((p, index) => (
            <group key={index} position={p as [number, number, number]}>
              <mesh castShadow>
                <sphereGeometry args={[0.2, 14, 14]} />
                <meshStandardMaterial color="#c95d42" />
              </mesh>
              <mesh position={[0.07, 0.17, 0]} rotation={[0, 0, 0.45]} castShadow>
                <boxGeometry args={[0.03, 0.08, 0.03]} />
                <meshStandardMaterial color="#6c4f3c" />
              </mesh>
            </group>
          ))}
        </>
      );
    }

    if (scene.farmCaseId === "granbacka") {
      return (
        <>
          <mesh position={[0, 1.4, -5.6]} receiveShadow>
            <boxGeometry args={[7.4, 3.4, 0.5]} />
            <meshStandardMaterial color="#5a5246" />
          </mesh>
          <mesh position={[0, 0.08, -2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[8.2, 7.4]} />
            <meshStandardMaterial color="#6a6658" />
          </mesh>
          {[-1.2, -0.85, -0.5, -0.15, 0.2, 0.55].map((offset) => (
            <mesh
              key={offset}
              position={[offset, 0.42, -4.65 + offset * 0.1]}
              rotation={[0, 0, 0.65]}
              castShadow
            >
              <capsuleGeometry args={[0.06, 0.7, 4, 8]} />
              <meshStandardMaterial color="#dfd2b2" />
            </mesh>
          ))}
          {[
            [-1.8, 0.55, -4.9],
            [1.6, 0.7, -5.1],
            [0.9, 0.95, -4.4],
          ].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <sphereGeometry args={[0.18 + index * 0.04, 12, 12]} />
              <meshStandardMaterial color="#d6ddd8" transparent opacity={0.74 - index * 0.12} />
            </mesh>
          ))}
        </>
      );
    }

    return (
      <>
        <mesh position={[0, 1.4, -5.5]} receiveShadow>
          <boxGeometry args={[7, 3.4, 0.5]} />
          <meshStandardMaterial color="#61564b" />
        </mesh>
        <mesh position={[-3.2, 1.4, -1.2]} receiveShadow rotation={[0, 0.4, 0]}>
          <boxGeometry args={[0.5, 3.4, 6]} />
          <meshStandardMaterial color="#665b4f" />
        </mesh>
        <mesh position={[3.2, 1.4, -1.2]} receiveShadow rotation={[0, -0.4, 0]}>
          <boxGeometry args={[0.5, 3.4, 6]} />
          <meshStandardMaterial color="#665b4f" />
        </mesh>
        <mesh position={[0, 0.4, -5.6]} castShadow>
          <boxGeometry args={[2.6, 0.8, 1.4]} />
          <meshStandardMaterial color="#a98355" />
        </mesh>
        <mesh position={[-1.4, 0.35, -4.7]} castShadow>
          <boxGeometry args={[1.4, 0.7, 1.4]} />
          <meshStandardMaterial color="#8c6a4a" />
        </mesh>
        {[-0.6, -0.18, 0.24].map((offset) => (
          <mesh
            key={offset}
            position={[0.8 + offset, 0.28, -4.3 + offset * 0.16]}
            rotation={[0, 0, 0.2]}
            castShadow
          >
            <capsuleGeometry args={[0.14, 0.42, 4, 10]} />
            <meshStandardMaterial color="#dfd08c" />
          </mesh>
        ))}
      </>
    );
  }

  const clueInteractables = interactables.filter((item) => item.interactionType === "clue");
  const trackInteractables = interactables.filter((item) => item.interactionType === "track");
  const hideouts = interactables.filter((item) => item.interactionType === "hideout");
  const hideoutById = (hideoutId: string) => hideouts.find((item) => item.hideoutId === hideoutId);
  const returnGate = interactables.find(
    (item) => item.interactionType === "travel" && item.destinationSceneId === "overworld",
  );
  const teaserById = (interactableId: string) =>
    interactables.find((item) => item.id === interactableId && item.interactionType === "teaser");
  const gatePosition: [number, number, number] = [
    returnGate?.position.x ?? 0,
    0,
    returnGate?.position.z ?? scene.bounds.maxZ - 0.62,
  ];
  const welcomeSignLabel = getWelcomeSignLabel(scene);
  const welcomeSignPosition = getWelcomeSignPosition(scene, gatePosition);

  if (scene.sceneId === "tulpanfarmen-farm") {
    const fountainFun = teaserById("tulip-fountain-fun");
    const benchFun = teaserById("tulip-bench-fun");
    const sommarskugganFun = teaserById("tulip-sommarskuggan-fun");

    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <mesh position={[0, 0.03, 3.8]} receiveShadow>
          <boxGeometry args={[7.8, 0.09, 10.4]} />
          <meshStandardMaterial color="#d9c49d" />
        </mesh>
        <mesh position={[0, 0.04, -2.9]} receiveShadow>
          <boxGeometry args={[3.1, 0.08, 11.8]} />
          <meshStandardMaterial color="#d5bd90" />
        </mesh>
        <mesh position={[0, 0.05, -7.8]} receiveShadow>
          <boxGeometry args={[8.4, 0.08, 2.2]} />
          <meshStandardMaterial color="#dcca9c" />
        </mesh>
        <group
          position={[0, 0, -1.4]}
          onClick={(event) => handleStructureClick(fountainFun, event)}
        >
          <mesh position={[0, 0.18, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[1.55, 1.8, 0.18, 26]} />
            <meshStandardMaterial color="#efe4c8" />
          </mesh>
          <mesh position={[0, 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.92, 1.08, 0.52, 22]} />
            <meshStandardMaterial color="#7fb1c7" />
          </mesh>
          <mesh position={[0, 0.88, 0]} castShadow>
            <torusGeometry args={[1.08, 0.08, 10, 26]} />
            <meshStandardMaterial color="#f6f0df" />
          </mesh>
          {[
            [-0.26, 0.58, 0.12],
            [0.12, 0.57, -0.18],
            [0.28, 0.55, 0.18],
          ].map((position, index) => (
            <mesh
              key={`fountain-coin-${index}`}
              position={position as [number, number, number]}
              castShadow
            >
              <cylinderGeometry args={[0.07, 0.07, 0.02, 14]} />
              <meshStandardMaterial color="#d5b85b" />
            </mesh>
          ))}
          {[0, 1, 2].map((stream) => (
            <mesh
              key={`fountain-stream-${stream}`}
              position={[
                Math.sin(stream * 2.1) * 0.18,
                1.02 + stream * 0.16,
                Math.cos(stream * 1.7) * 0.16,
              ]}
              castShadow
            >
              <sphereGeometry args={[0.12 - stream * 0.02, 12, 12]} />
              <meshStandardMaterial color="#dff4fb" transparent opacity={0.7 - stream * 0.12} />
            </mesh>
          ))}
        </group>
        <GardenHouse position={[0, 0, -9.05]} scale={1.1} />
        <TulipField
          position={[-5.35, 0, 4.6]}
          width={6.4}
          depth={4.5}
          rows={6}
          columns={10}
          colorOffset={0}
        />
        <TulipField
          position={[5.35, 0, 4.6]}
          width={6.4}
          depth={4.5}
          rows={6}
          columns={10}
          colorOffset={2}
        />
        <TulipField
          position={[-5.45, 0, -1.7]}
          width={7.4}
          depth={5.1}
          rows={7}
          columns={11}
          colorOffset={4}
        />
        <TulipField
          position={[5.45, 0, -1.7]}
          width={7.4}
          depth={5.1}
          rows={7}
          columns={11}
          colorOffset={6}
        />
        <TulipField
          position={[-5.2, 0, -8.15]}
          width={5.9}
          depth={3.4}
          rows={5}
          columns={9}
          colorOffset={1}
        />
        <TulipField
          position={[5.2, 0, -8.15]}
          width={5.9}
          depth={3.4}
          rows={5}
          columns={9}
          colorOffset={3}
        />
        {!tulipCuddleActive ? (
          <Sommarskuggan
            position={[-4.9, 0, -7.4]}
            rotationY={0.24}
            scale={5.2}
            onClick={(event) => handleStructureClick(sommarskugganFun, event)}
          />
        ) : null}
        <group position={[0, 0, 6.8]} onClick={(event) => handleStructureClick(benchFun, event)}>
          <mesh position={[0, 0.54, 0]} castShadow receiveShadow>
            <boxGeometry args={[2.25, 0.12, 0.34]} />
            <meshStandardMaterial color="#885b3f" />
          </mesh>
          <mesh position={[0, 0.86, -0.12]} castShadow receiveShadow>
            <boxGeometry args={[2.25, 0.12, 0.28]} />
            <meshStandardMaterial color="#98684a" />
          </mesh>
          {[-0.88, 0.88].map((x) => (
            <group key={`bench-side-${x}`} position={[x, 0.28, 0.02]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.12, 0.58, 0.12]} />
                <meshStandardMaterial color="#67452f" />
              </mesh>
              <mesh position={[0, 0, -0.18]} castShadow receiveShadow>
                <boxGeometry args={[0.12, 0.58, 0.12]} />
                <meshStandardMaterial color="#67452f" />
              </mesh>
            </group>
          ))}
          {[-1.6, 1.6].map((x) => (
            <group key={`photo-post-${x}`} position={[x, 1.24, -0.26]}>
              <mesh castShadow receiveShadow>
                <boxGeometry args={[0.18, 2.1, 0.18]} />
                <meshStandardMaterial color="#f3e8d0" />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 2.18, -0.26]} castShadow receiveShadow>
            <boxGeometry args={[3.38, 0.18, 0.18]} />
            <meshStandardMaterial color="#f3e8d0" />
          </mesh>
          <mesh position={[0, 2.16, -0.18]} castShadow receiveShadow rotation={[0, 0, 0.14]}>
            <boxGeometry args={[0.82, 0.16, 0.08]} />
            <meshStandardMaterial color="#d46f78" />
          </mesh>
        </group>
        {[-3.9, 3.9].map((x) => (
          <mesh key={`hedge-front-${x}`} position={[x, 0.24, 8.05]} castShadow receiveShadow>
            <boxGeometry args={[3.2, 0.34, 0.34]} />
            <meshStandardMaterial color="#6d994f" />
          </mesh>
        ))}
        {[-8.8, 8.8].map((x) => (
          <mesh key={`hedge-side-${x}`} position={[x, 0.24, -7.9]} castShadow receiveShadow>
            <boxGeometry args={[2.2, 0.34, 0.34]} />
            <meshStandardMaterial color="#6c964e" />
          </mesh>
        ))}
        <Tree position={[-12.3, 0, 9.2]} scale={0.94} />
        <Tree position={[12.4, 0, 9.05]} scale={0.94} />
        <Tree position={[-12.4, 0, -10.1]} scale={1.02} />
        <Tree position={[12.2, 0, -10.1]} scale={1.02} />
        <Tree position={[-11.2, 0, -0.1]} scale={0.8} />
        <Tree position={[11.2, 0, -0.1]} scale={0.8} />
      </>
    );
  }

  if (scene.farmCaseId === "kvallsviken") {
    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <PlowedField
          position={[-13.2, 0, -1.3]}
          width={7.2}
          depth={10.6}
          rowCount={10}
          rotationY={0.08}
          soilColor="#816246"
          furrowColor="#614734"
        />
        <MeadowPatch
          position={[12.7, 0, -0.4]}
          width={8.2}
          depth={11.8}
          rotationY={-0.04}
          groundColor="#7ea779"
          tuftColor="#5e8758"
        />
        <Tractor
          position={[12.8, 0, 8.7]}
          rotationY={-0.44}
          bodyColor="#c05938"
          rimColor="#f0e3d2"
        />
        <HayBaleCluster position={[-11.3, 0, 6.1]} rotationY={0.18} baleColor="#d4bc74" />
        <MeadowPatch
          position={[9.4, 0, 5.4]}
          width={3.8}
          depth={3.4}
          rotationY={0.08}
          groundColor="#7ea275"
          tuftColor="#5d8356"
        />
        <mesh
          position={[0, DECORATIVE_WATER_Y, -2.4]}
          rotation={[-Math.PI / 2, 0, 0]}
          receiveShadow
        >
          <planeGeometry args={[24, 8]} />
          <meshStandardMaterial color="#5d8fae" transparent opacity={0.88} />
        </mesh>
        <mesh position={[0, 0.08, 2]} receiveShadow>
          <boxGeometry args={[4.8, 0.16, 13]} />
          <meshStandardMaterial color="#c4a277" />
        </mesh>
        <mesh position={[-8, 0.18, -1]} receiveShadow>
          <boxGeometry args={[2.2, 0.2, 10]} />
          <meshStandardMaterial color="#9b7d5b" />
        </mesh>
        <group
          position={[-8, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("kva-boat-hall"), event)}
        >
          <Barn position={[0, 0, 0]} color="#6b8190" roofColor="#465660" scale={0.86} />
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("kva-boat-hall"))}
            position={[0, 2.65, 0]}
            className="world-chip"
          >
            Bathallen
          </WorldHtmlLabel>
        </group>
        <group
          position={[8, 0, -6]}
          onClick={(event) => handleStructureClick(hideoutById("kva-net-shed"), event)}
        >
          <Barn position={[0, 0, 0]} color="#8e755d" roofColor="#554439" scale={0.74} />
          {[
            [-0.3, 1.2, 1.15],
            [0.2, 0.8, 1.08],
            [0.42, 1.44, 1.02],
          ].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <torusGeometry args={[0.22 + index * 0.03, 0.03, 8, 18]} />
              <meshStandardMaterial color="#6d8ea1" />
            </mesh>
          ))}
        </group>
        <group
          position={[2, 0, -9]}
          onClick={(event) => handleStructureClick(hideoutById("kva-kelp-cellar"), event)}
        >
          <mesh position={[0, 0.34, 0]} castShadow>
            <boxGeometry args={[2.5, 0.68, 1.8]} />
            <meshStandardMaterial color="#617161" />
          </mesh>
          <mesh position={[0, 0.82, 0]} castShadow rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[1.85, 1.02, 4]} />
            <meshStandardMaterial color="#435248" />
          </mesh>
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("kva-kelp-cellar"))}
            position={[0, 2.25, 0]}
            className="world-chip"
          >
            Tangkallaren
          </WorldHtmlLabel>
        </group>
        <group
          position={[10, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("kva-dance-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#b97a52" roofColor="#653d31" scale={0.9} />
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("kva-dance-barn"))}
            position={[0, 2.72, 0]}
            className="world-chip"
          >
            Dansladan
          </WorldHtmlLabel>
        </group>
        <Tree position={[-10.4, 0, 6.8]} scale={0.85} />
        <Tree position={[10.5, 0, 6.2]} scale={0.82} />
        <Tree position={[4.6, 0, 7.8]} scale={0.74} />
        {clueInteractables.map((interactable) => (
          <ClueProp
            key={interactable.id}
            interactable={interactable}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
        {trackInteractables.map((interactable) => (
          <TrackProp
            key={interactable.id}
            interactable={interactable}
            magnifierEnabled={magnifierEnabled}
            discovered={discoveredInteractableIds.includes(interactable.id)}
            hideBeacon={hideGenericLabels}
            showBeaconLabel={shouldShowTrackBeaconLabel(
              interactable.id,
              discoveredInteractableIds,
              focusedInteractableId,
              nearbyInteractableId,
            )}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
      </>
    );
  }

  if (scene.farmCaseId === "granbacka") {
    return (
      <>
        <PerimeterFence
          bounds={scene.bounds}
          gatePosition={gatePosition}
          sceneId={scene.sceneId}
          onGateClick={(event) => handleStructureClick(returnGate, event)}
        />
        <WelcomeSign
          position={welcomeSignPosition}
          label={welcomeSignLabel}
          sceneId={scene.sceneId}
          hideLabel={hideStaticLabels}
        />
        <PlowedField
          position={[-13.1, 0, 0.4]}
          width={7.4}
          depth={10.8}
          rowCount={10}
          rotationY={0.1}
          soilColor="#7f603f"
          furrowColor="#5d422b"
        />
        <MeadowPatch
          position={[12.6, 0, -0.1]}
          width={8}
          depth={11.6}
          rotationY={-0.06}
          groundColor="#93c56c"
          tuftColor="#709b50"
        />
        <Tractor
          position={[12.7, 0, 8.5]}
          rotationY={-0.54}
          bodyColor="#ca573d"
          rimColor="#eee4d2"
        />
        <HayBaleCluster position={[-10.8, 0, 6.3]} rotationY={0.24} baleColor="#ceb56c" />
        <MeadowPatch
          position={[8.8, 0, 5.3]}
          width={3.6}
          depth={3.2}
          rotationY={-0.1}
          groundColor="#8ebb70"
          tuftColor="#6e9954"
        />
        <Tree position={[-10.4, 0, 7.4]} scale={1.22} />
        <Tree position={[-7.8, 0, 8.3]} scale={0.96} />
        <Tree position={[9.6, 0, 7.2]} scale={1.08} />
        <Tree position={[10.6, 0, 3.4]} scale={0.92} />
        <Tree position={[-10.6, 0, 0.8]} scale={1.12} />
        <Tree position={[4.6, 0, -10.4]} scale={0.88} />
        <Tree position={[-11, 0, -6.2]} scale={0.98} />
        <Tree position={[-4.2, 0, -10.8]} scale={0.82} />
        <Tree position={[8.5, 0, -10.7]} scale={0.8} />
        <Tree position={[11.1, 0, -2.8]} scale={0.86} />
        <group
          position={[-8, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("gra-feed-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#9d7552" roofColor="#5c4637" scale={0.82} />
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("gra-feed-barn"))}
            position={[0, 2.62, 0]}
            className="world-chip"
          >
            Foderboden
          </WorldHtmlLabel>
        </group>
        <group
          position={[2, 0, -9]}
          onClick={(event) => handleStructureClick(hideoutById("gra-bastu-barn"), event)}
        >
          <Barn position={[0, 0, 0]} color="#8c6446" roofColor="#4a362b" scale={0.84} />
          {[
            [-0.24, 2.7, 0.1],
            [0.1, 3, -0.08],
            [0.34, 3.3, 0],
          ].map((p, index) => (
            <mesh key={index} position={p as [number, number, number]} castShadow>
              <sphereGeometry args={[0.15 + index * 0.03, 12, 12]} />
              <meshStandardMaterial color="#dde4de" transparent opacity={0.78 - index * 0.1} />
            </mesh>
          ))}
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("gra-bastu-barn"))}
            position={[0, 2.68, 0]}
            className="world-chip"
          >
            Bastulagarden
          </WorldHtmlLabel>
        </group>
        <group
          position={[8, 0, -6]}
          onClick={(event) => handleStructureClick(hideoutById("gra-log-stack"), event)}
        >
          {[
            [-0.38, 0.28, 0],
            [0, 0.28, 0.18],
            [0.36, 0.28, -0.12],
            [-0.2, 0.56, -0.2],
            [0.22, 0.56, 0.04],
          ].map((p, index) => (
            <mesh
              key={index}
              position={p as [number, number, number]}
              rotation={[0, 0, 1.57]}
              castShadow
            >
              <cylinderGeometry args={[0.16, 0.16, 1.34, 10]} />
              <meshStandardMaterial color="#7b5e42" />
            </mesh>
          ))}
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("gra-log-stack"))}
            position={[0, 1.92, 0]}
            className="world-chip"
          >
            Vedskjulet
          </WorldHtmlLabel>
        </group>
        <group
          position={[10, 0, -8]}
          onClick={(event) => handleStructureClick(hideoutById("gra-hay-loft"), event)}
        >
          <Barn position={[0, 0, 0]} color="#b8925a" roofColor="#6b5137" scale={0.88} />
          <mesh position={[0, 1.18, 1.14]} castShadow>
            <boxGeometry args={[1.1, 1.2, 0.08]} />
            <meshStandardMaterial color="#694c38" />
          </mesh>
          <WorldHtmlLabel
            hidden={shouldHideStaticLabel(hideoutById("gra-hay-loft"))}
            position={[0, 2.72, 0]}
            className="world-chip"
          >
            Holoftet
          </WorldHtmlLabel>
        </group>
        {clueInteractables.map((interactable) => (
          <ClueProp
            key={interactable.id}
            interactable={interactable}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
        {trackInteractables.map((interactable) => (
          <TrackProp
            key={interactable.id}
            interactable={interactable}
            magnifierEnabled={magnifierEnabled}
            discovered={discoveredInteractableIds.includes(interactable.id)}
            hideBeacon={hideGenericLabels}
            showBeaconLabel={shouldShowTrackBeaconLabel(
              interactable.id,
              discoveredInteractableIds,
              focusedInteractableId,
              nearbyInteractableId,
            )}
            onClick={(event) => {
              event.stopPropagation();
              onInteractableClick(interactable);
            }}
          />
        ))}
      </>
    );
  }

  return (
    <>
      <PerimeterFence
        bounds={scene.bounds}
        gatePosition={gatePosition}
        sceneId={scene.sceneId}
        onGateClick={(event) => handleStructureClick(returnGate, event)}
      />
      <WelcomeSign
        position={welcomeSignPosition}
        label={welcomeSignLabel}
        sceneId={scene.sceneId}
        hideLabel={hideStaticLabels}
      />
      <PlowedField
        position={[-13.4, 0, -0.7]}
        width={7.6}
        depth={12.8}
        rowCount={12}
        rotationY={0.12}
        soilColor="#8b633e"
        furrowColor="#6a472b"
      />
      <MeadowPatch
        position={[12.8, 0, -0.2]}
        width={7.8}
        depth={11.8}
        rotationY={-0.06}
        groundColor="#98c771"
        tuftColor="#76a651"
      />
      <Tractor position={[12.8, 0, 8.6]} rotationY={-0.52} bodyColor="#d25c40" rimColor="#f0e7d4" />
      <HayBaleCluster position={[-11.4, 0, 6.2]} rotationY={0.16} baleColor="#d8c074" />
      <MeadowPatch
        position={[9.2, 0, 5.2]}
        width={4}
        depth={3.6}
        rotationY={-0.06}
        groundColor="#95c36c"
        tuftColor="#739f4e"
      />
      <Barn
        position={[-8.9, 0, -8]}
        color="#cf5d46"
        roofColor="#7b3326"
        onClick={(event) => handleStructureClick(hideoutById("sol-red-barn"), event)}
      />
      <Barn
        position={[7, 0, -6]}
        color="#c8a173"
        roofColor="#4f3b2f"
        scale={0.8}
        onClick={(event) => handleStructureClick(hideoutById("sol-tool-shed"), event)}
      />
      <Barn
        position={[10, 0, -8]}
        color="#9b7356"
        roofColor="#6c6f7d"
        scale={0.75}
        onClick={(event) => handleStructureClick(hideoutById("sol-rain-shelter"), event)}
      />
      <group
        position={[1, 0, -9]}
        onClick={(event) => handleStructureClick(hideoutById("sol-cellar"), event)}
      >
        <mesh position={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[2.6, 0.6, 1.8]} />
          <meshStandardMaterial color="#657354" />
        </mesh>
        <mesh position={[0, 0.75, 0]} castShadow rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[1.9, 1.1, 4]} />
          <meshStandardMaterial color="#4a4035" />
        </mesh>
        <WorldHtmlLabel
          hidden={shouldHideStaticLabel(hideoutById("sol-cellar"))}
          position={[0, 2.3, 0]}
          className="world-chip"
        >
          Appelkallaren
        </WorldHtmlLabel>
      </group>
      {[
        [-2.35, 0.34, -4.9],
        [-1.7, 0.32, -4.55],
        [-1.1, 0.3, -5.1],
      ].map((position, index) => (
        <mesh key={index} position={position as [number, number, number]} castShadow>
          <cylinderGeometry args={[0.42, 0.42, 0.62, 14]} />
          <meshStandardMaterial color="#d8bf72" />
        </mesh>
      ))}
      <Tree position={[-10.5, 0, 5]} scale={1.3} />
      <Tree position={[-8.4, 0, 7.4]} />
      <Tree position={[9, 0, 5.4]} scale={1.1} />
      <Tree position={[10.4, 0, 2.2]} />
      <Tree position={[-1.5, 0, -8.5]} />
      <mesh position={[0, 0.06, 4]} receiveShadow>
        <boxGeometry args={[4.8, 0.12, 1.2]} />
        <meshStandardMaterial color="#cdb48b" />
      </mesh>
      {clueInteractables.map((interactable) => (
        <ClueProp
          key={interactable.id}
          interactable={interactable}
          onClick={(event) => {
            event.stopPropagation();
            onInteractableClick(interactable);
          }}
        />
      ))}
      {trackInteractables.map((interactable) => (
        <TrackProp
          key={interactable.id}
          interactable={interactable}
          magnifierEnabled={magnifierEnabled}
          discovered={discoveredInteractableIds.includes(interactable.id)}
          hideBeacon={hideGenericLabels}
          showBeaconLabel={shouldShowTrackBeaconLabel(
            interactable.id,
            discoveredInteractableIds,
            focusedInteractableId,
            nearbyInteractableId,
          )}
          onClick={(event) => {
            event.stopPropagation();
            onInteractableClick(interactable);
          }}
        />
      ))}
    </>
  );
}
