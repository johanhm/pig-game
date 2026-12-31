import { describe, expect, it, vi, afterEach } from "vitest";
import { BrowserDistantTerrainWorker } from "./browserDistantTerrainWorker";
import type { DistantWorkerMessage, DistantWorkerReply } from "./distantTerrainWorkerProtocol";
import type { TerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import type { DistantReliefBuffers } from "./distantTerrainRelief";
class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  readonly sent: DistantWorkerMessage[] = [];
  readonly terminate = vi.fn();
  constructor() {
    super();
    FakeWorker.instances.push(this);
  }
  postMessage(message: DistantWorkerMessage) {
    this.sent.push(message);
  }
  reply(reply: DistantWorkerReply) {
    this.dispatchEvent(new MessageEvent("message", { data: reply }));
  }
}
const descriptor: TerrainDescriptor = {
  identity: {
    seed: 0,
    generatorVersion: 4,
    rawGeneratorVersion: 3,
    siteBaseVersion: 2,
    sitePlanFingerprint: "sitebase.v2.1234567890abcdef",
  },
  sites: [],
  templates: [],
};
const buffers: DistantReliefBuffers = {
  position: new Float32Array(),
  color: new Float32Array(),
  index: new Uint32Array(),
  origin: [0, 0],
  columns: [],
  columnIndexOffsets: new Uint32Array([0]),
  exactPatchColumns: [],
  sampled: 0,
};
const intent = (signature: string) => ({
  signature,
  focus: [0, 0] as const,
  nearOwnedColumns: [],
  editedColumns: [],
  radius: 192,
  mobile: true,
});
afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.instances = [];
});
describe("bounded asynchronous distant relief", () => {
  it("only sends one in-flight and latest requested geometry, drops stale replies and clear invalidates in-flight", () => {
    vi.stubGlobal("Worker", FakeWorker);
    const deliver = vi.fn(),
      fail = vi.fn(),
      worker = new BrowserDistantTerrainWorker(descriptor, deliver, fail),
      fake = FakeWorker.instances[0];
    worker.request(intent("a"));
    worker.request(intent("b"));
    worker.request(intent("c"));
    expect(fake.sent.map((message) => message.type)).toEqual(["initialize", "build"]);
    const first = fake.sent[1];
    if (first.type !== "build") throw Error("Missing first worker request");
    fake.reply({ type: "result", token: first.request.token, signature: "a", data: buffers });
    expect(deliver).not.toHaveBeenCalled();
    const latest = fake.sent[2];
    if (latest.type !== "build") throw Error("Missing latest worker request");
    expect(latest.request.signature).toBe("c");
    fake.reply({ type: "result", token: latest.request.token, signature: "c", data: buffers });
    expect(deliver).toHaveBeenCalledExactlyOnceWith("c", buffers);
    expect(worker.busy).toBe(false);
    worker.request(intent("d"));
    const discarded = fake.sent[3];
    if (discarded.type !== "build") throw Error("Missing discarded request");
    worker.clear();
    fake.reply({ type: "result", token: discarded.request.token, signature: "d", data: buffers });
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(fail).not.toHaveBeenCalled();
    worker.dispose();
    expect(fake.terminate).toHaveBeenCalledOnce();
  });
});
