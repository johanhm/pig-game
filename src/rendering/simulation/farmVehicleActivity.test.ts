import * as T from "three";
import { expect, it } from "vitest";
import { farmTractorPhysics } from "../../content/world/farmVehiclePhysics";
import {
  createDelivery,
  updateDelivery,
  posePoint,
  TRACTOR_HITCH,
  TRAILER_HITCH,
} from "../../domain/farmActivity/tow";
import { beginTimeTrial, type TimeTrialRoute } from "../../domain/farmActivity/timeTrial";
import type { VehicleActorState } from "../shared/vehicleState";
import { stepFarmActivity, tractorObservation } from "./farmVehicleActivity";
const controls = { up: true, down: false, left: false, right: false, handbrake: false };
const pos = (z: number) => ({ x: 0, y: 0, z });
function initial(): VehicleActorState {
  return {
    position: new T.Vector3(),
    velocity: new T.Vector3(),
    rotationY: 0,
    speed: 0,
    steerAngle: 0,
    wheelSpin: 0,
    bodyRoll: 0,
    driftAmount: 0,
    handbrakeAmount: 0,
    brakeLightAmount: 0,
    reverseLightAmount: 0,
  };
}
it("uses shared vehicle dynamics to keep a loaded trailer hitched and drive through real ordered checkpoint poses", () => {
  const state = initial();
  const route: TimeTrialRoute = {
    id: "field-loop",
    start: { center: pos(0), radius: 0.9 },
    checkpoints: [
      { id: "near", center: pos(2), radius: 0.4 },
      { id: "far", center: pos(4), radius: 0.4 },
      { id: "finish", center: pos(0), radius: 0.4 },
    ],
  };
  const observation = tractorObservation("tractor", state, true);
  const delivery = updateDelivery(createDelivery({ position: pos(-4.49), yaw: 0 })!, {
    type: "attach",
    vehicle: observation,
  });
  let activity = { delivery, race: beginTimeTrial(route, observation) };
  const frame = (up: boolean, down: boolean) => {
    activity = stepFarmActivity({
      vehicleId: "tractor",
      state,
      physics: farmTractorPhysics,
      controls: { ...controls, up, down },
      bounds: { minX: -30, maxX: 30, minZ: -30, maxZ: 30 },
      elapsedSeconds: 0.05,
      activity,
      raceRoute: route,
      occupied: true,
    }).activity;
  };
  for (let i = 0; i < 60 && activity.race?.cleared !== 2; i++) frame(true, false);
  expect(activity.race?.cleared).toBe(2);
  expect(state.position.z).toBeGreaterThan(3);
  const hitch = posePoint(tractorObservation("tractor", state, true).pose, TRACTOR_HITCH),
    tongue = posePoint(activity.delivery.trailer.pose, TRAILER_HITCH);
  expect(Math.hypot(hitch.x - tongue.x, hitch.y - tongue.y, hitch.z - tongue.z)).toBeLessThan(1e-8);
  for (let i = 0; i < 160 && activity.race?.phase !== "finished"; i++) frame(false, true);
  expect(activity.race?.phase).toBe("finished");
  expect(activity.race?.elapsedMs).toBeGreaterThan(0);
  expect(state.wheelSpin).not.toBe(0);
});
