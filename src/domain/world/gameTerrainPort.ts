import type { MiningTool } from "../mining";
import type { CellCoord } from "../terrain";
import type { WorldBounds } from "../model";
import type { TerrainAuthority } from "./terrainAuthority";
import type { TerrainDescriptor } from "./terrainDescriptor";
import type { LoadedTerrainSubset } from "./terrainMutation";
import type { CoordinateTuple } from "./types";
import type { TerrainReader } from "./terrainCollision";

/** Explicit storage-free rendering port for the real game's one terrain owner. */
export interface GameTerrainPort {
  readonly authority: TerrainAuthority;
  readonly descriptor: TerrainDescriptor;
  readonly subset: LoadedTerrainSubset | null;
  readonly dirtyChunks?: readonly string[];
  readonly editedColumns: ReadonlySet<string>;
  readonly editedColumnsComplete: boolean;
  readonly excludedBounds: readonly WorldBounds[];
  readonly tool: MiningTool | null;
  readonly protectedCellIds: ReadonlySet<string>;
  readonly onNeedChunks: (keys: readonly string[]) => void;
  readonly onRead: (reader: TerrainReader | null) => void;
  readonly onReady: (ready: boolean, revision: number, drawable: number) => void;
  readonly onToolTarget: (ready: boolean) => void;
  readonly onToolNotice: (message: string) => void;
  readonly onDig: (
    origin: CoordinateTuple,
    target: CellCoord,
    tool: MiningTool,
    ready: Readonly<Record<string, number>>,
  ) => void;
}
