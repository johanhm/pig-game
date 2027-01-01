import { expect, it } from "vitest";
import { gameReducer, defaultGameState } from "./progression";
import { selectGameView } from "./gameView";
import { rocketSceneryCell } from "../domain/rocket/flight";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { resolvePlannedInitialPose } from "./plannedOpenWorldView";

it("plans the actual flying neighborhood without moving the grounded story pose or progress", () => {
  const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const spawn = resolvePlannedInitialPose(bound.plan!);
  const state = {
    ...gameReducer(defaultGameState, { type: "startGame", characterId: "johan" }),
    worldPosition: spawn.position,
  };
  const original = JSON.stringify(state);
  const ground = selectGameView(state, bound);
  const cell = rocketSceneryCell({
    x: spawn.position.x + 64,
    y: spawn.position.y + 60,
    z: spawn.position.z,
  });
  const focus = { ...cell, y: bound.authority.surfaceHeight(cell.x, cell.z) };
  const sky = selectGameView(state, bound, bound.authority.sampleBase, focus);
  expect(sky.playerPosition).toEqual(spawn.position);
  expect(sky.worldView?.worldPosition.x).toEqual(cell.x);
  expect(sky.worldView?.worldPosition.z).toEqual(cell.z);
  expect(sky.generated?.rocketDock).toEqual(ground.generated?.rocketDock);
  expect(sky.activeStageId).toBe(ground.activeStageId);
  expect(sky.notebook).toEqual(ground.notebook);
  expect(JSON.stringify(state)).toBe(original);
}, 15000);
