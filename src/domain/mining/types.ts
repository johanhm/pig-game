import type { CellCoord, TerrainJournal } from "../terrain";
import type { TerrainAuthority, TerrainIdentity } from "../world/terrainAuthority";
export type MiningPosition = readonly [number, number, number];
export interface MiningWorld {
  readonly spec: TerrainIdentity;
  /** V2 must supply its verified composed authority. Raw V1 callers remain compatible. */
  readonly authority?: TerrainAuthority;
  readonly journal: TerrainJournal;
  /** Persisted append-only resource ledger. Inventory is a separate application concern. */
  readonly resourceClaims: readonly string[];
}
export interface MiningAccess {
  /** Both logical/collision occupancy and visible terrain must be ready at this revision.
   * The adapter may promote unaffected chunks only after proving their deltas unchanged. */
  readonly readyRevisions: Readonly<Record<string, number>>;
  /** Optional explicit guard for recovery/story anchors, using terrainCellId. */
  readonly protectedCellIds?: ReadonlySet<string>;
  readonly protectedCell?: (cell: CellCoord) => boolean;
  /** Nonterrain object/actor occupancy is impassable, never excavatable or support. */
  readonly blockedCell?: (cell: CellCoord) => boolean;
  /** Optional stricter walking-avatar stance proof after spherical clearance. */
  readonly acceptExit?: (center: MiningPosition) => "safe" | "blocked" | "unready";
}
export interface ResourceGrant {
  readonly id: string;
  readonly material: "soil" | "stone" | "gem" | "wood";
}
export type MiningStatus =
  "removed" | "blocked" | "waiting-chunks" | "out-of-reach" | "wrong-tool" | "already-removed";
export interface MiningResult {
  readonly world: MiningWorld;
  readonly status: MiningStatus;
  readonly dirtyChunks: readonly string[];
  readonly grants: readonly ResourceGrant[];
  readonly changedCells: readonly CellCoord[];
}
export interface DrillState {
  /** Body center; the rendering adapter offsets its ground-pivot model. */
  readonly position: MiningPosition;
  readonly heading: MiningPosition;
  readonly recallAnchor: MiningPosition;
  readonly recallHeading: MiningPosition;
  readonly mode: "parked" | "driving" | "falling";
  readonly fallTicks: number;
  readonly occupied: boolean;
}
export interface DrillInput {
  readonly direction: MiningPosition;
  readonly throttle: -1 | 0 | 1;
  readonly dig: boolean;
}
export type DrillStatus =
  | "parked"
  | "boarded"
  | "moved"
  | "excavating"
  | "falling"
  | "landed"
  | "blocked"
  | "waiting-chunks"
  | "recalled"
  | "exited"
  | "no-safe-exit";
export interface DrillResult {
  readonly state: DrillState;
  readonly world: MiningWorld;
  readonly status: DrillStatus;
  readonly dirtyChunks: readonly string[];
  readonly grants: readonly ResourceGrant[];
  readonly changedCells: readonly CellCoord[];
  readonly exitPosition?: MiningPosition;
}
