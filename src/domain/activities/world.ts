import type { OrchardPickMode } from "./orchardPicking";
import type { MushroomProgress } from "./mushrooms";
import { orchardAppleId } from "./orchard";
import type { AnimalCareProgress } from "./animalCare";
import type { PantryProgress } from "./pantry";
import type { Vector3Like, WorldBounds, WorldVehiclePose } from "../model";
import type { PlaygroundDefinition, PlaygroundInput, PlaygroundState } from "../playground/types";
import type { GardenSession } from "./garden";
import type { ActivityId } from "./index";
export const giantPlaygroundId = "giant-collection-ball" as const;
export const workshopId = "woodshop" as const;
export type WorldActivityId =
  ActivityId | typeof giantPlaygroundId | typeof workshopId | typeof orchardAppleId;
export interface WorldActivityTarget {
  readonly id: WorldActivityId;
  readonly label: string;
  readonly position: Vector3Like;
  readonly yaw?: number;
  readonly approach: Vector3Like;
  readonly nodeId: string;
  readonly anchorId: string;
  readonly radius: number;
  readonly reserved: WorldBounds | null;
  readonly existingProp?: boolean;
}
export interface WorldPlayground {
  readonly origin: Vector3Like;
  readonly yaw: number;
  readonly definition: PlaygroundDefinition;
  readonly bounds: WorldBounds;
}
export interface ActivityWorldView {
  readonly targets: readonly WorldActivityTarget[];
  readonly playground: WorldPlayground;
  readonly playerPosition: Vector3Like;
  readonly vehicle: WorldVehiclePose | null;
}
export interface PlaygroundHud {
  readonly collected: number;
  readonly total: number;
  readonly diameter: number;
  readonly bounces: number;
  readonly hayBumps: number;
  readonly bucketBumps: number;
  readonly greetings: number;
}
export interface ActivityRuntimeView {
  readonly world: ActivityWorldView;
  readonly garden?: GardenSession;
  readonly pantry?: PantryProgress;
  readonly care?: AnimalCareProgress;
  readonly mushrooms?: MushroomProgress;
  readonly sharedTreePlanted?: boolean;
  readonly activeId: WorldActivityId | null;
  readonly orchardMode?: OrchardPickMode;
  readonly orchardCanHelp?: boolean;
  readonly discoveryEnabled: boolean;
  readonly resetVersion: number;
  readonly touchInput: PlaygroundInput;
}
/** Shared explicit UI/runtime callbacks: no story action or hidden teleport. */
export interface ActivityRuntimeCallbacks {
  readonly isInputOwner: (id: WorldActivityId) => boolean;
  readonly onStart: (
    id: WorldActivityId,
    position: Vector3Like,
    occupied: boolean,
    asksJohan?: boolean,
  ) => boolean;
  readonly onExit: () => void;
  readonly onReset: () => void;
  readonly onHud: (hud: PlaygroundHud) => void;
  readonly onOrchardComplete?: (run: number) => void;
}
export type ActivityRuntimeProps = ActivityRuntimeView & ActivityRuntimeCallbacks;
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
const finite = (p: Vector3Like) =>
  Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
export function worldToPlayground(
  world: WorldPlayground,
  p: Vector3Like,
): readonly [number, number] {
  const c = Math.cos(world.yaw),
    s = Math.sin(world.yaw),
    x = p.x - world.origin.x,
    z = p.z - world.origin.z;
  return [c * x - s * z, s * x + c * z];
}
export function playgroundToWorld(
  world: WorldPlayground,
  p: readonly [number, number],
  y = 0,
): Vector3Like {
  const c = Math.cos(world.yaw),
    s = Math.sin(world.yaw);
  return {
    x: world.origin.x + c * p[0] + s * p[1],
    y: world.origin.y + y,
    z: world.origin.z - s * p[0] + c * p[1],
  };
}
export function playgroundInputToLocal(
  world: WorldPlayground,
  input: PlaygroundInput,
): PlaygroundInput {
  const c = Math.cos(world.yaw),
    s = Math.sin(world.yaw);
  return { x: c * input.x - s * input.z, z: s * input.x + c * input.z };
}
export function vehicleBlocksActivity(
  view: ActivityWorldView,
  target: WorldActivityTarget,
): boolean {
  const car = view.vehicle;
  if (!car) return false;
  if (car.occupied) return true;
  if (target.id === giantPlaygroundId) {
    const b = view.playground.bounds,
      p = car.position,
      margin = 1.8;
    return (
      p.x >= b.minX - margin &&
      p.x <= b.maxX + margin &&
      p.z >= b.minZ - margin &&
      p.z <= b.maxZ + margin
    );
  }
  return (
    distance(car.position, target.approach) < 2.1 || distance(car.position, target.position) < 2.1
  );
}
export function canStartWorldActivity(
  view: ActivityWorldView,
  id: WorldActivityId,
  position: Vector3Like,
  occupied = false,
): boolean {
  const target = view.targets.find((t) => t.id === id);
  return (
    !!target &&
    !occupied &&
    finite(position) &&
    Math.abs(position.y - target.approach.y) <= 1.4 &&
    !vehicleBlocksActivity(view, target) &&
    distance(position, target.approach) <= target.radius
  );
}
export function findNearbyWorldActivity(
  view: ActivityWorldView,
  position: Vector3Like,
  occupied = false,
): WorldActivityTarget | null {
  return (
    view.targets
      .filter((target) => canStartWorldActivity(view, target.id, position, occupied))
      .sort(
        (a, b) =>
          distance(a.approach, position) - distance(b.approach, position) ||
          a.id.localeCompare(b.id),
      )[0] ?? null
  );
}
export function isActivityVisible(target: WorldActivityTarget, position: Vector3Like): boolean {
  return finite(position) && distance(target.approach, position) < 42;
}
export function activityHud(def: PlaygroundDefinition, state: PlaygroundState): PlaygroundHud {
  return {
    collected: state.collected.length,
    total: def.toys.length,
    diameter: Math.round(state.ball.radius * 200) / 100,
    bounces: state.bounces,
    hayBumps: state.hay.bumps,
    bucketBumps: state.buckets.bumps,
    greetings: state.animal.greetings,
  };
}
