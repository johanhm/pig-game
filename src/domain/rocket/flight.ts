import type { Vector3Like } from "../model";

/** A cheerful fictional arcade ride, not a physical spacecraft simulation. */
export type RocketPhase = "aboard" | "launch" | "cruise" | "climb" | "orbit" | "return" | "landed";
export interface RocketDock {
  readonly entityId: string;
  readonly position: Vector3Like;
  readonly exitPosition: Vector3Like;
}
interface OrbitReturn {
  readonly angle: number;
  readonly latitude: number;
}
export interface RocketFlight {
  readonly dock: RocketDock;
  readonly phase: RocketPhase;
  readonly progress: number;
  readonly turn: number;
  readonly bank: number;
  readonly orbitAngle: number;
  readonly orbitLatitude: number;
  readonly orbitLaps: number;
  readonly orbitHeight: number;
  /** Ground-world proxy. In space x/z stay at the dock; the altitude is still continuous. */
  readonly position: Vector3Like;
  readonly cruiseY: number;
  readonly climbFrom?: Vector3Like;
  readonly returnFrom?: Vector3Like;
  readonly returnOrbitFrom?: OrbitReturn;
}
export interface FlightInput {
  readonly horizontal: number;
  readonly vertical: number;
}
export type RocketAction =
  | { type: "launch" }
  | { type: "climb" }
  | { type: "return" }
  | { type: "tick"; elapsed: number; input: FlightInput };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const finite = (n: number) => (Number.isFinite(n) ? n : 0);
const axis = (n: number) => clamp(finite(n), -1, 1);
const TAU = 2 * Math.PI;
const wrap = (n: number) => ((n % TAU) + TAU) % TAU;
const upright = (value: number, dt: number) => value * Math.max(0, 1 - dt * 5);
const smooth = (n: number) => n * n * (3 - 2 * n);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const highAltitudeLerp = (a: number, b: number, t: number) =>
  t === 0 ? a : t === 1 ? b : Math.exp(lerp(Math.log(a), Math.log(b), t));

export const FLIGHT_RADIUS = 72;
/** A compact storybook globe; these are made-up game distances, not Earth physics. */
export const STORYBOOK_PLANET_RADIUS = 500_000;
export const ORBIT_MIN_ALTITUDE = 80_000;
export const ORBIT_START_ALTITUDE = 120_000;
export const ORBIT_MAX_ALTITUDE = 1_000_000;
const SHELL_TRANSITION = 0.36;
const RETURN_ABOVE_DOCK = 0.65;
const CLIMB_SECONDS = 8;
const SPACE_RETURN_SECONDS = 12;

/** Stable 16 m cell centre for transient scenery planning, independent of flight height. */
export function rocketSceneryCell(position: Vector3Like): Pick<Vector3Like, "x" | "z"> {
  return {
    x: Math.floor(position.x / 16) * 16 + 8,
    z: Math.floor(position.z / 16) * 16 + 8,
  };
}

export function rocketAltitude(flight: RocketFlight) {
  return Math.max(0, flight.position.y - flight.dock.position.y);
}
function shellEntryHeight(flight: RocketFlight) {
  return Math.max(130, flight.cruiseY - flight.dock.position.y + 95);
}

/** Only the nearby flight uses the infinite planar terrain. The second space
 * chart uses the dock as the globe's launch reference, not a global terrain map. */
export function rocketUsesOrbitalView(flight: RocketFlight): boolean {
  return (
    flight.phase === "orbit" ||
    (flight.phase === "climb" && flight.progress >= SHELL_TRANSITION) ||
    (flight.phase === "return" && !!flight.returnOrbitFrom && flight.progress >= SHELL_TRANSITION)
  );
}

/** Clouds obscure the chart handoff in both directions. No opaque loading menu. */
export function rocketAtmosphereOpacity(flight: RocketFlight): number {
  if (flight.phase !== "climb" && !(flight.phase === "return" && flight.returnOrbitFrom)) return 0;
  return clamp(1 - Math.abs(flight.progress - SHELL_TRANSITION) / 0.065, 0, 1);
}

/** The craft actually travels on a finite spherical shell in its orbital chart.
 * This is a geometric map for the game, not a gravitational flight model. */
