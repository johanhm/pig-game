/// <reference lib="webworker" />
import { bindTerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import type { TerrainAuthority } from "../../../domain/world/terrainAuthority";
import { executeTerrainMesh, transferMeshBuffers } from "./terrainMeshJob";
import type { TerrainWorkerMessage, TerrainWorkerReply } from "./terrainWorkerProtocol";
declare const self: DedicatedWorkerGlobalScope;
let authority: TerrainAuthority | null = null;
let initializationFailure: string | null = null;
let initialized = false;
self.addEventListener("message", (event: MessageEvent<TerrainWorkerMessage>) => {
  const message = event.data;
  if (message.type === "initialize") {
    try {
      if (initialized) throw Error("Terrain worker cannot rebind identity");
      initialized = true;
      authority = bindTerrainDescriptor(message.descriptor);
      const reply: TerrainWorkerReply = { type: "initialized" };
      self.postMessage(reply);
    } catch (error) {
      initializationFailure =
        error instanceof Error ? error.message : "Terrain worker initialization failed";
      authority = null;
      const reply: TerrainWorkerReply = {
        type: "initialization-error",
        message: initializationFailure,
      };
      self.postMessage(reply);
    }
    return;
  }
  const { ticket } = message;
  try {
    if (initializationFailure) throw Error(initializationFailure);
    const result = executeTerrainMesh(ticket, authority ?? undefined);
    const reply: TerrainWorkerReply = { type: "mesh", reply: { ok: true, result } };
    self.postMessage(reply, transferMeshBuffers(result));
  } catch (error) {
    const reply: TerrainWorkerReply = {
      type: "mesh",
      reply: {
        ok: false,
        token: ticket.token,
        message: error instanceof Error ? error.message : "Terrain worker failed",
      },
    };
    self.postMessage(reply);
  }
});
