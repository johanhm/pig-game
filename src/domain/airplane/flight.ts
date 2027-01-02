import type { AirplaneParking, Vector3Like, WorldBounds } from "../model";
import { boundsContains, finitePosition } from "../world/spatial";

/** A toy propeller plane, in game metres and seconds. Y is the wheel contact
 * reference; all horizontal coordinates remain absolute in the streamed world. */
export const airplaneId = "airplane.grasshopper";
export const airplaneInteractionId = "ow-grasshopper-board";
export const airplaneNodeId = "ow-grasshopper-nav";
export const airplaneLabel = "Gräshoppsplanet";
export const airplaneHalfWidth = 2.35;
export const airplaneHalfLength = 1.65;
export const airplaneMaxAltitude = 75;
export interface AirplaneFlight {
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly pitch: number;
  readonly bank: number;
  readonly speed: number;
  readonly throttle: number;
  readonly phase: "taxi" | "takeoff" | "airborne" | "landing";
}
export interface AirplaneInput {
  readonly turn: number;
  readonly climb: number;
}
export interface AirplaneTerrain {
  readonly bounds: WorldBounds;
  surfaceY(x: number, z: number): number;
  /** Null means unknown/edited/obstructed/unsafe: never taxi or touch down. */
  groundAt(position: Vector3Like, yaw: number): number | null;
}
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const axis = (n: number) => (Number.isFinite(n) ? clamp(n, -1, 1) : 0);
const approach = (a: number, b: number, step: number) => a + clamp(b - a, -step, step);
const direction = (p: Vector3Like, yaw: number, distance: number): Vector3Like => ({
  x: p.x + Math.sin(yaw) * distance,
  y: p.y,
  z: p.z + Math.cos(yaw) * distance,
});
export function airplaneFootprint(position: Vector3Like, yaw: number): WorldBounds {
  const hx =
    Math.abs(Math.cos(yaw)) * airplaneHalfWidth + Math.abs(Math.sin(yaw)) * airplaneHalfLength;
  const hz =
    Math.abs(Math.sin(yaw)) * airplaneHalfWidth + Math.abs(Math.cos(yaw)) * airplaneHalfLength;
  return {
    minX: position.x - hx,
    maxX: position.x + hx,
    minZ: position.z - hz,
    maxZ: position.z + hz,
  };
}
export function airplaneStandoff(position: Vector3Like, yaw: number): Vector3Like {
  return direction(position, yaw - Math.PI / 2, 2.95);
}
export function boardAirplane(
  parking: AirplaneParking,
  player: Vector3Like,
): AirplaneFlight | null {
  if (
    !finitePosition(parking.position) ||
    !finitePosition(parking.exitPosition) ||
    !Number.isFinite(parking.yaw) ||
    !finitePosition(player) ||
    Math.hypot(
      player.x - parking.exitPosition.x,
      player.y - parking.exitPosition.y,
      player.z - parking.exitPosition.z,
    ) > 2.2
  )
    return null;
  return {
    position: parking.position,
    yaw: parking.yaw,
    pitch: 0,
    bank: 0,
    speed: 0,
    throttle: 0,
    phase: "taxi",
  };
}
export function requestAirplaneLanding(flight: AirplaneFlight): AirplaneFlight {
  return flight.phase === "airborne" || flight.phase === "takeoff"
    ? { ...flight, phase: "landing" }
    : flight;
}
export function airplaneParking(flight: AirplaneFlight): AirplaneParking | null {
  if (flight.phase !== "taxi" || Math.abs(flight.speed) > 0.1) return null;
  return {
    position: flight.position,
    yaw: flight.yaw,
    exitPosition: airplaneStandoff(flight.position, flight.yaw),
  };
}
/** Plan a bounded frame against authoritative surface and live ready landing cells.
 * Lift starts only after taxi acceleration and never teleports to a different area.
 * A low approach over an unsafe/unready surface stays airborne and climbs away. */
