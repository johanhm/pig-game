import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import type { DistantReliefBuffers } from "./distantTerrainRelief";
import type {
  DistantWorkerMessage,
  DistantWorkerReply,
  DistantWorkerRequest,
} from "./distantTerrainWorkerProtocol";
type DistantIntent = Omit<DistantWorkerRequest, "token">;
/** One dedicated visual worker, one in-flight request plus only the latest
 * pending request. Never block movement to generate distant geometry. */
export class BrowserDistantTerrainWorker {
  private readonly worker = new Worker(new URL("./distantTerrain.worker.ts", import.meta.url), {
    type: "module",
  });
  private sequence = 0;
  private wanted = 0;
  private current: DistantWorkerRequest | null = null;
  private pending: DistantWorkerRequest | null = null;
  private closed = false;
  private failed = false;
  constructor(
    descriptor: TerrainDescriptor,
    private readonly deliver: (signature: string, data: DistantReliefBuffers) => void,
    private readonly fail: (message: string) => void,
  ) {
    this.worker.addEventListener("message", (event: MessageEvent<DistantWorkerReply>) => {
      const reply = event.data;
      if (reply.type === "initialized") return;
      if (reply.type === "initialization-error") {
        this.failure(reply.message);
        return;
      }
      const current = this.current;
      this.current = null;
      if (current && (reply.token !== current.token || reply.signature !== current.signature)) {
        this.failure("Unexpected distant worker result identity");
        return;
      }
      if (
        current &&
        reply.token === current.token &&
        reply.signature === current.signature &&
        reply.token === this.wanted &&
        !this.closed
      ) {
        if (reply.type === "result") {
          try {
            this.deliver(reply.signature, reply.data);
          } catch (error) {
            this.fail(
              error instanceof Error ? error.message : "Distant geometry attachment failed",
            );
          }
        } else this.fail(reply.message);
      }
      this.pump();
    });
    this.worker.addEventListener("error", (event) =>
      this.failure(event.message || "Distant terrain worker failed"),
    );
    this.worker.addEventListener("messageerror", () =>
      this.failure("Distant terrain worker reply invalid"),
    );
    const init: DistantWorkerMessage = { type: "initialize", descriptor };
    this.worker.postMessage(init);
  }
  get busy() {
    return this.current !== null || this.pending !== null;
  }
  request(intent: DistantIntent) {
    if (this.closed || this.failed) return false;
    const token = ++this.sequence;
    this.wanted = token;
    this.pending = { ...intent, token };
    this.pump();
    return true;
  }
  private pump() {
    if (this.closed || this.failed || this.current || !this.pending) return;
    const request = this.pending;
    this.pending = null;
    this.current = request;
    try {
      const message: DistantWorkerMessage = { type: "build", request };
      this.worker.postMessage(message);
    } catch (error) {
      this.failure(error instanceof Error ? error.message : "Distant worker dispatch failed");
    }
  }
  private failure(message: string) {
    this.failed = true;
    this.current = null;
    this.pending = null;
    this.fail(message);
  }
  clear() {
    this.wanted = ++this.sequence;
    this.pending = null;
  }
  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.clear();
    this.worker.terminate();
    this.current = null;
  }
}
