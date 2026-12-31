import type { VehiclePhysicsConfig } from "../../domain/model";
/** Forgiving fictional controls for the farm tractor. Existing arcade physics engine owns motion. */
export const farmTractorPhysics: VehiclePhysicsConfig = {
  maxForwardSpeed: 5.8,
  maxReverseSpeed: 3.2,
  acceleration: 5.4,
  reverseAcceleration: 4.5,
  brakePower: 10,
  turnRate: 2.1,
  drag: 3.2,
  grip: 7.5,
  handbrakeGrip: 3.7,
  handbrakeDrag: 5.0,
  driftTurnBoost: 1.04,
  steerResponse: 9.5,
};
