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
export function boardRocket(dock: RocketDock, player: Vector3Like): RocketFlight | null {
  if (
    !dock.entityId ||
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
  };
}

/** One discrete command or a bounded UI tick, with no browser/physics dependency. */
export function advanceRocket(flight: RocketFlight, action: RocketAction): RocketFlight {
  if (action.type === "launch")
    return flight.phase === "aboard" || flight.phase === "landed"
      ? { ...flight, phase: "launch", progress: 0, turn: 0, bank: 0, orbitAngle: 0, orbitHeight: 0 }
      : flight;
  if (action.type === "return")
    return flight.phase === "orbit" ? { ...flight, phase: "return", progress: 1 } : flight;
  const dt = clamp(finite(action.elapsed), 0, 0.1);
  if (!dt) return flight;
  switch (flight.phase) {
    case "aboard":
    case "landed":
      return flight;
    case "launch": {
      const progress = Math.min(1, flight.progress + dt / 4);
      // Straight vertical cartoon lift; steering becomes active when the world appears.
      return { ...flight, progress, phase: progress >= 1 ? "orbit" : "launch" };
    }
    case "orbit": {
      const horizontal = axis(action.input.horizontal),
        vertical = axis(action.input.vertical);
      return {
        ...flight,
        turn: clamp(flight.turn + horizontal * dt * 1.7, -1, 1),
        bank: clamp(upright(flight.bank, dt) + horizontal * dt * 3, -1, 1),
        orbitHeight: clamp(flight.orbitHeight + vertical * dt * 0.7, -1, 1),
        orbitAngle: wrap(flight.orbitAngle + (0.16 + horizontal * 0.8) * dt),
      };
    }
    case "return": {
      const progress = Math.max(0, flight.progress - dt / 4);
      if (progress === 0)
        return { ...flight, phase: "landed", progress: 0, turn: 0, bank: 0, orbitHeight: 0 };
      return {
        ...flight,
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
