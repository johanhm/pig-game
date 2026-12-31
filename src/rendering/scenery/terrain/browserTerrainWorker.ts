import type { AsyncMeshWorker, MeshTicket } from "./meshQueue";
import type { TerrainMeshJob, TerrainMeshResult } from "./terrainMeshJob";
import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import { sameTerrainIdentity } from "../../../domain/world/terrainAuthority";
import type { TerrainWorkerMessage, TerrainWorkerReply } from "./terrainWorkerProtocol";
/** One Worker, one in-flight request. The bounded queue owns dispatch and stale suppression. */
export class BrowserTerrainWorker implements AsyncMeshWorker<TerrainMeshJob, TerrainMeshResult> {
  private readonly worker = new Worker(new URL("./terrainMesh.worker.ts", import.meta.url), {
    type: "module",
  });
  private current?: {
    ticket: MeshTicket<TerrainMeshJob>;
    resolve: (value: TerrainMeshResult) => void;
    reject: (reason: Error) => void;
  };
  private closed = false;
  private initializationError: Error | null = null;
  constructor(descriptor?: TerrainDescriptor) {
    this.worker.addEventListener("message", (event: MessageEvent<TerrainWorkerReply>) => {
      if (event.data.type === "initialized") return;
      if (event.data.type === "initialization-error") {
        this.initializationError = new Error(event.data.message);
        this.fail(this.initializationError);
        return;
      }
      const request = this.current;
      if (!request) return;
      this.current = undefined;
      const reply = event.data.reply;
      if (!reply.ok) {
        request.reject(new Error(reply.message));
        return;
      }
      const r = reply.result,
        t = request.ticket;
      if (
        !sameTerrainIdentity(r.identity, t.job.spec) ||
        r.token !== t.token ||
        r.key !== t.job.key ||
        r.revision !== t.job.revision ||
        r.detail !== t.job.detail
      ) {
        request.reject(new Error("Unexpected terrain worker response identity"));
        return;
      }
      request.resolve(r);
    });
    this.worker.addEventListener("error", (event) =>
      this.fail(new Error(event.message || "Terrain worker error")),
    );
    this.worker.addEventListener("messageerror", () =>
      this.fail(new Error("Terrain worker message decode error")),
    );
    if (descriptor) {
      const init: TerrainWorkerMessage = { type: "initialize", descriptor };
      this.worker.postMessage(init);
    }
  }
  run(ticket: MeshTicket<TerrainMeshJob>): Promise<TerrainMeshResult> {
    if (this.initializationError) return Promise.reject(this.initializationError);
    if (this.closed || this.current) return Promise.reject(new Error("Terrain worker unavailable"));
    return new Promise((resolve, reject) => {
      this.current = { ticket, resolve, reject };
      try {
        const message: TerrainWorkerMessage = { type: "mesh", ticket };
        this.worker.postMessage(message);
      } catch (error) {
        this.current = undefined;
        reject(error);
      }
    });
  }
  private fail(error: Error) {
    const request = this.current;
    this.current = undefined;
    request?.reject(error);
  }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.worker.terminate();
    this.fail(new Error("Terrain worker disposed"));
  }
}
