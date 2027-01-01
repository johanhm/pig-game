import type { TerrainReader } from "../../domain/world/terrainCollision";
import type { TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";
import { placementGrounded, surfaceCellGrounded } from "./terrain/visualSceneryGround";
import { groundedFootpathCells } from "./groundedFootpaths";
import { memo, useEffect, useMemo, useState, type ComponentType } from "react";
import type { Vector3Like, WorldInteractable } from "../../domain/model";
import type {
  AssetManifestEntry,
  OpenWorldRenderView,
  WorldFootpath,
} from "../../domain/world/types";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import {
  DetailedAppleTreeBody,
  DetailedGreenhouseBody,
  DetailedChickenYardBody,
  DetailedAnimalHomeBody,
} from "./DetailedEnvironment";
import { cloneAssetInstance, propSceneCache } from "./assetSceneCache";
import {
  nativeYawCorrection,
  placementSeed,
  propModelUrl,
  selectPlacementRenders,
  type AssetLodLevel,
  type PlacementSelection,
} from "./worldAssetRegistry";
import type { Object3D } from "three";

/** An optional local procedural artwork facade. Registry marker placement still
 * owns exact position/stage/interaction identity. The artwork owns its geometry. */
export interface LiteralClueArtworkAdapter {
  readonly Component: ComponentType<{ targetId: string }>;
  readonly hasArtwork: (targetId: string) => boolean;
}

export interface WorldAssetPlacementsProps {
  readonly worldView: OpenWorldRenderView;
  readonly assets: readonly AssetManifestEntry[];
  readonly focusPosition: Vector3Like;
  readonly onInteractableClick: (item: WorldInteractable) => void;
  readonly clueArtwork?: LiteralClueArtworkAdapter;
  readonly requireGrounded?: boolean;
  readonly coverage?: TerrainVisualCoverage;
  readonly coverageVersion?: number;
}

function InspectionFallback() {
  // Retain a small, visible and clickable inspection anchor if a model is not
  // yet ready. This is purely visual, never a collider or evidence award.
  return (
    <mesh position={[0, 0.12, 0]}>
      <octahedronGeometry args={[0.15]} />
      <meshStandardMaterial color="#edc26f" emissive="#a66d21" emissiveIntensity={0.28} />
    </mesh>
  );
}

function PropBody({ selection }: { selection: PlacementSelection }) {
  const { placement, lod, interaction } = selection;
  // This component runs inside a mounted browser Canvas, not in the domain.
  const url = propModelUrl(lod.source, import.meta.env.BASE_URL, window.location.href);
  const overrides = placement.materialOverrides;
  const [loaded, setLoaded] = useState<{
    url: string;
    object: Object3D;
    overrides: typeof overrides;
  }>();
  useEffect(() => {
    let active = true;
    const lease = propSceneCache.acquire(url);
    let instance: ReturnType<typeof cloneAssetInstance> | undefined;
    lease.ready.then(
      (scene) => {
        if (!active) return;
        instance = cloneAssetInstance(scene, overrides, lod.level);
        setLoaded({ url, object: instance.object, overrides });
      },
      (error: unknown) => {
        if (active) console.error(`Prop asset could not be loaded: ${url}`, error);
      },
    );
    return () => {
      active = false;
      instance?.dispose();
      lease.release();
    };
  }, [url, lod.level, overrides]);
  if (loaded?.url === url && loaded.overrides === overrides)
    return <primitive object={loaded.object} dispose={null} />;
  return interaction ? <InspectionFallback /> : null;
}

function AssetBody({ selection }: { selection: PlacementSelection }) {
  const { asset, lod, placement } = selection;
  if (lod.sourceKind === "glb") return <PropBody selection={selection} />;
  if (asset.assetId.startsWith("building.animal-home-"))
    return <DetailedAnimalHomeBody assetId={asset.assetId} />;
  switch (asset.assetId) {
    case "nature.apple-tree":
      return <DetailedAppleTreeBody seed={placementSeed(placement.entityId)} lod={lod.level} />;
    case "building.chicken-yard":
      return <DetailedChickenYardBody />;
    case "building.greenhouse":
      return <DetailedGreenhouseBody lod={lod.level} />;
    default:
      // Known authored factories are registered explicitly. Never eval a
      // manifest's generator source string or import dynamically by user input.
      return null;
  }
}

const PlacementBody = memo(function PlacementBody({
  selection,
  onInteractableClick,
  clueArtwork,
}: {
  selection: PlacementSelection;
  onInteractableClick: (item: WorldInteractable) => void;
  clueArtwork?: LiteralClueArtworkAdapter;
}) {
  const { placement, asset, interaction, lod } = selection;
  const [x, y, z] = placement.pose.position;
  const targetId = interaction?.clueId;
  const literal =
    !!targetId && placement.entityId === `marker.${targetId}` && clueArtwork?.hasArtwork(targetId);
  const Literal = clueArtwork?.Component;
  const [sx, sy, sz] = literal ? [1, 1, 1] : placement.pose.scale;
  return (
    <group
      name={`world-placement:${placement.entityId}`}
      position={[x, y, z]}
      rotation={[0, placement.pose.yaw + (literal ? 0 : nativeYawCorrection(asset)), 0]}
      scale={[sx, sy, sz]}
      onClick={
        interaction
          ? (event) => {
              event.stopPropagation();
              onInteractableClick(interaction);
            }
          : undefined
      }
    >
      {literal && Literal && targetId ? (
        <Literal targetId={targetId} />
      ) : (
        <AssetBody selection={selection} />
      )}
      {placement.displayLabel && lod.level === "high" ? (
        <WorldHtmlLabel position={[0, asset.localBounds.max[1] + 0.25, 0]} className="world-chip">
          {placement.displayLabel}
        </WorldHtmlLabel>
      ) : null}
    </group>
  );
});

/** Render only active registry-owned placements. Legacy bridge visuals remain
 * under their original region group. No geometry here creates collision shapes. */
export function WorldAssetPlacements({
  worldView,
  assets,
  focusPosition,
  onInteractableClick,
  clueArtwork,
  requireGrounded = false,
  coverage,
  coverageVersion,
}: WorldAssetPlacementsProps) {
  const [previous, setPrevious] = useState<ReadonlyMap<string, AssetLodLevel>>(() => new Map());
  const renders = useMemo(
    () => selectPlacementRenders(worldView, assets, focusPosition, previous),
    [worldView, assets, focusPosition, previous],
  );
  useEffect(() => {
    const next = new Map(renders.map(({ placement, lod }) => [placement.entityId, lod.level]));
    setPrevious((old) =>
      old.size === next.size && [...next].every(([id, level]) => old.get(id) === level)
        ? old
        : next,
    );
  }, [renders]);
  const groundedRenders = useMemo(
    () =>
      requireGrounded
        ? coverage
          ? renders.filter((selection) =>
              placementGrounded(
                coverage,
                worldView,
                selection.placement,
                selection.asset,
                coverageVersion,
              ),
            )
          : []
        : renders,
    [requireGrounded, coverage, coverageVersion, renders, worldView],
  );
  return (
    <group name="world-registry-placements">
      {groundedRenders.map((selection) => (
        <PlacementBody
          key={selection.placement.entityId}
          selection={selection}
          onInteractableClick={onInteractableClick}
          clueArtwork={clueArtwork}
        />
      ))}
    </group>
  );
}

/** Authored walking surfaces, never roads and never new navigation edges. */
export const WorldAssetFootpaths = memo(function WorldAssetFootpaths({
  footpaths,
  terrainRead,
  roadCells,
  requireGrounded = false,
  coverage,
  coverageVersion,
}: {
  footpaths: readonly WorldFootpath[];
  terrainRead?: TerrainReader;
  roadCells?: readonly { x: number; z: number }[];
  requireGrounded?: boolean;
  coverage?: TerrainVisualCoverage;
  coverageVersion?: number;
}) {
  const grounded = useMemo(() => {
    if (requireGrounded && (!terrainRead || !coverage)) return [];
    if (!terrainRead) return null;
    const cells = groundedFootpathCells(footpaths, terrainRead, roadCells ?? []);
    return coverage
      ? cells.filter((c) => surfaceCellGrounded(coverage, c.x, c.y, c.z, coverageVersion))
      : cells;
  }, [footpaths, terrainRead, roadCells, requireGrounded, coverage, coverageVersion]);
  const buffers = useMemo(() => {
    if (!grounded) return null;
    const position: number[] = [],
      color: number[] = [];
    for (const c of grounded) {
      const y = c.y + 0.019,
        shade = c.surface === "gravel" ? [0.63, 0.51, 0.36] : [0.48, 0.36, 0.25];
      for (const v of [
        [c.x, y, c.z],
        [c.x, y, c.z + 1],
        [c.x + 1, y, c.z + 1],
        [c.x, y, c.z],
        [c.x + 1, y, c.z + 1],
        [c.x + 1, y, c.z],
      ]) {
        position.push(...v);
        color.push(...shade);
      }
    }
    const normals = new Float32Array(position.length);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    return { position: new Float32Array(position), color: new Float32Array(color), normals };
  }, [grounded]);
  if (buffers && !buffers.position.length) return null;
  if (buffers)
    return (
      <mesh name="actual-grounded-footpaths" receiveShadow>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[buffers.position, 3]} />
          <bufferAttribute attach="attributes-normal" args={[buffers.normals, 3]} />
          <bufferAttribute attach="attributes-color" args={[buffers.color, 3]} />
        </bufferGeometry>
        <meshStandardMaterial vertexColors roughness={0.96} />
      </mesh>
    );
  return (
    <group name="authored-world-footpaths">
      {footpaths.map(({ id, start, end, width, surface }) => {
        const dx = end.x - start.x,
          dz = end.z - start.z;
        const length = Math.hypot(dx, dz);
        if (length <= 0) return null;
        return (
          <mesh
            key={id}
            position={[(start.x + end.x) / 2, (start.y + end.y) / 2 + 0.015, (start.z + end.z) / 2]}
            rotation={[0, Math.atan2(dx, dz), 0]}
            receiveShadow
          >
            <boxGeometry args={[width, 0.02, length + width * 0.15]} />
            <meshStandardMaterial
              roughness={1}
              color={surface === "gravel" ? "#c9b797" : "#b09975"}
            />
          </mesh>
        );
      })}
    </group>
  );
});
