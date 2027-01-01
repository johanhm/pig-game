import type {
  Vector3Like,
  VehicleEngineState,
  VehiclePhysicsConfig,
  WorldBounds,
  WorldInteractable,
} from "../model";
import { boundsContains, finitePosition, boundsOverlap } from "../world/spatial";
import {
  createDelivery,
  posePoint,
  type DeliveryRoute,
  type DeliveryState,
  type FarmVehiclePose,
  type TractorObservation,
  FARM_STOP_SPEED,
  TRACTOR_HITCH,
  TRAILER_HITCH,
} from "./tow";
import { advanceTimeTrial, type TimeTrialRoute, type TimeTrialState } from "./timeTrial";
import { neighborRaceWon, validWinningRaceMs } from "./neighborRace";

export interface FarmVehicleSite {
  readonly vehicleId: string;
  readonly boardId: string;
  readonly field: WorldBounds;
  readonly home: FarmVehiclePose;
  readonly trailerHome: FarmVehiclePose;
  readonly hayPickupDisplay: readonly (readonly [number, number, number])[];
  readonly hayDropDisplay: readonly (readonly [number, number, number])[];
  readonly deliveryRoute: DeliveryRoute;
  readonly raceRoute: TimeTrialRoute;
  readonly physics: VehiclePhysicsConfig;
  readonly terrainBacked?: boolean;
}
export interface FarmVehicleSession {
  readonly tractor: FarmVehiclePose;
  readonly delivery: DeliveryState;
  readonly race: TimeTrialState | null;
  /** Best successful neighbor lap; a trophy is earned once per adventure. */
  readonly winningRaceMs?: number;
  readonly occupied: boolean;
  readonly speed: number;
}
export interface FarmDriveInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}
export interface FarmFrameSnapshot {
  readonly observation: TractorObservation;
  readonly activity: { readonly delivery: DeliveryState; readonly race: TimeTrialState | null };
  readonly engine: VehicleEngineState | null;
}
export interface FarmVehicleLayerPort {
  readonly site: FarmVehicleSite;
  readonly session: FarmVehicleSession;
  readonly readSession: () => FarmVehicleSession;
  readonly readControls: () => FarmDriveInput;
  readonly commitFrame: (frame: FarmFrameSnapshot) => void;
  readonly focusPosition: Vector3Like;
  readonly paused?: boolean;
  readonly canOccupy?: (tractor: FarmVehiclePose, delivery: DeliveryState) => boolean;
  readonly interaction?: WorldInteractable;
  readonly onInteractableClick: (interaction: WorldInteractable) => void;
  readonly onLocalPose?: (
    position: Vector3Like,
    yaw: number,
    engine: VehicleEngineState | null,
  ) => void;
}
const validPose = (pose: FarmVehiclePose) =>
  finitePosition(pose.position) && Number.isFinite(pose.yaw);
const near = (a: Vector3Like, b: Vector3Like, r: number) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= r;
/** Conservative nominal visual footprint including decorative tires/hitch. */
export function farmFootprint(
  pose: FarmVehiclePose,
  kind: "tractor" | "trailer" | "trailer-bed",
): WorldBounds {
  const [minX, maxX, minZ, maxZ] =
    kind === "tractor"
      ? [-1.402, 1.402, -2.097, 2.202]
      : kind === "trailer"
        ? [-1.477, 1.477, -1.727, 2.532]
        : [-1.477, 1.477, -1.727, 1.36];
  const corners = [minX, maxX].flatMap((x) =>
    [minZ, maxZ].map((z) => posePoint(pose, { x, y: 0, z })),
  );
  return {
    minX: Math.min(...corners.map((p) => p.x)),
    maxX: Math.max(...corners.map((p) => p.x)),
    minZ: Math.min(...corners.map((p) => p.z)),
    maxZ: Math.max(...corners.map((p) => p.z)),
  };
}
const within = (box: WorldBounds, field: WorldBounds) =>
  box.minX >= field.minX &&
  box.maxX <= field.maxX &&
  box.minZ >= field.minZ &&
  box.maxZ <= field.maxZ;
