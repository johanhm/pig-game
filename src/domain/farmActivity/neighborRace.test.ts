import { expect, test } from "vitest";
import {
  neighborRacePlacement,
  neighborRaceRivals,
  neighborRaceWon,
  rivalPose,
} from "./neighborRace";
import { advanceTimeTrial, beginTimeTrial } from "./timeTrial";
import {
  acceptFarmFrame,
  decodeFarmVehicleSession,
  initialFarmVehicleSession,
  type FarmVehicleSession,
} from "./worldSession";
import { farmVehicleSite } from "../../content/world/farmVehicleSite";
import {
  saveFarmVehicleSession,
  loadFarmVehicleSession,
} from "../../platform/farmVehiclePersistence";

const site = farmVehicleSite;
const obs = (session: FarmVehicleSession) => ({
  id: site.vehicleId,
  occupied: true,
  speed: session.speed,
  pose: session.tractor,
});
test("ghost opponents cross the same authored checkpoints independently and finish at different times", () => {
  const route = site.raceRoute;
  const winner = neighborRaceRivals[0];
  const initial = rivalPose(route, 0, winner.finishMs);
  expect(initial.position).toEqual(route.start.center);
  expect(rivalPose(route, 10000, winner.finishMs).distance).toBeGreaterThan(
    rivalPose(route, 10000, neighborRaceRivals[1].finishMs).distance,
  );
  const end = rivalPose(route, winner.finishMs, winner.finishMs);
  expect(end.position).toEqual(route.checkpoints[route.checkpoints.length - 1]?.center);
  expect(end.finished).toBe(true);
  expect(end.speed).toBe(0);
});
test("only a real ordered finish strictly before or tied with the fastest neighbor earns a persistent unique trophy", () => {
  let session: FarmVehicleSession = { ...initialFarmVehicleSession(site), occupied: true };
  const race = beginTimeTrial(site.raceRoute, obs(session), true)!;
  // A real last gate-crossing sample, with previous checkpoint already cleared.
  const goal = site.raceRoute.checkpoints[site.raceRoute.checkpoints.length - 1]!.center;
  const previous = { x: goal.x + 2.1, y: goal.y, z: goal.z };
  session = {
    ...session,
    tractor: { position: previous, yaw: 0 },
    race: { ...race, cleared: 3, elapsedMs: 24000, previous },
  };
  const observation = { ...obs(session), pose: { position: { ...goal, x: goal.x + 1.9 }, yaw: 0 } };
  const finished = advanceTimeTrial(session.race!, site.raceRoute, observation, 0.1);
  expect(finished.phase).toBe("finished");
  const frame = {
    observation,
    activity: { delivery: session.delivery, race: finished },
    engine: null,
  };
  const won = acceptFarmFrame(site, session, frame);
  expect(won.winningRaceMs).toBe(finished.elapsedMs);
  expect(neighborRaceWon(won.race)).toBe(true);
  expect(neighborRacePlacement(won.race!)).toBe(1);
  expect(acceptFarmFrame(site, won, frame).winningRaceMs).toBe(won.winningRaceMs);
  expect(saveFarmVehicleSession(site, "race-world", won)).toBe(true);
  expect(loadFarmVehicleSession(site, "race-world")?.session.winningRaceMs).toBe(won.winningRaceMs);
  expect(loadFarmVehicleSession(site, "unrelated-race-world")).toBeNull();
  const slow = { ...session, race: { ...session.race!, elapsedMs: 45000 } };
  const slowFinish = advanceTimeTrial(slow.race!, site.raceRoute, observation, 0.1);
  const loss = acceptFarmFrame(site, slow, {
    ...frame,
    activity: { ...frame.activity, race: slowFinish },
  });
  expect(loss.winningRaceMs).toBeUndefined();
  expect(neighborRacePlacement(loss.race!)).toBe(4);
  const solo = { ...session, race: { ...session.race!, competition: undefined } };
  const soloFinish = advanceTimeTrial(solo.race!, site.raceRoute, observation, 0.1);
  expect(
    acceptFarmFrame(site, solo, { ...frame, activity: { ...frame.activity, race: soloFinish } })
      .winningRaceMs,
  ).toBeUndefined();
  expect(
    decodeFarmVehicleSession({ ...won, winningRaceMs: -1 }, site)?.winningRaceMs,
  ).toBeUndefined();
  expect(
    decodeFarmVehicleSession(initialFarmVehicleSession(site), site)?.winningRaceMs,
  ).toBeUndefined();
});
