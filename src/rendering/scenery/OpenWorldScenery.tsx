import type { TerrainReader } from "../../domain/world/terrainCollision";
import {
  memo,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentProps,
} from "react";
import type {
  AssetManifestEntry,
  OpenWorldRenderView,
  WorldLandmark,
} from "../../domain/world/types";
import type { TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";
import {
  landmarkGrounded,
  regionGrounded,
  noCoverageSubscription,
  noCoverageSnapshot,
} from "./terrain/visualSceneryGround";
import { WorldAssetPlacements, WorldAssetFootpaths } from "./WorldAssetPlacements";
import { DetectiveClueArtwork, hasLiteralClueArtwork } from "./clueArtwork/DetectiveClueArtwork";
import { PlannedTerrainScenery } from "./PlannedTerrainScenery";
import { WorldSceneGeometry } from "./WorldSceneGeometry";
import {
  canonicalInteraction,
  updateRegionLevels,
  worldToLocal,
  buildWorldRoadScenery,
} from "./worldStreaming";

type SceneryProps = ComponentProps<typeof WorldSceneGeometry>;

export interface OpenWorldSceneryProps extends Omit<
  SceneryProps,
  "scene" | "interactables" | "excludedSceneryBounds"
> {
  worldView: OpenWorldRenderView;
  terrainVisualSupport?: TerrainVisualCoverage;
  assets: readonly AssetManifestEntry[];
  terrainRead?: TerrainReader;
}

const FarRegionLandmarks = memo(function FarRegionLandmarks({
  landmarks,
}: {
  landmarks: readonly WorldLandmark[];
}) {
  return (
    <>
      {landmarks.map((landmark) => (
        <group
          key={landmark.id}
          position={[landmark.position[0], landmark.position[1], landmark.position[2]]}
          scale={landmark.scale}
        >
          {landmark.kind === "spruce" ? (
            <>
              <mesh position={[0, 0.9, 0]}>
                <cylinderGeometry args={[0.13, 0.2, 1.8, 6]} />
                <meshStandardMaterial color="#795037" roughness={1} />
              </mesh>
              <mesh position={[0, 2.04, 0]}>
                <coneGeometry args={[1.05, 2.95, 9]} />
                <meshStandardMaterial color={landmark.color ?? "#386345"} roughness={1} />
              </mesh>
            </>
          ) : landmark.kind === "barn" ? (
            <>
              <mesh position={[0, 1.1, 0]}>
                <boxGeometry args={[2.8, 2.2, 2.2]} />
                <meshStandardMaterial color={landmark.color ?? "#ab5f41"} />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[side * 0.775, 2.71, 0]} rotation={[0, 0, -side * 0.6]}>
                  <boxGeometry args={[1.88, 0.11, 2.42]} />
                  <meshStandardMaterial color={landmark.roofColor ?? "#6d3d30"} />
                </mesh>
              ))}
            </>
          ) : (
            <>
              <mesh position={[0, 1.72, 0]}>
                <boxGeometry args={[5.9, 3.2, 3.2]} />
                <meshStandardMaterial color={landmark.color ?? "#f5f0e5"} />
              </mesh>
              {[-1, 1].map((side) => (
                <mesh key={side} position={[0, 3.56, side * 0.895]} rotation={[side * 0.34, 0, 0]}>
                  <boxGeometry args={[5.3, 0.15, 1.9]} />
                  <meshStandardMaterial color={landmark.roofColor ?? "#b94b49"} />
                </mesh>
              ))}
            </>
          )}
        </group>
      ))}
    </>
  );
});

