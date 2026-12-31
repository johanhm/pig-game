import * as T from "three";
import type {
  FarmDriveInput,
  FarmFrameSnapshot,
  FarmVehicleSession,
  FarmVehicleSite,
} from "../../domain/farmActivity/worldSession";
import { farmFrameFits } from "../../domain/farmActivity/worldSession";
import { advanceTimeTrial } from "../../domain/farmActivity/timeTrial";
import type { VehicleActorState } from "../shared/vehicleState";
import { stepFarmActivity, tractorObservation } from "./farmVehicleActivity";

export function createFarmLocalVehicle(session: FarmVehicleSession): VehicleActorState {
  return {
    position: new T.Vector3(
      session.tractor.position.x,
      session.tractor.position.y,
      session.tractor.position.z,
    ),
    velocity: new T.Vector3(),
    rotationY: session.tractor.yaw,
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
export function parkFarmLocalVehicle(vehicle: VehicleActorState, session: FarmVehicleSession) {
  vehicle.position.set(
    session.tractor.position.x,
    session.tractor.position.y,
    session.tractor.position.z,
  );
  vehicle.rotationY = session.tractor.yaw;
  vehicle.speed = 0;
  vehicle.velocity.set(0, 0, 0);
  vehicle.steerAngle = 0;
  vehicle.bodyRoll = 0;
  vehicle.driftAmount = 0;
  vehicle.handbrakeAmount = 0;
  vehicle.brakeLightAmount = 0;
  vehicle.reverseLightAmount = 0;
}
/** Local shared arcade dynamics plus a conservative field boundary for both the
 * tractor and trailer, including articulation. Reject invalid frames atomically. */
export function stepFarmWorldVehicle(
  site: FarmVehicleSite,
  vehicle: VehicleActorState,
  session: FarmVehicleSession,
  controls: FarmDriveInput,
  elapsedSeconds: number,
  canOccupy?: import("../../domain/farmActivity/worldSession").FarmVehicleLayerPort["canOccupy"],
): FarmFrameSnapshot {
  const before = {
    ...vehicle,
    position: vehicle.position.clone(),
    velocity: vehicle.velocity.clone(),
  };
  const result = stepFarmActivity({
    vehicleId: site.vehicleId,
    state: vehicle,
    physics: site.physics,
    controls,
    bounds: site.field,
    elapsedSeconds,
    activity: { delivery: session.delivery, race: session.race },
    raceRoute: site.raceRoute,
    occupied: session.occupied,
  });
  if (
    farmFrameFits(site, result.observation.pose, result.activity.delivery) &&
    (!site.terrainBacked || canOccupy?.(result.observation.pose, result.activity.delivery))
  )
    return result;
  // A candidate frame would leave the authored open field or collide with the
  // detached trailer bed. Restore complete accepted local pose and halt motion.
  vehicle.position.copy(before.position);
  vehicle.velocity.set(0, 0, 0);
  Object.assign(vehicle, {
    ...before,
    position: vehicle.position,
    velocity: vehicle.velocity,
    speed: 0,
    steerAngle: 0,
    bodyRoll: 0,
    driftAmount: 0,
    brakeLightAmount: 1,
  });
  const observation = tractorObservation(site.vehicleId, vehicle, session.occupied);
  const race = session.race
    ? advanceTimeTrial(session.race, site.raceRoute, observation, elapsedSeconds)
    : null;
  return {
    observation,
    activity: { delivery: session.delivery, race },
    engine: result.engine
      ? { ...result.engine, speedNormalized: 0, slipAmount: 0, reversing: false, brakeAmount: 1 }
      : null,
  };
}
