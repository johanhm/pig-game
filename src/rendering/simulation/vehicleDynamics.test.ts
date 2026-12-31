// @vitest-environment node
import { worldLevels } from "../../content/worldContent";
import { createVehicleStateMap } from "../shared/vehicleState";
import { stepVehicle, type VehicleControls } from "./vehicleDynamics";

const level = worldLevels.find((scene) => scene.vehicleActors?.length)!;
const vehicle = level.vehicleActors![0];
const controls: VehicleControls = {
  up: false,
  down: false,
  left: false,
  right: false,
  handbrake: false,
};
const state = () => createVehicleStateMap([vehicle])[vehicle.id];

it("accelerates, limits forward speed and brakes with no rendering or browser input", () => {
  const actor = state();
  const origin = actor.position.clone();
  for (let i = 0; i < 60; i++)
    stepVehicle(actor, vehicle, { ...controls, up: true }, level.bounds, 1 / 60);
  expect(actor.position.distanceTo(origin)).toBeGreaterThan(0.1);
  expect(actor.speed).toBeGreaterThan(0);
  expect(actor.speed).toBeLessThanOrEqual(vehicle.physics.maxForwardSpeed + 1e-8);
  const before = actor.speed;
  const audio = stepVehicle(
    actor,
    vehicle,
    { ...controls, down: true, handbrake: true },
    level.bounds,
    1 / 60,
  );
  expect(actor.speed).toBeLessThan(before);
  expect(audio.handbrake).toBe(true);
});
it("caps large and non-finite frame deltas after a suspended tab", () => {
  const normal = state(),
    suspended = state(),
    invalid = state();
  stepVehicle(normal, vehicle, { ...controls, up: true }, level.bounds, 0.1);
  stepVehicle(suspended, vehicle, { ...controls, up: true }, level.bounds, 80);
  expect(suspended.position.toArray()).toEqual(normal.position.toArray());
  stepVehicle(invalid, vehicle, { ...controls, up: true }, level.bounds, Number.NaN);
  expect(invalid.speed).toBe(0);
});
