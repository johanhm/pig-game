import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import type { DistantReliefBuffers } from "./distantTerrainRelief";
export interface DistantWorkerRequest {
  readonly token: number;
  readonly signature: string;
  readonly focus: readonly [number, number];
  readonly nearOwnedColumns: readonly string[];
  readonly editedColumns: readonly string[];
  readonly radius: number;
  readonly mobile: boolean;
}
export type DistantWorkerMessage =
  | { readonly type: "initialize"; readonly descriptor: TerrainDescriptor }
  | { readonly type: "build"; readonly request: DistantWorkerRequest };
export type DistantWorkerReply =
  | { readonly type: "initialized" }
  | { readonly type: "initialization-error"; readonly message: string }
  | {
      readonly type: "result";
      readonly token: number;
      readonly signature: string;
      readonly data: DistantReliefBuffers;
    }
  | {
      readonly type: "error";
      readonly token: number;
      readonly signature: string;
      readonly message: string;
    };
