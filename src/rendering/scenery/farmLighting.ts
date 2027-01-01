import type { FarmhouseLayout } from "../../domain/world/farmhouse";
import type { Vector3Like } from "../../domain/model";
import type { CoordinateTuple, OpenWorldRenderView } from "../../domain/world/types";
import { landmarkGrounded, toWorldPoint } from "./terrain/visualSceneryGround";
import type { TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";

export type FarmLamp = {
  id: string;
  ground: CoordinateTuple;
  lamp: CoordinateTuple;
  yaw: number;
  kind: "wall" | "post";
};
export const MAX_ACTIVE_FARM_LIGHTS = 2;
const gap = (a: CoordinateTuple, b: CoordinateTuple) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** Decorative fixtures are a grounded render read-model only; no new world
 * placements, saves, reservations, road or collision ownership. */
export function farmLightingPlan(
  view: OpenWorldRenderView,
  house: FarmhouseLayout | undefined,
  coverage: TerrainVisualCoverage,
  version?: number,
): FarmLamp[] {
  const lamps: FarmLamp[] = [],
    anchors: CoordinateTuple[] = [];
  const terrain = view.plannedTerrain;
  if (!terrain) return lamps;
  const supports = (p: CoordinateTuple) => coverage.supports(p, version);
  function wall(id: string, origin: Vector3Like, yaw: number, x: number, y: number, z: number) {
    lamps.push({
      id,
      kind: "wall",
      yaw,
      ground: toWorldPoint([x, 0, z - 0.15], origin, yaw),
      lamp: toWorldPoint([x, y, z], origin, yaw),
    });
  }
  if (house) {
    anchors.push([house.origin.x, house.origin.y, house.origin.z]);
    for (const x of [-0.64, 0.64]) wall("home-porch-" + x, house.origin, house.yaw, x, 1.65, 1.6);
  }
  for (const farm of terrain.regionalFarms) {
    if (
      !(
        [
          [-2, 0, -1.55],
          [-2, 0, 1.55],
          [2, 0, -1.55],
          [2, 0, 1.55],
          [0, 0, 0],
        ] as const
      ).every((p) => supports(toWorldPoint(p, farm.position, farm.yaw)))
    )
      continue;
    anchors.push([farm.position.x, farm.position.y, farm.position.z]);
    for (const x of [-0.94, 0.94])
      wall(farm.id + "-door-" + x, farm.position, farm.yaw, x, 2.25, 1.7);
  }
  for (const region of view.regions) {
    anchors.push([region.origin.x, region.origin.y, region.origin.z]);
    for (const landmark of region.landmarks) {
      if (landmark.kind === "spruce" || !landmarkGrounded(coverage, region, landmark, version))
        continue;
      const [x, y, z] = toWorldPoint(landmark.position, region.origin, region.yaw);
      const s = landmark.scale;
      wall(
        landmark.id + "-door",
        { x, y, z },
        region.yaw ?? 0,
        (landmark.kind === "barn" ? 0.83 : 2.25) * s,
        (landmark.kind === "barn" ? 1.6 : 1.85) * s,
        (landmark.kind === "barn" ? 1.25 : 1.78) * s,
      );
    }
  }
  // Existing grade edges only. The lamp stands outside the road cell, never
  // in the travel lane, with a supported ground footprint and ample spacing.
  const roads = new Set(terrain.roadCells.map((c) => `${c.x},${c.z}`));
  const blockers = [...view.placementReservedBounds, ...(house ? [house.bounds] : [])];
  const blocked = (p: CoordinateTuple) =>
    blockers.some(
      (b) =>
        p[0] >= b.minX - 0.3 &&
        p[0] <= b.maxX + 0.3 &&
        p[2] >= b.minZ - 0.3 &&
        p[2] <= b.maxZ + 0.3,
    );
  for (const [k, anchor] of anchors.entries()) {
    let count = 0;
    const cells = terrain.roadCells
      .filter((c) => gap([c.x + 0.5, c.y, c.z + 0.5], anchor) < 20)
      .sort(
        (a, b) =>
          gap([a.x + 0.5, a.y, a.z + 0.5], anchor) - gap([b.x + 0.5, b.y, b.z + 0.5], anchor) ||
          a.x - b.x ||
          a.z - b.z,
      );
    for (const c of cells) {
      if (count >= 3) break;
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const ground = [c.x + 0.5 + dx * 0.88, c.y, c.z + 0.5 + dz * 0.88] as const;
        if (
          roads.has(`${c.x + dx},${c.z + dz}`) ||
          blocked(ground) ||
          lamps.some((l) => gap(l.ground, ground) < 4.5)
        )
          continue;
        if (terrain.trees.some((t) => gap(t.position, ground) < 1.2)) continue;
        if (
          ![
            [-0.13, -0.13],
            [-0.13, 0.13],
            [0.13, -0.13],
            [0.13, 0.13],
            [0, 0],
          ].every(([ox, oz]) => supports([ground[0] + ox, ground[1], ground[2] + oz]))
        )
          continue;
        lamps.push({
          id: `farm-path-${k}-${c.x}-${c.z}-${dx}-${dz}`,
          ground,
          kind: "post",
          yaw: 0,
          lamp: [ground[0], ground[1] + 1.65, ground[2]],
        });
        count++;
        break;
      }
    }
  }
  return lamps;
}

/** At most two nearby, shadowless real point lights; all other fixtures
 * still show luminous glass without paying per-light pixel shading. */
export function nearestFarmLights(lamps: readonly FarmLamp[], focus: Vector3Like): FarmLamp[] {
  return lamps
    .map((l) => ({
      l,
      d: Math.hypot(l.lamp[0] - focus.x, l.lamp[1] - focus.y, l.lamp[2] - focus.z),
    }))
    .filter((x) => x.d < 14)
    .sort((a, b) => a.d - b.d || a.l.id.localeCompare(b.l.id))
    .slice(0, MAX_ACTIVE_FARM_LIGHTS)
    .map((x) => x.l);
}
