import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { environmentAssets } from "../content/world/environmentAssets";
import type { AssetManifest } from "../domain/world/types";
import { airplaneTerrain } from "./airplaneWorld";
import { defaultGameState } from "./progression";
import {
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
  canReachPlannedInteraction,
} from "./plannedOpenWorldView";
import {
  airplaneFootprint,
  airplaneInteractionId,
  advanceAirplane,
  boardAirplane,
} from "../domain/airplane/flight";
const assets = [
  ...(JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest)
    .entries,
  ...environmentAssets,
];
it.each([12345, 20894, 77])(
  "uses a real graded existing grass strip and keeps world identity for seed %s",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates);
    const identity = bound.authority.identity;
    const spawn = resolvePlannedInitialPose(bound.plan!);
    const world = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    const plane = world.view.airplane!;
    const interaction = world.scene.interactables.find((x) => x.id === airplaneInteractionId)!;
    expect(interaction.position).toEqual(plane.parking.exitPosition);
    expect(
      canReachPlannedInteraction(
        bound.authority.sampleBase,
        plane.parking.exitPosition,
        interaction,
      ),
    ).toBe(true);
    const terrain = airplaneTerrain(
      bound.authority,
      bound.authority.sampleBase,
      world.view,
      assets,
    );
    expect(terrain.groundAt(plane.parking.position, plane.parking.yaw)).toBe(
      plane.parking.position.y,
    );
    const exit = plane.parking.exitPosition,
      footprint = airplaneFootprint(plane.parking.position, plane.parking.yaw);
    // Pick an exit headroom cell beyond the fuselage footprint, so its
    // rejection specifically tests standing space and not the aircraft hull.
    const exitCells: (readonly [number, number, number])[] = [];
    for (let x = Math.floor(exit.x - 0.25); x < Math.ceil(exit.x + 0.25); x++)
      for (let z = Math.floor(exit.z - 0.25); z < Math.ceil(exit.z + 0.25); z++)
        if (
          x < Math.floor(footprint.minX) ||
          x >= Math.ceil(footprint.maxX) ||
          z < Math.floor(footprint.minZ) ||
          z >= Math.ceil(footprint.maxZ)
        )
          exitCells.push([x, exit.y + 1, z]);
    expect(exitCells.length).toBeGreaterThan(0);
    const blockedExit = airplaneTerrain(
      bound.authority,
      bound.authority.sampleBase,
      world.view,
      assets,
      (cell) => cell.every((value, axis) => value === exitCells[0][axis]),
    );
    expect(blockedExit.groundAt(plane.parking.position, plane.parking.yaw)).toBeNull();
    let flight = boardAirplane(plane.parking, plane.parking.exitPosition)!;
    for (let i = 0; i < 80; i++)
      flight = advanceAirplane(flight, { turn: 0, climb: 1 }, 0.05, terrain);
    expect(flight.position.y).toBeGreaterThan(plane.parking.position.y + 5);
    expect(flight.phase).not.toBe("taxi");
    expect(bound.authority.identity).toEqual(identity);
    const saved = { ...plane.parking, yaw: plane.parking.yaw + Math.PI / 2 };
    expect(
      selectPlannedOpenWorldView(
        { ...defaultGameState, worldAirplane: saved },
        bound,
        spawn.position,
      ).view.airplane?.parking,
    ).toEqual(saved);
    expect(
      airplaneTerrain(bound.authority, () => "unready", world.view, assets).groundAt(
        plane.parking.position,
        plane.parking.yaw,
      ),
    ).toBeNull();
  },
);
