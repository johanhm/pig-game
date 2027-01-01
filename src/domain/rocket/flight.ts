import type { Vector3Like } from "../model";

/** A cheerful, fictional arcade ride. All flight quantities are normalized game values. */
export type RocketPhase = "aboard" | "launch" | "orbit" | "return" | "landed";
export interface RocketDock {
  readonly entityId: string;
  readonly position: Vector3Like;
  readonly exitPosition: Vector3Like;
}
export interface RocketFlight {
  readonly dock: RocketDock;
  readonly phase: RocketPhase;
  readonly progress: number;
  readonly turn: number;
  readonly bank: number;
  readonly orbitAngle: number;
  readonly orbitHeight: number;
  readonly position: Vector3Like;
  readonly cruiseY: number;
  readonly returnFrom?: Vector3Like;
}
export interface FlightInput {
  readonly horizontal: number;
  readonly vertical: number;
}
export type RocketAction =
  { type: "launch" } | { type: "return" } | { type: "tick"; elapsed: number; input: FlightInput };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const finite = (n: number) => (Number.isFinite(n) ? n : 0);
const axis = (n: number) => clamp(finite(n), -1, 1);
const wrap = (n: number) => ((n % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
const upright = (value: number, dt: number) => value * Math.max(0, 1 - dt * 5);

/** Boarding is possible only at the ground dock. Caller supplies a validated player pose. */
export const FLIGHT_RADIUS = 72;
/** Stable 16 m cell centre for transient scenery planning, independent of flight height. */
export function rocketSceneryCell(position: Vector3Like): Pick<Vector3Like, "x" | "z"> {
  return {
    x: Math.floor(position.x / 16) * 16 + 8,
    z: Math.floor(position.z / 16) * 16 + 8,
  };
}

export function boardRocket(
  dock: RocketDock,
  player: Vector3Like,
  clearanceY = dock.position.y + 24,
): RocketFlight | null {
  if (
    !dock.entityId ||
    !Number.isFinite(clearanceY) ||
    [dock.position, dock.exitPosition, player].some((p) => ![p.x, p.y, p.z].every(Number.isFinite))
  )
    return null;
  if (
    Math.hypot(player.x - dock.position.x, player.y - dock.position.y, player.z - dock.position.z) >
    5
  )
    return null;
  return {
    dock: {
      entityId: dock.entityId,
      position: { ...dock.position },
      exitPosition: { ...dock.exitPosition },
    },
    phase: "aboard",
    progress: 0,
    turn: 0,
    bank: 0,
    orbitAngle: 0,
    orbitHeight: 0,
    position: { ...dock.position },
    cruiseY: Math.max(dock.position.y + 24, clearanceY),
  };
}

/** One discrete command or a bounded UI tick, with no browser/physics dependency. */
export function advanceRocket(flight: RocketFlight, action: RocketAction): RocketFlight {
  if (action.type === "launch")
    return flight.phase === "aboard" || flight.phase === "landed"
      ? {
          ...flight,
          phase: "launch",
          progress: 0,
          turn: 0,
          bank: 0,
          orbitAngle: 0,
          orbitHeight: 0,
          position: { ...flight.dock.position },
          returnFrom: undefined,
        }
      : flight;
  if (action.type === "return")
    return flight.phase === "orbit"
      ? { ...flight, phase: "return", progress: 1, returnFrom: { ...flight.position } }
      : flight;
  const dt = clamp(finite(action.elapsed), 0, 0.1);
  if (!dt) return flight;
  switch (flight.phase) {
    case "aboard":
    case "landed":
      return flight;
    case "launch": {
      const progress = Math.min(1, flight.progress + dt / 4);
      // Straight vertical cartoon lift; steering becomes active when the world appears.
      return {
        ...flight,
        progress,
        phase: progress >= 1 ? "orbit" : "launch",
        position: {
          ...flight.dock.position,
          y: flight.dock.position.y + (flight.cruiseY - flight.dock.position.y) * progress,
        },
      };
    }
    case "orbit": {
      const horizontal = axis(action.input.horizontal),
        vertical = axis(action.input.vertical);
      const orbitHeight = clamp(flight.orbitHeight + vertical * dt * 0.7, -1, 1);
      const yaw = wrap(flight.orbitAngle + horizontal * dt * 1.8);
      const dx = flight.position.x - flight.dock.position.x + Math.sin(yaw) * dt * 12;
      const dz = flight.position.z - flight.dock.position.z + Math.cos(yaw) * dt * 12;
      const limit = Math.min(1, FLIGHT_RADIUS / Math.max(0.001, Math.hypot(dx, dz)));
      return {
        ...flight,
        position: {
          x: flight.dock.position.x + dx * limit,
          y: flight.cruiseY + orbitHeight * 6,
          z: flight.dock.position.z + dz * limit,
        },
        turn: clamp(flight.turn + horizontal * dt * 1.7, -1, 1),
        bank: clamp(upright(flight.bank, dt) + horizontal * dt * 3, -1, 1),
        orbitHeight,
        orbitAngle: yaw,
      };
    }
    case "return": {
      const progress = Math.max(0, flight.progress - dt / 4);
      if (progress === 0)
        return {
          ...flight,
          phase: "landed",
          progress: 0,
          turn: 0,
          bank: 0,
          orbitHeight: 0,
          position: { ...flight.dock.position },
          returnFrom: undefined,
        };
      const from = flight.returnFrom ?? flight.position;
      const dock = flight.dock.position;
      const horizontalProgress = clamp((progress - 0.5) * 2, 0, 1);
      const position = {
        x: dock.x + (from.x - dock.x) * horizontalProgress,
        z: dock.z + (from.z - dock.z) * horizontalProgress,
        y: dock.y + (from.y - dock.y) * Math.min(1, progress * 2),
      };
      return {
        ...flight,
        position,
        progress,
        bank: upright(flight.bank, dt),
        turn: upright(flight.turn, dt),
        orbitHeight: upright(flight.orbitHeight, dt),
      };
    }
  }
}

/** No exit while airborne, and return always reaches the same safe authored exit pose. */
export function rocketExit(flight: RocketFlight): Vector3Like | null {
  return flight.phase === "aboard" || flight.phase === "landed"
    ? { ...flight.dock.exitPosition }
    : null;
}
