import type { Vector3Like, VehicleActorConfig } from "../../domain/model";
export const TRAFFIC_VEHICLE_ID = "ambient-traffic-lease";
export const TRAFFIC_SCALE = 0.42;
export interface LiveTrafficCar {
  id: string;
  position: Vector3Like;
  yaw: number;
  color: string;
  stopped: boolean;
}
/** Fictional arcade traffic yields smoothly to a nearby actor before contact. */
export function trafficYieldFactor(
  car: { x: number; z: number; yaw: number },
  focus: Vector3Like,
): number {
  const dx = focus.x - car.x,
    dz = focus.z - car.z;
  const forward = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
  const side = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw));
  if (side > 2.05 || forward < -1.5 || forward > 8) return 1;
  if (forward <= 3.35) return 0;
  return Math.max(0, Math.min(1, (forward - 3.1) / 4.9));
}
export function canBoardTraffic(
  car: LiveTrafficCar | null,
  position: Vector3Like,
): car is LiveTrafficCar {
  return (
    !!car &&
    car.stopped &&
    Math.abs(position.y - car.position.y) < 1.4 &&
    Math.hypot(position.x - car.position.x, position.z - car.position.z) <= 3.7
  );
}
function penetration(car: LiveTrafficCar, p: Vector3Like) {
  if (Math.abs(p.y - car.position.y) > 1.2) return 0;
  const x = p.x - car.position.x,
    z = p.z - car.position.z,
    c = Math.cos(car.yaw),
    s = Math.sin(car.yaw);
  return Math.max(0, Math.min(0.95 - Math.abs(x * c - z * s), 1.4 - Math.abs(x * s + z * c)));
}
/** An overlap can always be escaped, but walking cannot enter a visible car. */
export function trafficBlocksStep(
  cars: readonly LiveTrafficCar[],
  from: Vector3Like,
  to: Vector3Like,
): boolean {
  return cars.some((car) => penetration(car, to) > penetration(car, from) + 1e-6);
}
export function trafficVehicle(base: VehicleActorConfig, car: LiveTrafficCar): VehicleActorConfig {
  return {
    ...base,
    id: TRAFFIC_VEHICLE_ID,
    label: "Trafikbilen",
    position: car.position,
    rotationY: car.yaw,
    bodyColor: car.color,
    engineProfile: "inline-four",
    clearanceHeight: 1.05,
    exitOffset: { x: -1.1, y: 0, z: 0 },
    physics: {
      ...base.physics,
      maxForwardSpeed: 7,
      maxReverseSpeed: 3,
      acceleration: 5,
      reverseAcceleration: 3,
    },
  };
}

/** A second NPC or parked borrowed car ahead in this narrow lane also yields;
 * opposite lanes are intentionally far enough apart to pass. */
export function trafficFollowFactor(
  car: { x: number; z: number; yaw: number },
  other: Vector3Like,
): number {
  const dx = other.x - car.x,
    dz = other.z - car.z;
  const forward = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw),
    side = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw));
  if (side > 1 || forward < 0 || forward > 5) return 1;
  return Math.max(0, Math.min(1, (forward - 2.7) / 2.3));
}
export function trafficGroundObstacles(cars: readonly LiveTrafficCar[]) {
  return cars.map((car) => {
    const c = Math.abs(Math.cos(car.yaw)),
      s = Math.abs(Math.sin(car.yaw)),
      halfX = 0.67 * c + 1.15 * s,
      halfZ = 1.15 * c + 0.67 * s;
    return {
      groundY: car.position.y,
      bounds: {
        minX: car.position.x - halfX,
        maxX: car.position.x + halfX,
        minZ: car.position.z - halfZ,
        maxZ: car.position.z + halfZ,
      },
    };
  });
}