export function advanceAirplane(
  flight: AirplaneFlight,
  input: AirplaneInput,
  seconds: number,
  terrain: AirplaneTerrain,
): AirplaneFlight {
  if (!Number.isFinite(seconds) || seconds <= 0) return flight;
  const dt = Math.min(0.08, seconds),
    turn = axis(input.turn),
    climb = axis(input.climb);
  const onGround = flight.phase === "taxi";
  if (onGround && !turn && !climb && flight.speed === 0) return flight;
  let phase = flight.phase;
  if (phase === "landing" && climb > 0) phase = "airborne";
  const landing = phase === "landing";
  const throttle = onGround ? (climb + 1) / 2 : clamp(flight.throttle + climb * dt * 0.42, 0.35, 1);
  const desiredSpeed = onGround
    ? climb > 0
      ? 8
      : climb < 0
        ? -2.5
        : 0
    : landing
      ? 4
      : 12 + throttle * 17;
  const speed = approach(flight.speed, desiredSpeed, dt * (onGround ? 9 : 6));
  const yaw = flight.yaw + turn * dt * (onGround ? Math.min(1, Math.abs(speed) / 2) * 1.35 : 0.95);
  const next = direction(flight.position, yaw, speed * dt);
  if (!boundsContains(terrain.bounds, next)) return { ...flight, yaw, speed: 0 };
  if (onGround) {
    const floor = terrain.groundAt(next, yaw);
    if (floor === null || Math.abs(floor - flight.position.y) > 0.25)
      return { ...flight, speed: 0, throttle: 0 };
    if (speed >= 5.2 && climb > 0) phase = "takeoff";
    return {
      position: { ...next, y: floor + (phase === "takeoff" ? 0.3 : 0) },
      yaw,
      speed,
      throttle,
      phase,
      pitch: phase === "takeoff" ? 0.15 : 0,
      bank: 0,
    };
  }
  const surface = terrain.surfaceY(next.x, next.z);
  if (!Number.isFinite(surface)) return flight;
  const look = direction(next, yaw, Math.max(4, speed * 0.85));
  const forwardSurface = terrain.surfaceY(look.x, look.z);
  const candidateFloor = landing ? terrain.groundAt(next, yaw) : null;
  // A higher ledge is not a landing surface while the plane is below its
  // top. Treat it as a blocked approach and climb before moving over it,
  // rather than snapping the aircraft upward through the solid bank.
  const floor =
    candidateFloor !== null && flight.position.y >= candidateFloor ? candidateFloor : null;
  const safeHeight = surface + (phase === "takeoff" ? 0.35 : 11);
  const minForward = Math.max(
    safeHeight,
    Number.isFinite(forwardSurface) ? forwardSurface + 8 : safeHeight,
  );
  let vertical = landing && floor !== null ? -3.2 : phase === "takeoff" ? 7 : climb * 6;
  if ((!landing || floor === null) && flight.position.y < minForward)
    vertical = Math.max(vertical, 8);
  const nextY = flight.position.y + vertical * dt;
  if (landing && floor !== null && nextY <= floor + 0.15 && speed <= 4.5) {
    return {
      position: { ...next, y: floor },
      yaw,
      speed,
      throttle: 0,
      phase: "taxi",
      pitch: 0,
      bank: 0,
    };
  }
  // Refuse forward motion through a bank. Climb in place only while clearance
  // catches up; never paste a terrain height onto the airborne body.
  const minimum = floor !== null && landing ? floor + 0.15 : safeHeight;
  const across = nextY >= minimum;
  const y = Math.max(
    flight.position.y + Math.max(vertical, across ? -8 : 5) * dt,
    across ? nextY : flight.position.y,
  );
  const altitude = Math.min(y, Math.max(flight.position.y, surface + airplaneMaxAltitude));
  if (phase === "takeoff" && altitude >= surface + 11) phase = "airborne";
  return {
    position: { ...(across ? next : flight.position), y: altitude },
    yaw,
    speed,
    throttle,
    phase,
    pitch: approach(flight.pitch, clamp(vertical * 0.032, -0.22, 0.24), dt * 1.5),
    bank: approach(flight.bank, -turn * 0.36, dt * 1.8),
  };
}
