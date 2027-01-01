import * as THREE from "three";
import type { Vector3Like, VehicleActorConfig, VehicleEngineState } from "../../domain/model";
import { initialVolvoGearbox, type VolvoGearbox } from "../../domain/volvoGear";
import { vec3 } from "./math";

export interface VehicleActorState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  rotationY: number;
  terrainPitch?: number;
  terrainRoll?: number;
  speed: number;
  gearbox?: VolvoGearbox;
  rpm?: number;
  steerAngle: number;
  wheelSpin: number;
  bodyRoll: number;
  driftAmount: number;
  handbrakeAmount: number;
  brakeLightAmount: number;
  reverseLightAmount: number;
}

export function getVehicleCameraYawTarget(vehicleState: VehicleActorState) {
  return (
    vehicleState.rotationY + vehicleState.steerAngle * (0.42 + vehicleState.handbrakeAmount * 0.18)
  );
}

export function createVehicleStateMap(vehicleActors: VehicleActorConfig[] | undefined) {
  return Object.fromEntries(
    (vehicleActors ?? []).map((vehicle) => [
      vehicle.id,
      {
        position: vec3(vehicle.position),
        velocity: new THREE.Vector3(),
        rotationY: vehicle.rotationY,
        speed: 0,
        gearbox: initialVolvoGearbox,
        rpm: 900,
        steerAngle: 0,
        wheelSpin: 0,
        bodyRoll: 0,
        driftAmount: 0,
        handbrakeAmount: 0,
        brakeLightAmount: 0,
        reverseLightAmount: 0,
      } satisfies VehicleActorState,
    ]),
  );
}

export const inactiveVehicleEngineState: VehicleEngineState = {
  active: false,
  speedNormalized: 0,
  throttleAmount: 0,
  slipAmount: 0,
  handbrake: false,
  reversing: false,
  brakeAmount: 0,
};

export function applyYawToOffset(offset: Vector3Like, rotationY: number) {
  return new THREE.Vector3(offset.x, offset.y, offset.z).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    rotationY,
  );
}
