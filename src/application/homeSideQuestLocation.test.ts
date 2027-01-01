import { expect, test } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { resolvePlannedInitialPose, selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { defaultGameState } from "./progression";
import { homeFarmMapSites } from "./homeFarm";
import { homeSideQuestContext } from "./homeSideQuestLocation";
import { farmhouseForTarget, farmhouseWorld } from "../domain/world/farmhouse";

test.each([12345, 20894])(
  "side quest actual orchard, kitchen and tulip gathering spots on seed %i",
  (seed) => {
    const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates);
    const spawn = resolvePlannedInitialPose(bound.plan!);
    const world = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    const read = bound.authority.sampleBase;
    const orchard = homeFarmMapSites(world).find((s) => s.id === "map.site.apple-orchard")!;
    expect(orchard).toBeTruthy();
    expect(homeSideQuestContext(world, orchard.position, read)).toMatchObject({
      here: "home",
      atOrchard: true,
      atKitchen: false,
    });
    const house = farmhouseForTarget(
      world.activities.targets.find((t) => t.id === "squeaky-drawer"),
    )!;
    const kitchen = farmhouseWorld(house, { x: 0, y: 0, z: -0.32 });
    expect(homeSideQuestContext(world, kitchen, read)).toMatchObject({
      here: "home",
      atKitchen: true,
      atOrchard: false,
    });
    const tulip = world.scene.navigationNodes.find((n) => n.id === "tulip-left");
    expect(tulip).toBeTruthy();
    const tulipWorld = selectPlannedOpenWorldView(defaultGameState, bound, tulip!.position);
    expect(homeSideQuestContext(tulipWorld, tulip!.position, read)).toEqual({
      here: "tulip",
      atKitchen: false,
      atOrchard: false,
    });
    expect(homeSideQuestContext(world, spawn.position, read)).toEqual({
      here: "home",
      atKitchen: false,
      atOrchard: false,
    });
    expect(
      homeSideQuestContext(world, { ...orchard.position, y: orchard.position.y - 3 }, read),
    ).toBeNull();
  },
  120000,
);