export function rocketOrbitalPosition(flight: RocketFlight): Vector3Like {
  const radius = STORYBOOK_PLANET_RADIUS + rocketAltitude(flight);
  const angle = rocketUsesOrbitalView(flight) ? flight.orbitAngle : 0;
  const latitude = rocketUsesOrbitalView(flight) ? flight.orbitLatitude : 0;
  return {
    x: radius * Math.cos(latitude) * Math.sin(angle),
    y: radius * Math.sin(latitude),
    z: radius * Math.cos(latitude) * Math.cos(angle),
  };
}
function orbitAltitude(height: number) {
  return height < 0
    ? lerp(ORBIT_START_ALTITUDE, ORBIT_MIN_ALTITUDE, -height)
    : lerp(ORBIT_START_ALTITUDE, ORBIT_MAX_ALTITUDE, height);
}

/** Boarding is possible only at the ground dock. Caller supplies a validated player pose. */
export function boardRocket(
  dock: RocketDock,
  player: Vector3Like,
  clearanceY = dock.position.y + 24,
): RocketFlight | null {
  if (
    !dock.entityId ||
    !Number.isFinite(clearanceY) ||
    clearanceY - dock.position.y >= ORBIT_MIN_ALTITUDE / 2 ||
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
    orbitLatitude: 0,
    orbitLaps: 0,
    orbitHeight: 0,
    position: { ...dock.position },
    cruiseY: Math.max(dock.position.y + 24, clearanceY),
  };
}

function beginClimb(flight: RocketFlight): RocketFlight {
  return {
    ...flight,
    phase: "climb",
    progress: 0,
    turn: 0,
    bank: 0,
    orbitAngle: 0,
    orbitLatitude: 0,
    orbitLaps: 0,
    orbitHeight: 0,
    climbFrom: { ...flight.position },
  };
}

function landed(flight: RocketFlight): RocketFlight {
  return {
    ...flight,
    phase: "landed",
    progress: 0,
    turn: 0,
    bank: 0,
    orbitAngle: 0,
    orbitLatitude: 0,
    orbitHeight: 0,
    position: { ...flight.dock.position },
    climbFrom: undefined,
    returnFrom: undefined,
    returnOrbitFrom: undefined,
  };
}