export function farmFrameFits(
  site: FarmVehicleSite,
  tractor: FarmVehiclePose,
  delivery: DeliveryState,
): boolean {
  if (
    !validPose(tractor) ||
    !validPose(delivery.trailer.pose) ||
    Math.abs(tractor.position.y - site.home.position.y) > 0.01 ||
    Math.abs(delivery.trailer.pose.position.y - site.home.position.y) > 0.01
  )
    return false;
  if (
    delivery.trailer.attachedTo &&
    !near(posePoint(tractor, TRACTOR_HITCH), posePoint(delivery.trailer.pose, TRAILER_HITCH), 0.001)
  )
    return false;
  const vehicle = farmFootprint(tractor, "tractor"),
    trailer = farmFootprint(delivery.trailer.pose, "trailer");
  return (
    within(vehicle, site.field) &&
    within(trailer, site.field) &&
    (!delivery.trailer.attachedTo
      ? !boundsOverlap(vehicle, farmFootprint(delivery.trailer.pose, "trailer-bed"))
      : delivery.trailer.attachedTo === site.vehicleId)
  );
}
export function initialFarmVehicleSession(site: FarmVehicleSite): FarmVehicleSession {
  const delivery = createDelivery(site.trailerHome);
  if (!delivery || !farmFrameFits(site, site.home, delivery))
    throw new Error("Invalid authored farm activity dock");
  return {
    tractor: { position: { ...site.home.position }, yaw: site.home.yaw },
    delivery,
    race: null,
    occupied: false,
    speed: 0,
  };
}
/** An always-walkable adjacent standoff, not the solid vehicle center. */
export function farmBoardStandoff(
  site: FarmVehicleSite,
  session: FarmVehicleSession,
): Vector3Like | null {
  for (const x of [-2.45, 2.45]) {
    const p = posePoint(session.tractor, { x, y: 0, z: 0.18 });
    if (
      boundsContains(site.field, p) &&
      !boundsContains(farmFootprint(session.delivery.trailer.pose, "trailer"), p)
    )
      return p;
  }
  return null;
}
export function boardFarmVehicle(
  site: FarmVehicleSite,
  session: FarmVehicleSession,
  player: Vector3Like,
  canBoard: boolean,
): FarmVehicleSession {
  const standoff = farmBoardStandoff(site, session);
  if (
    !canBoard ||
    session.occupied ||
    !finitePosition(player) ||
    !standoff ||
    !near(player, standoff, 2.2) ||
    !farmFrameFits(site, session.tractor, session.delivery)
  )
    return session;
  return { ...session, occupied: true, speed: 0 };
}
export function exitFarmVehicle(
  site: FarmVehicleSite,
  session: FarmVehicleSession,
): { session: FarmVehicleSession; position: Vector3Like } | null {
  if (!session.occupied || Math.abs(session.speed) > FARM_STOP_SPEED) return null;
  const position = farmBoardStandoff(site, session);
  if (!position) return null;
  return {
    session: {
      ...session,
      occupied: false,
      speed: 0,
      race:
        session.race?.phase === "running" ? { ...session.race, phase: "cancelled" } : session.race,
    },
    position,
  };
}
export function acceptFarmFrame(
  site: FarmVehicleSite,
  session: FarmVehicleSession,
  frame: FarmFrameSnapshot,
): FarmVehicleSession {
  const { observation, activity } = frame;
  if (
    !session.occupied ||
    !observation.occupied ||
    observation.id !== site.vehicleId ||
    !Number.isFinite(observation.speed) ||
    !near(session.tractor.position, observation.pose.position, 3) ||
    !farmFrameFits(site, observation.pose, activity.delivery)
  )
    return session;
  // A frame cannot invent an activity or cargo transition; explicit commands own them.
  if (
    !session.race !== !activity.race ||
    (session.race &&
      activity.race &&
      (session.race.routeId !== activity.race.routeId ||
        session.race.competition !== activity.race.competition))
  )
    return session;
  if (
    activity.delivery.completed !== session.delivery.completed ||
    activity.delivery.trailer.cargo !== session.delivery.trailer.cargo ||
    activity.delivery.trailer.attachedTo !== session.delivery.trailer.attachedTo
  )
    return session;
  if (
    activity.delivery === session.delivery &&
    activity.race === session.race &&
    observation.speed === session.speed &&
    observation.pose.yaw === session.tractor.yaw &&
    near(session.tractor.position, observation.pose.position, 0)
  )
    return session;
  // Only a genuine running competitor lap advancing from its final expected
  // gate into a completed finish can award or improve the unique trophy.
  const victory =
    session.race?.phase === "running" &&
    session.race.cleared === site.raceRoute.checkpoints.length - 1 &&
    activity.race?.cleared === site.raceRoute.checkpoints.length &&
    activity.race.elapsedMs > session.race.elapsedMs &&
    activity.race.elapsedMs - session.race.elapsedMs <= 100.000001 &&
    neighborRaceWon(activity.race) &&
    advanceTimeTrial(
      session.race,
      site.raceRoute,
      observation,
      (activity.race.elapsedMs - session.race.elapsedMs) / 1000,
    ).phase === "finished";
  const winningRaceMs =
    victory && activity.race
      ? Math.min(session.winningRaceMs ?? Number.POSITIVE_INFINITY, activity.race.elapsedMs)
      : session.winningRaceMs;
  return {
    ...session,
    ...(winningRaceMs !== undefined ? { winningRaceMs } : {}),
    tractor: observation.pose,
    speed: observation.speed,
    delivery: activity.delivery,
    race: activity.race,
  };
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function decodePosition(value: unknown): Vector3Like | null {
  const p = record(value);
  if (!p || typeof p.x !== "number" || typeof p.y !== "number" || typeof p.z !== "number")
    return null;
  const clean = { x: p.x, y: p.y, z: p.z };
  return finitePosition(clean) ? clean : null;
}
function decodePose(value: unknown): FarmVehiclePose | null {
  const pose = record(value),
    position = decodePosition(pose?.position);
  return pose && position && typeof pose.yaw === "number" && Number.isFinite(pose.yaw)
    ? { position, yaw: pose.yaw }
    : null;
}
/** Optional persistence boundary for canonical save composition. Reload is always
 * parked and a previously running trial is cancelled, never resumed in motion. */
export function decodeFarmVehicleSession(
  value: unknown,
  site: FarmVehicleSite,
): FarmVehicleSession | null {
  const raw = record(value),
    tractor = decodePose(raw?.tractor),
    deliveryRaw = record(raw?.delivery),
    trailerRaw = record(deliveryRaw?.trailer),
    trailerPose = decodePose(trailerRaw?.pose);
  if (
    !raw ||
    !tractor ||
    !deliveryRaw ||
    !trailerRaw ||
    !trailerPose ||
    typeof deliveryRaw.completed !== "boolean" ||
    !(trailerRaw.attachedTo === null || trailerRaw.attachedTo === site.vehicleId) ||
    !(trailerRaw.cargo === "empty" || trailerRaw.cargo === "hay") ||
    (deliveryRaw.completed && trailerRaw.cargo !== "empty")
  )
    return null;
  const delivery: DeliveryState = {
    completed: deliveryRaw.completed,
    trailer: { pose: trailerPose, attachedTo: trailerRaw.attachedTo, cargo: trailerRaw.cargo },
  };
  if (!farmFrameFits(site, tractor, delivery)) return null;
  let race: TimeTrialState | null = null;
  if (raw.race !== null) {
    const r = record(raw.race),
      previous = decodePosition(r?.previous),
      count = site.raceRoute.checkpoints.length;
    if (
      !r ||
      !previous ||
      !boundsContains(site.field, previous) ||
      r.routeId !== site.raceRoute.id ||
      r.vehicleId !== site.vehicleId ||
      !(r.phase === "running" || r.phase === "finished" || r.phase === "cancelled") ||
      typeof r.elapsedMs !== "number" ||
      !Number.isFinite(r.elapsedMs) ||
      r.elapsedMs < 0 ||
      typeof r.cleared !== "number" ||
      !Number.isInteger(r.cleared) ||
      r.cleared < 0 ||
      r.cleared > count ||
      (r.phase === "finished") !== (r.cleared === count)
    )
      return null;
    race = {
      previous,
      routeId: r.routeId,
      vehicleId: r.vehicleId,
      phase: r.phase === "running" ? "cancelled" : r.phase,
      elapsedMs: r.elapsedMs,
      cleared: r.cleared,
      ...(r.competition === true ? { competition: true as const } : {}),
    };
  }
  // Absent field is the existing V1 save contract. Invalid optional trophy
  // metadata never creates a reward or threatens the player's old tractor save.
  return {
    tractor,
    delivery,
    race,
    occupied: false,
    speed: 0,
    ...(validWinningRaceMs(raw.winningRaceMs) ? { winningRaceMs: raw.winningRaceMs } : {}),
  };
}
