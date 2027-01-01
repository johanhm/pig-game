import type { BuildPreview } from "../construction";
import type { DrillInput, DrillState, MiningPosition } from "../mining";
import type { CellCoord } from "../terrain";
import type { WorldObjectDelta } from "./persistence";
import type { CoordinateTuple } from "./types";

/** Explicit gameplay lease. Aim mode owns world clicks but is not a modal;
 * the Build/Scanner panel is a separate shell owner and pauses driving. */
export type MiningRuntimeMode = "none" | "drill" | "build-aim" | "build" | "scanner";
export interface MiningObstacleVolume {
  readonly entityId: string;
  readonly min: CoordinateTuple;
  readonly max: CoordinateTuple;
  readonly kind: "actor" | "vehicle" | "world";
}
export interface MiningRuntimeFrame {
  readonly dt: number;
  readonly feet: CoordinateTuple;
  /** Exact visible AND logical occupancy revisions from the terrain owner. */
  readonly readyRevisions: Readonly<Record<string, number>>;
  readonly input: DrillInput | null;
  /** Actual moving actor/vehicle volumes, not visual mesh ray intersections. */
  readonly dynamicObstacles?: readonly MiningObstacleVolume[];
}
export interface MiningRuntimeTarget {
  readonly origin: CoordinateTuple;
  readonly cell: CellCoord;
  readonly readyRevisions: Readonly<Record<string, number>>;
}
/** Read-only snapshot of nonterrain hand-tool obstacles and protected support. */
export interface MiningHandTargetAccess {
  blockedCell(cell: CellCoord): boolean;
  protectedCell(cell: CellCoord): boolean;
}
export interface MiningRuntimePose {
  readonly position: MiningPosition;
  readonly heading: MiningPosition;
  readonly moving: -1 | 0 | 1;
  readonly drilling: boolean;
}
/** Storage-free renderer-facing port with a synchronous lease. The App owns
 * the controller/session and the only Canvas. Renderer cannot grant resources,
 * update a vehicle pose directly, or invent a terrain readiness revision. */
export interface MiningRuntimePort {
  readonly mode: MiningRuntimeMode;
  readonly drill: DrillState;
  readonly pose: MiningRuntimePose;
  readonly focusOverride: CoordinateTuple | null;
  readonly objects: readonly WorldObjectDelta[];
  readonly removedEntityIds: ReadonlySet<string>;
  readonly preview: BuildPreview | null;
  ownsInput(): boolean;
  /** Actual nonterrain collision only. Avatar/Volvo may wrap their movement
   * reader with this; never replace the raw terrain sampler/readiness. */
  walkBlockedCell(cell: CellCoord, excludeEntityId?: string): boolean;
  /** Null means the authoritative terrain/ledger is unavailable or busy. */
  handTargetAccess(ready: Readonly<Record<string, number>>): MiningHandTargetAccess | null;
  onFrame(frame: MiningRuntimeFrame): void;
  onBoard(): void;
  onTerrainTarget(target: MiningRuntimeTarget): boolean;
  onBuildObject(entityId: string): boolean;
  onTree(entityId: string): boolean;
}