/** One discrete command or a bounded UI tick, with no browser/physics dependency. */
export function advanceRocket(flight: RocketFlight, action: RocketAction): RocketFlight {
  if (action.type === "launch")
    return flight.phase === "aboard" || flight.phase === "landed"
      ? { ...landed(flight), phase: "launch", orbitLaps: 0 }
      : flight;
  if (action.type === "climb") return flight.phase === "cruise" ? beginClimb(flight) : flight;
  if (action.type === "return")
    return flight.phase === "cruise" || flight.phase === "orbit"
      ? {
          ...flight,
          phase: "return",
          progress: 1,
          returnFrom: { ...flight.position },
          returnOrbitFrom:
            flight.phase === "orbit"
              ? {
                  angle: flight.orbitAngle > Math.PI ? flight.orbitAngle - TAU : flight.orbitAngle,
                  latitude: flight.orbitLatitude,
                }
              : undefined,
        }
      : flight;
  const dt = clamp(finite(action.elapsed), 0, 0.1);
  if (!dt) return flight;
  const dock = flight.dock.position;
  switch (flight.phase) {
    case "aboard":
    case "landed":
      return flight;
    case "launch": {
      const progress = Math.min(1, flight.progress + dt / 4);
      return {
        ...flight,
        progress,
        phase: progress >= 1 ? "cruise" : "launch",
        position: { ...dock, y: lerp(dock.y, flight.cruiseY, smooth(progress)) },
      };
    }
    case "cruise": {
      const horizontal = axis(action.input.horizontal),
        vertical = axis(action.input.vertical);
      const orbitHeight = clamp(flight.orbitHeight + vertical * dt * 0.55, -1, 1);
      const yaw = wrap(flight.orbitAngle + horizontal * dt * 1.8);
      const dx = flight.position.x - dock.x + Math.sin(yaw) * dt * 12;
      const dz = flight.position.z - dock.z + Math.cos(yaw) * dt * 12;
      const limit = Math.min(1, FLIGHT_RADIUS / Math.max(0.001, Math.hypot(dx, dz)));
      const local = {
        ...flight,
        position: {
          x: dock.x + dx * limit,
          y: flight.cruiseY + orbitHeight * 6,
          z: dock.z + dz * limit,
        },
        turn: clamp(flight.turn + horizontal * dt * 1.7, -1, 1),
        bank: clamp(upright(flight.bank, dt) + horizontal * dt * 3, -1, 1),
        orbitHeight,
        orbitAngle: yaw,
      };
      // The visible higher control can take the craft all the way to space.
      return vertical > 0 && orbitHeight === 1 ? beginClimb(local) : local;
    }
    case "climb": {
      const progress = Math.min(1, flight.progress + dt / CLIMB_SECONDS);
      const from = flight.climbFrom ?? flight.position;
      const entry = shellEntryHeight(flight);
      const low = smooth(clamp(progress / SHELL_TRANSITION, 0, 1));
      const high = smooth(clamp((progress - SHELL_TRANSITION) / (1 - SHELL_TRANSITION), 0, 1));
      const altitude =
        progress < SHELL_TRANSITION
          ? lerp(from.y - dock.y, entry, low)
          : highAltitudeLerp(entry, ORBIT_START_ALTITUDE, high);
      return {
        ...flight,
        phase: progress === 1 ? "orbit" : "climb",
        progress,
        position: {
          x: lerp(from.x, dock.x, low),
          y: dock.y + altitude,
          z: lerp(from.z, dock.z, low),
        },
        climbFrom: progress === 1 ? undefined : from,
      };
    }
    case "orbit": {
      const horizontal = axis(action.input.horizontal),
        vertical = axis(action.input.vertical);
      const height = clamp(flight.orbitHeight + vertical * dt * 0.27, -1, 1);
      // The toy flies continually around the globe, and steering changes the
      // heading/latitude; slowing down cannot stop its orbital progression.
      const angle = flight.orbitAngle + (0.25 + horizontal * 0.1) * dt;
      return {
        ...flight,
        position: { ...dock, y: dock.y + orbitAltitude(height) },
        turn: clamp(flight.turn + horizontal * dt * 1.7, -1, 1),
        bank: clamp(upright(flight.bank, dt) + horizontal * dt * 3, -1, 1),
        orbitHeight: height,
        orbitAngle: wrap(angle),
        orbitLatitude: clamp(flight.orbitLatitude + horizontal * dt * 0.25, -0.75, 0.75),
        orbitLaps: flight.orbitLaps + (angle >= TAU ? 1 : 0),
      };
    }
    case "return": {
      const space = flight.returnOrbitFrom;
      const progress = Math.max(0, flight.progress - dt / (space ? SPACE_RETURN_SECONDS : 4));
      if (progress === 0) return landed(flight);
      const from = flight.returnFrom ?? flight.position;
      if (space) {
        const home = smooth(clamp((progress - RETURN_ABOVE_DOCK) / (1 - RETURN_ABOVE_DOCK), 0, 1));
        const altitude =
          progress >= RETURN_ABOVE_DOCK
            ? from.y - dock.y
            : progress >= SHELL_TRANSITION
              ? highAltitudeLerp(
                  shellEntryHeight(flight),
                  from.y - dock.y,
                  smooth((progress - SHELL_TRANSITION) / (RETURN_ABOVE_DOCK - SHELL_TRANSITION)),
                )
              : shellEntryHeight(flight) * smooth(progress / SHELL_TRANSITION);
        return {
          ...flight,
          position: { ...dock, y: dock.y + altitude },
          progress,
          orbitAngle: wrap(space.angle * home),
          orbitLatitude: space.latitude * home,
          bank: upright(flight.bank, dt),
          turn: upright(flight.turn, dt),
          orbitHeight: upright(flight.orbitHeight, dt),
        };
      }
      const horizontalProgress = clamp((progress - 0.5) * 2, 0, 1);
      return {
        ...flight,
        position: {
          x: lerp(dock.x, from.x, horizontalProgress),
          z: lerp(dock.z, from.z, horizontalProgress),
          y: lerp(dock.y, from.y, Math.min(1, progress * 2)),
        },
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
