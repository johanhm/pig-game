import * as THREE from "three";
import type { VehicleActorConfig, VehicleEngineState, WorldBounds } from "../../domain/model";
import { initialVolvoGearbox, volvoGearTelemetry } from "../../domain/volvoGear";
import { clampPositionToBounds } from "../../domain/navigation";
import { moveNumberTowards, toVectorLike } from "../shared/math";
import type { VehicleActorState } from "../shared/vehicleState";

export interface VehicleControls {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

/** Advance the local actor state by one frame, without DOM, React or audio side effects. */
export function stepVehicle(
  vehicleState: VehicleActorState,
  vehicle: Pick<VehicleActorConfig, "physics" | "engineProfile">,
  controls: VehicleControls,
  bounds: WorldBounds,
  elapsedSeconds: number,
): VehicleEngineState {
  // Avoid enormous integration jumps after a suspended/offscreen tab resumes.
  const delta = Number.isFinite(elapsedSeconds) ? Math.min(0.1, Math.max(0, elapsedSeconds)) : 0;
  const accelerate = controls.up ? 1 : 0;
  const brakeOrReverse = controls.down ? 1 : 0;
  const handbrake = controls.handbrake;
  const steerInput = (controls.left ? 1 : 0) - (controls.right ? 1 : 0);
  const currentForward = new THREE.Vector3(
    Math.sin(vehicleState.rotationY),
    0,
    Math.cos(vehicleState.rotationY),
  );
  const currentRight = new THREE.Vector3(
    Math.cos(vehicleState.rotationY),
    0,
    -Math.sin(vehicleState.rotationY),
  );
  let forwardSpeed = vehicleState.velocity.dot(currentForward);
  let lateralSpeed = vehicleState.velocity.dot(currentRight);

  if (accelerate > 0) {
    const gear = vehicleState.gearbox ?? initialVolvoGearbox;
    const power = gear.automatic ? 1 : Math.max(0.52, 1 - (gear.gear - 1) * 0.12);
    forwardSpeed += vehicle.physics.acceleration * power * delta;
  }

  if (brakeOrReverse > 0) {
    if (forwardSpeed > 0.18) {
      forwardSpeed = moveNumberTowards(forwardSpeed, 0, vehicle.physics.brakePower * delta);
    } else {
      forwardSpeed -= vehicle.physics.reverseAcceleration * delta;
    }
  }

  if (!accelerate && !brakeOrReverse) {
    forwardSpeed = moveNumberTowards(forwardSpeed, 0, vehicle.physics.drag * delta);
  }

  if (handbrake) {
    forwardSpeed = moveNumberTowards(forwardSpeed, 0, vehicle.physics.handbrakeDrag * delta);
  }

  forwardSpeed = THREE.MathUtils.clamp(
    forwardSpeed,
    -vehicle.physics.maxReverseSpeed,
    vehicle.physics.maxForwardSpeed,
  );

  const speedRatio = THREE.MathUtils.clamp(
    Math.abs(forwardSpeed) / vehicle.physics.maxForwardSpeed,
    0,
    1,
  );
  const targetSteerAngle = steerInput * (handbrake ? 0.76 : 0.62);
  vehicleState.steerAngle = THREE.MathUtils.lerp(
    vehicleState.steerAngle,
    targetSteerAngle,
    Math.min(1, delta * vehicle.physics.steerResponse),
  );

  const throttleIntent = accelerate > 0 ? 1 : brakeOrReverse > 0 ? -1 : 0;
  const isBraking = (brakeOrReverse > 0 && forwardSpeed > 0.18) || handbrake;

  if (steerInput !== 0 && (Math.abs(forwardSpeed) > 0.02 || throttleIntent !== 0)) {
    const reverseModifier =
      forwardSpeed < -0.08 || (Math.abs(forwardSpeed) <= 0.08 && throttleIntent < 0) ? -1 : 1;
    const driftBoost = handbrake && speedRatio > 0.08 ? vehicle.physics.driftTurnBoost : 1;
    const effectiveSpeedRatio = Math.max(
      speedRatio,
      handbrake ? 0.34 : throttleIntent !== 0 ? 0.22 : 0,
    );
    const turnGrip = handbrake ? 0.72 : throttleIntent !== 0 ? 0.58 : 0.42;
    vehicleState.rotationY +=
      vehicleState.steerAngle *
      reverseModifier *
      vehicle.physics.turnRate *
      delta *
      (turnGrip + effectiveSpeedRatio * 1.04) *
      driftBoost;
  }

  const forward = new THREE.Vector3(
    Math.sin(vehicleState.rotationY),
    0,
    Math.cos(vehicleState.rotationY),
  );
  const right = new THREE.Vector3(
    Math.cos(vehicleState.rotationY),
    0,
    -Math.sin(vehicleState.rotationY),
  );
  const grip = handbrake ? vehicle.physics.handbrakeGrip : vehicle.physics.grip;
  lateralSpeed = THREE.MathUtils.lerp(lateralSpeed, 0, Math.min(1, delta * grip));

  if (handbrake && Math.abs(forwardSpeed) > 0.85 && steerInput !== 0) {
    lateralSpeed += steerInput * Math.abs(forwardSpeed) * 0.92 * delta;
  }

  vehicleState.velocity.copy(
    forward.clone().multiplyScalar(forwardSpeed).add(right.clone().multiplyScalar(lateralSpeed)),
  );

  const unclampedPosition = vehicleState.position
    .clone()
    .add(vehicleState.velocity.clone().multiplyScalar(delta));
  const clampedPosition = clampPositionToBounds(toVectorLike(unclampedPosition), bounds);

  if (
    Math.abs(clampedPosition.x - unclampedPosition.x) > 0.001 ||
    Math.abs(clampedPosition.z - unclampedPosition.z) > 0.001
  ) {
    vehicleState.velocity.multiplyScalar(0.12);
    lateralSpeed *= 0.08;
  }

  vehicleState.speed = vehicleState.velocity.dot(
    new THREE.Vector3(Math.sin(vehicleState.rotationY), 0, Math.cos(vehicleState.rotationY)),
  );
  vehicleState.position.set(clampedPosition.x, clampedPosition.y, clampedPosition.z);
  vehicleState.wheelSpin += vehicleState.speed * delta * 3;
  vehicleState.driftAmount = THREE.MathUtils.clamp(
    Math.abs(lateralSpeed) / Math.max(1.4, vehicle.physics.maxForwardSpeed * 0.34),
    0,
    1,
  );
  vehicleState.handbrakeAmount = THREE.MathUtils.lerp(
    vehicleState.handbrakeAmount,
    handbrake ? 1 : 0,
    Math.min(1, delta * 11),
  );
  vehicleState.bodyRoll = THREE.MathUtils.lerp(
    vehicleState.bodyRoll,
    -vehicleState.steerAngle * (0.06 + speedRatio * 0.17) + (handbrake ? steerInput * 0.05 : 0),
    Math.min(1, delta * 8),
  );
  const brakeLightTarget = THREE.MathUtils.clamp(
    (isBraking ? 0.82 : 0) + (handbrake ? 0.24 : 0),
    0,
    1,
  );
  const reverseLightTarget = brakeOrReverse > 0 && vehicleState.speed < -0.12 ? 1 : 0;
  vehicleState.brakeLightAmount = THREE.MathUtils.lerp(
    vehicleState.brakeLightAmount,
    brakeLightTarget,
    Math.min(1, delta * 10),
  );
  vehicleState.reverseLightAmount = THREE.MathUtils.lerp(
    vehicleState.reverseLightAmount,
    reverseLightTarget,
    Math.min(1, delta * 12),
  );
  const actualSpeed = THREE.MathUtils.clamp(
    Math.abs(vehicleState.speed) / vehicle.physics.maxForwardSpeed,
    0,
    1,
  );
  const throttleAmount =
    accelerate > 0 ? 1 : brakeOrReverse > 0 && vehicleState.speed < -0.12 ? 0.62 : 0;
  const telemetry = volvoGearTelemetry(
    vehicleState.gearbox ?? initialVolvoGearbox,
    actualSpeed,
    throttleAmount,
    reverseLightTarget > 0.2,
    vehicle.engineProfile,
  );
  vehicleState.gearbox = telemetry.gearbox;
  vehicleState.rpm = telemetry.rpm;
  return {
    active: true,
    engineProfile: vehicle.engineProfile,
    gear: telemetry.gearbox.gear,
    rpm: telemetry.rpm,
    speedNormalized: actualSpeed,
    throttleAmount,
    slipAmount: vehicleState.driftAmount,
    handbrake,
    reversing: reverseLightTarget > 0.2,
    brakeAmount: brakeLightTarget,
  };
}
