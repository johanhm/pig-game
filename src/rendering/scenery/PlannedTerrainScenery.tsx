import { memo, useMemo } from "react";
import type {
  OpenWorldRenderView,
  PlannedTerrainScenery as PlannedTerrainData,
} from "../../domain/world/types";
import type { WorldInteractable } from "../../domain/model";
import { Tree } from "./Nature";
import type { TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";
import { surfaceCellGrounded, toWorldPoint } from "./terrain/visualSceneryGround";
import { trafficRoads, trafficSurface } from "../shared/roadTraffic";
import { Barn } from "./Buildings";

function roadPositions(cells: PlannedTerrainData["roadCells"]): Float32Array {
  const result = new Float32Array(cells.length * 18);
  let index = 0;
  for (const { x, y, z } of cells) {
    const h = y + 0.018;
    // Exact 1m grade-cell tops; the current terrain sampler decides whether
    // support still exists. Do not drape a false flat or sloping road through air.
    for (const p of [
      [x, h, z],
      [x, h, z + 1],
      [x + 1, h, z + 1],
      [x, h, z],
      [x + 1, h, z + 1],
      [x + 1, h, z],
    ])
      for (const value of p) result[index++] = value;
  }
  return result;
}
const GradedRoadSurface = memo(function GradedRoadSurface({
  cells,
}: {
  cells: PlannedTerrainData["roadCells"];
}) {
  const attributes = useMemo(() => {
    const position = roadPositions(cells),
      normal = new Float32Array(position.length),
      color = new Float32Array(position.length);
    // Small deterministic gravel variation, on the same real grade cells.
    for (let i = 0; i < cells.length; i++) {
      const { x, z } = cells[i];
      const h = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0;
      const tone = 0.93 + (h % 17) / 100;
      for (let j = 0; j < 6; j++)
        color.set([0.58 * tone, 0.42 * tone, 0.24 * tone], i * 18 + j * 3);
    }
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
    return { position, normal, color };
  }, [cells]);
  if (!cells.length) return null;
  return (
    <mesh name="actual-graded-road-cells" receiveShadow>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[attributes.position, 3]} />
        <bufferAttribute attach="attributes-normal" args={[attributes.normal, 3]} />
        <bufferAttribute attach="attributes-color" args={[attributes.color, 3]} />
      </bufferGeometry>
      <meshStandardMaterial vertexColors roughness={0.96} />
    </mesh>
  );
});

/** Generated worldscape is only a grounded read model: no legacy grid, no
 * fictitious procedural mini-farm coordinates, no flat world ground plane. */
export function PlannedTerrainScenery({
  worldView,
  onInteractableClick,
  coverage,
  coverageVersion,
}: {
  worldView: OpenWorldRenderView;
  onInteractableClick: (item: WorldInteractable) => void;
  coverage?: TerrainVisualCoverage;
  coverageVersion?: number;
}) {
  const terrain = worldView.plannedTerrain;
  const roadCells = useMemo(
    () =>
      coverage && terrain
        ? terrain.roadCells.filter(({ x, y, z }) =>
            surfaceCellGrounded(coverage, x, y, z, coverageVersion),
          )
        : [],
    [terrain, coverage, coverageVersion],
  );
  const markings = useMemo(() => {
    const plan = trafficRoads(worldView.roadNavigationNodes, terrain?.roadCells ?? []);
    const vertices: number[] = [];
    if (!coverage) return new Float32Array();
    for (const road of plan.roads) {
      // Small center dashes on existing road tops, not a second fake road plane.
      for (let d = 1; d < road.span; d += 3) {
        const x = road.a.x + road.ux * d,
          z = road.a.z + road.uz * d;
        const y = trafficSurface(plan.heights, x, z);
        if (y === undefined || !coverage.supports([x, y, z], coverageVersion)) continue;
        const points = [
          [-0.33, -0.065],
          [-0.33, 0.065],
          [0.33, 0.065],
          [-0.33, -0.065],
          [0.33, 0.065],
          [0.33, -0.065],
        ].map(
          ([f, s]) =>
            [x + road.ux * f + road.uz * s, y + 0.03, z + road.uz * f - road.ux * s] as const,
        );
        if (
          !points.every(
            ([x, , z]) =>
              trafficSurface(plan.heights, x, z) === y &&
              coverage.supports([x, y, z], coverageVersion),
          )
        )
          continue;
        for (const p of points) vertices.push(...p);
      }
    }
    return new Float32Array(vertices);
  }, [worldView.roadNavigationNodes, terrain, coverage, coverageVersion]);
  if (!terrain || !coverage) return null;
  const hubSupported = [
    [0, 0, 0],
    [-1.95, 0, 0],
    [1.95, 0, 0],
    [0, 0, -1.95],
    [0, 0, 1.95],
  ].every(([x, y, z]) =>
    coverage.supports(toWorldPoint([x, y, z], terrain.hubOrigin, terrain.hubYaw), coverageVersion),
  );
  const map = new Map(worldView.worldScene.interactables.map((i) => [i.id, i]));
  return (
    <group name="planned-mountain-world-scenery">
      <GradedRoadSurface cells={roadCells} />
      {markings.length > 0 && (
        <mesh name="main-road-centre-dashes">
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[markings, 3]} />
          </bufferGeometry>
          <meshBasicMaterial color="#f4e4ae" side={2} />
        </mesh>
      )}
      {hubSupported ? (
        <group
          position={[terrain.hubOrigin.x, terrain.hubOrigin.y, terrain.hubOrigin.z]}
          rotation={[0, terrain.hubYaw, 0]}
        >
          <mesh position={[0, 0.055, 0]} receiveShadow>
            <cylinderGeometry args={[2, 2.28, 0.08, 24]} />
            <meshStandardMaterial color="#c7ab7c" />
          </mesh>
          <mesh position={[0, 0.09, 0]} receiveShadow>
            <torusGeometry args={[1.26, 0.12, 10, 22]} />
            <meshStandardMaterial color="#f2ddb3" />
          </mesh>
        </group>
      ) : null}
      {terrain.trees
        .filter((t) => coverage.supports(t.position, coverageVersion))
        .map((t) => (
          <Tree key={t.id} position={[...t.position]} scale={t.scale} />
        ))}
      {terrain.regionalFarms
        .filter((f) =>
          [
            [0, 0, 0],
            [-2, 0, -1.55],
            [-2, 0, 1.55],
            [2, 0, -1.55],
            [2, 0, 1.55],
          ].every(([x, y, z]) =>
            coverage.supports(toWorldPoint([x, y, z], f.position, f.yaw), coverageVersion),
          ),
        )
        .map((f) => (
          <group
            key={f.id}
            position={[f.position.x, f.position.y, f.position.z]}
            rotation={[0, f.yaw, 0]}
            onClick={(event) => {
              event.stopPropagation();
              const item = map.get(f.id);
              if (item) onInteractableClick(item);
            }}
          >
            <Barn position={[0, 0, 0]} color="#bd604b" roofColor="#5c3a30" scale={1.4} />
          </group>
        ))}
    </group>
  );
}
