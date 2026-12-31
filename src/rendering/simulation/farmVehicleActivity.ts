import type { VehiclePhysicsConfig, WorldBounds } from "../../domain/model";
import {
  updateDelivery,
  type DeliveryState,
  type TractorObservation,
} from "../../domain/farmActivity/tow";
import {
  advanceTimeTrial,
  type TimeTrialRoute,
  type TimeTrialState,
} from "../../domain/farmActivity/timeTrial";
import type { VehicleActorState } from "../shared/vehicleState";
import { stepVehicle, type VehicleControls } from "./vehicleDynamics";
export interface FarmVehicleActivityState {
  readonly delivery: DeliveryState;
  readonly race: TimeTrialState | null;
}
export function tractorObservation(
  id: string,
  state: VehicleActorState,
  occupied: boolean,
): TractorObservation {
  return {
    id,
    occupied,
    speed: state.speed,
    pose: {
      position: { x: state.position.x, y: state.position.y, z: state.position.z },
      yaw: state.rotationY,
    },
  };
}
/** Isolated bridge to the already-existing drivetrain simulation. No extra physics engine,
 * no DOM, no save mutation; only return accepted frame projections to caller. */
export function stepFarmActivity({
  vehicleId,
  state,
  physics,
  controls,
  bounds,
  elapsedSeconds,
  activity,
  raceRoute,
  occupied,
}: {
  vehicleId: string;
  state: VehicleActorState;
  physics: VehiclePhysicsConfig;
  controls: VehicleControls;
  bounds: WorldBounds;
  elapsedSeconds: number;
  activity: FarmVehicleActivityState;
  raceRoute: TimeTrialRoute;
  occupied: boolean;
}) {
  const engine = occupied
    ? stepVehicle(state, { physics }, controls, bounds, elapsedSeconds)
    : null;
  const observation = tractorObservation(vehicleId, state, occupied);
  const delivery = updateDelivery(activity.delivery, { type: "move", vehicle: observation });
  const race = activity.race
    ? advanceTimeTrial(activity.race, raceRoute, observation, elapsedSeconds)
    : null;
  return { activity: { delivery, race }, observation, engine };
}
