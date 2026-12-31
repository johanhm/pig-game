import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import type { MeshTicket } from "./meshQueue";
import type { TerrainMeshJob, TerrainMeshReply } from "./terrainMeshJob";
export type TerrainWorkerMessage =
  | { readonly type: "initialize"; readonly descriptor: TerrainDescriptor }
  | { readonly type: "mesh"; readonly ticket: MeshTicket<TerrainMeshJob> };
export type TerrainWorkerReply =
  | { readonly type: "initialized" }
  | { readonly type: "initialization-error"; readonly message: string }
  | { readonly type: "mesh"; readonly reply: TerrainMeshReply };
