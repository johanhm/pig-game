import type { Vector3Like } from "../model";
/** Nominal game coordinates only; simple articulation for a storybook farm. */
export interface FarmVehiclePose {
  readonly position: Vector3Like;
  readonly yaw: number;
}
export interface TrailerState {
  readonly pose: FarmVehiclePose;
  readonly attachedTo: string | null;
  readonly cargo: "empty" | "hay";
}
export interface DeliveryState {
  readonly trailer: TrailerState;
  readonly completed: boolean;
}
export interface FarmZone {
  readonly center: Vector3Like;
  readonly radius: number;
}
export interface DeliveryRoute {
  readonly load: FarmZone;
  readonly drop: FarmZone;
}
export interface TractorObservation {
  readonly id: string;
  readonly pose: FarmVehiclePose;
  readonly speed: number;
  readonly occupied: boolean;
}
export const FARM_STOP_SPEED = 0.22;
export const TRACTOR_HITCH = { x: 0, y: 0.58, z: -2.04 } as const;
export const TRAILER_HITCH = { x: 0, y: 0.58, z: 2.45 } as const;
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const validPos = (p: Vector3Like) => [p.x, p.y, p.z].every(Number.isFinite);
const validPose = (p: FarmVehiclePose) => validPos(p.position) && Number.isFinite(p.yaw);
const goodVehicle = (v: TractorObservation) =>
  v.occupied && !!v.id && validPose(v.pose) && Number.isFinite(v.speed);
const near = (p: Vector3Like, z: FarmZone) =>
  Number.isFinite(z.radius) &&
  z.radius > 0 &&
  validPos(p) &&
  validPos(z.center) &&
  Math.hypot(p.x - z.center.x, p.y - z.center.y, p.z - z.center.z) <= z.radius;
export function posePoint(pose: FarmVehiclePose, local: Vector3Like): Vector3Like {
  const c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw);
  return {
    x: pose.position.x + local.x * c + local.z * s,
    y: pose.position.y + local.y,
    z: pose.position.z - local.x * s + local.z * c,
  };
}
function alignToHitch(tractor: FarmVehiclePose, yaw: number): FarmVehiclePose {
  const hitch = posePoint(tractor, TRACTOR_HITCH),
    offset = posePoint({ position: { x: 0, y: 0, z: 0 }, yaw }, TRAILER_HITCH);
  return { yaw, position: { x: hitch.x - offset.x, y: hitch.y - offset.y, z: hitch.z - offset.z } };
}
export function createDelivery(trailerPose: FarmVehiclePose): DeliveryState | null {
  return validPose(trailerPose)
    ? {
        trailer: {
          pose: { position: { ...trailerPose.position }, yaw: trailerPose.yaw },
          attachedTo: null,
          cargo: "empty",
        },
        completed: false,
      }
    : null;
}
export type DeliveryAction =
  | { type: "attach"; vehicle: TractorObservation }
  | { type: "detach"; vehicle: TractorObservation }
  | { type: "move"; vehicle: TractorObservation }
  | { type: "load"; vehicle: TractorObservation; route: DeliveryRoute }
  | { type: "deliver"; vehicle: TractorObservation; route: DeliveryRoute };
/** Validated accepted vehicle observations; never a second movement engine. */
export function updateDelivery(state: DeliveryState, action: DeliveryAction): DeliveryState {
  const vehicle = action.vehicle;
  if (!goodVehicle(vehicle)) return state;
  const trailer = state.trailer,
    stopped = Math.abs(vehicle.speed) <= FARM_STOP_SPEED;
  if (action.type === "attach") {
    const hitch = posePoint(vehicle.pose, TRACTOR_HITCH),
      tongue = posePoint(trailer.pose, TRAILER_HITCH);
    if (
      trailer.attachedTo !== null ||
      !stopped ||
      Math.hypot(hitch.x - tongue.x, hitch.y - tongue.y, hitch.z - tongue.z) > 0.85 ||
      Math.abs(angleDelta(trailer.pose.yaw, vehicle.pose.yaw)) > Math.PI / 3
    )
      return state;
    return {
      ...state,
      trailer: {
        ...trailer,
        attachedTo: vehicle.id,
        pose: alignToHitch(vehicle.pose, trailer.pose.yaw),
      },
    };
  }
  if (trailer.attachedTo !== vehicle.id) return state;
  if (action.type === "detach")
    return stopped ? { ...state, trailer: { ...trailer, attachedTo: null } } : state;
  if (action.type === "move") {
    const hitch = posePoint(vehicle.pose, TRACTOR_HITCH),
      dx = hitch.x - trailer.pose.position.x,
      dz = hitch.z - trailer.pose.position.z;
    const look = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : trailer.pose.yaw;
    const yaw =
      vehicle.pose.yaw +
      Math.max(-Math.PI / 3, Math.min(Math.PI / 3, angleDelta(look, vehicle.pose.yaw)));
    const pose = alignToHitch(vehicle.pose, yaw);
    if (
      pose.yaw === trailer.pose.yaw &&
      pose.position.x === trailer.pose.position.x &&
      pose.position.y === trailer.pose.position.y &&
      pose.position.z === trailer.pose.position.z
    )
      return state;
    return { ...state, trailer: { ...trailer, pose } };
  }
  if (!stopped || state.completed) return state;
  if (
    action.type === "load" &&
    trailer.cargo === "empty" &&
    near(trailer.pose.position, action.route.load)
  )
    return { ...state, trailer: { ...trailer, cargo: "hay" } };
  if (
    action.type === "deliver" &&
    trailer.cargo === "hay" &&
    near(trailer.pose.position, action.route.drop)
  )
    return { ...state, completed: true, trailer: { ...trailer, cargo: "empty" } };
  return state;
}