export function OpenWorldScenery({
  worldView,
  assets,
  terrainRead,
  terrainVisualSupport,
  ...shared
}: OpenWorldSceneryProps) {
  const { worldScene, roadNavigationNodes, regions, reservedBounds, currentRegionId } = worldView;
  const requiresCoverage = worldView.plannedTerrain !== undefined;
  const coverage = requiresCoverage ? terrainVisualSupport : undefined;
  const coverageVersion = useSyncExternalStore(
    coverage?.subscribe ?? noCoverageSubscription,
    coverage?.getSnapshot ?? noCoverageSnapshot,
    noCoverageSnapshot,
  );
  const { focusPosition, onInteractableClick } = shared;
  const ownedIds = useMemo(
    () =>
      new Set(
        worldView.placements
          .filter((p) => p.renderOwnership !== "legacy-bridge")
          .map((p) => p.interactionId)
          .filter(Boolean),
      ),
    [worldView.placements],
  );
  const [levels, setLevels] = useState(() => updateRegionLevels(regions, focusPosition));
  useEffect(() => {
    setLevels((previous) => updateRegionLevels(regions, focusPosition, previous));
  }, [regions, focusPosition]);
  const worldById = useMemo(
    () => new Map(worldScene.interactables.map((item) => [item.id, item])),
    [worldScene.interactables],
  );
  const roadScene = useMemo(
    () => buildWorldRoadScenery(worldScene, roadNavigationNodes, regions),
    [worldScene, roadNavigationNodes, regions],
  );
  return (
    <>
      {worldView.plannedTerrain ? (
        <PlannedTerrainScenery
          worldView={worldView}
          onInteractableClick={onInteractableClick}
          coverage={coverage}
          coverageVersion={coverageVersion}
        />
      ) : (
        <WorldSceneGeometry
          {...shared}
          scene={roadScene}
          interactables={roadScene.interactables.filter((item) => !ownedIds.has(item.id))}
          excludedSceneryBounds={[...reservedBounds, ...worldView.placementReservedBounds]}
          magnifierEnabled={false}
        />
      )}
      <WorldAssetFootpaths
        footpaths={worldView.footpaths}
        terrainRead={terrainRead}
        roadCells={worldView.plannedTerrain?.roadCells}
        requireGrounded={requiresCoverage}
        coverage={coverage}
        coverageVersion={coverageVersion}
      />
      <WorldAssetPlacements
        worldView={worldView}
        assets={assets}
        focusPosition={focusPosition}
        onInteractableClick={onInteractableClick}
        clueArtwork={{ Component: DetectiveClueArtwork, hasArtwork: hasLiteralClueArtwork }}
        requireGrounded={requiresCoverage}
        coverage={coverage}
        coverageVersion={coverageVersion}
      />
      {regions.map((region) => {
        const level = levels[region.id] ?? "unloaded";
        if (level === "unloaded" || (requiresCoverage && !coverage)) return null;
        const detailed =
          level === "detail" && (!coverage || regionGrounded(coverage, region, coverageVersion));
        const drawDetails =
          detailed ||
          (!requiresCoverage && level === "silhouette" && region.landmarks.length === 0);
        const supportedLandmarks = coverage
          ? region.landmarks.filter((landmark) =>
              landmarkGrounded(coverage, region, landmark, coverageVersion),
            )
          : region.landmarks;
        if (!drawDetails && supportedLandmarks.length === 0) return null;
        return (
          <group
            key={region.id}
            position={[region.origin.x, region.origin.y, region.origin.z]}
            rotation={[0, region.yaw ?? 0, 0]}
          >
            {!drawDetails ? (
              <FarRegionLandmarks landmarks={supportedLandmarks} />
            ) : (
              <WorldSceneGeometry
                {...shared}
                scene={region.localScene}
                interactables={region.localScene.interactables.filter(
                  (item) => !ownedIds.has(item.id),
                )}
                focusPosition={worldToLocal(focusPosition, region.origin, region.yaw)}
                hideStaticLabels={level === "silhouette" || shared.hideStaticLabels}
                hideGenericLabels={level === "silhouette" || shared.hideGenericLabels}
                magnifierEnabled={
                  detailed && region.id === currentRegionId && shared.magnifierEnabled
                }
                tulipCuddleActive={
                  detailed && region.id === "tulpanfarmen" && shared.tulipCuddleActive
                }
                onInteractableClick={(local) => {
                  if (!detailed) return;
                  const canonical = canonicalInteraction(local, worldById);
                  if (canonical) onInteractableClick(canonical);
                }}
              />
            )}
          </group>
        );
      })}
    </>
  );
}
