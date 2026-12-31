import { createWorldSnapshot } from "../domain/world/persistence";
import { bootstrapFailure, type WorldLink } from "../domain/world/bootstrap";
import { prepareFreshMountainWorld, resumePendingMountainWorld } from "./newWorld";
import { createPlannedGameRules } from "./plannedProgression";
import { resolvePlannedInitialPose } from "./plannedOpenWorldView";
import type { WorldBootstrapPort } from "./proceduralBootstrap";

describe("fresh mountain world activation", () => {
  it("rejects incompatible terrain before persistence and chooses a genuinely compatible next seed", () => {
    const prepared = prepareFreshMountainWorld([0, 49342, 12345]);
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw Error(prepared.message);
    expect(prepared.value.authority.identity).toMatchObject({
      seed: 12345,
      generatorVersion: 4,
      rawGeneratorVersion: 3,
    });
  }, 120000);
  it("creates exactly the pre-pinned world, reopens it after interruption, refuses another fingerprint", async () => {
    const prepared = prepareFreshMountainWorld([12345]);
    if (!prepared.ok) throw Error(prepared.message);
    const bound = prepared.value;
    const link: WorldLink = {
      schemaVersion: 1,
      worldId: "fresh-test",
      identity: bound.authority.identity,
    };
    const created = createWorldSnapshot(
      bound.authority.codec,
      link.worldId,
      link.identity,
      bound.plan!.savedSites,
    );
    if (!created.ok) throw Error("Fixture snapshot failed verification");
    let exists = false,
      creations = 0,
      loads = 0;
    const port: WorldBootstrapPort = {
      async readMetadata() {
        return exists
          ? { ok: true, value: created.value.header }
          : bootstrapFailure("not-found", "Not created");
      },
      async createWorld(authority, id, sites) {
        expect(authority.identity).toEqual(link.identity);
        expect(id).toBe(link.worldId);
        expect(sites).toEqual(bound.plan!.savedSites);
        creations++;
        exists = true;
        return { ok: true, value: created.value };
      },
      async loadWorld() {
        loads++;
        return { ok: true, value: created.value };
      },
    };
    expect(await resumePendingMountainWorld(port, link, bound)).toMatchObject({
      ok: true,
      value: { snapshot: created.value },
    });
    expect(await resumePendingMountainWorld(port, link, bound)).toMatchObject({
      ok: true,
      value: { snapshot: created.value },
    });
    expect(creations).toBe(1);
    expect(loads).toBe(2);
    const wrong = { ...link, identity: { ...link.identity, seed: 54321 } };
    expect(await resumePendingMountainWorld(port, wrong, bound)).toMatchObject({
      ok: false,
      kind: "unsupported-version",
    });
    expect(creations).toBe(1);
    expect(loads).toBe(2);
  }, 120000);
  it("rules retain actual elevated player and Volvo positions under world motion", () => {
    const prepared = prepareFreshMountainWorld([20894]);
    if (!prepared.ok) throw Error(prepared.message);
    const plan = prepared.value.plan!,
      rules = createPlannedGameRules(plan),
      pose = resolvePlannedInitialPose(plan);
    const state = rules.gameReducer(rules.defaultGameState, {
      type: "startGame",
      characterId: "johan",
      gameIdentity: "actual-test",
    });
    expect(state.worldPosition).toEqual(pose.position);
    expect(state.worldVehicle).toEqual(pose.volvo);
    const underground = { ...pose.position, y: pose.position.y - 8 };
    const moved = rules.gameReducer(state, { type: "moveInWorld", position: underground });
    expect(moved.worldPosition).toEqual(underground);
  }, 120000);
});
