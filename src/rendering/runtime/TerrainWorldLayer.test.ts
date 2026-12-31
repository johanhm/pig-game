import { afterEach, expect, it, vi } from "vitest";
import { Mesh } from "three";
import { createNewComposedTerrain } from "../../domain/world/terrainAuthority";
import { terrainDescriptor } from "../../domain/world/terrainDescriptor";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { emptyJournal } from "../../domain/terrain";
import type { LoadedTerrainSubset } from "../../domain/world/terrainMutation";
import { TerrainWorldRenderController } from "./TerrainWorldLayer";
import type {
  DistantWorkerMessage,
  DistantWorkerReply,
  DistantWorkerRequest,
} from "../scenery/terrain/distantTerrainWorkerProtocol";
import { buildDistantTerrainRelief } from "../scenery/terrain/distantTerrainRelief";
import { retainedReliefColumns } from "../scenery/terrain/visualTerrainCoverage";

class FakeWorker extends EventTarget {
  static instances: FakeWorker[] = [];
  readonly sent: unknown[] = [];
  readonly terminate = vi.fn();
  constructor() {
    super();
    FakeWorker.instances.push(this);
  }
  postMessage(message: unknown) {
    this.sent.push(message);
  }
  reply(reply: DistantWorkerReply) {
    this.dispatchEvent(new MessageEvent("message", { data: reply }));
  }
}
afterEach(() => {
  vi.unstubAllGlobals();
  FakeWorker.instances = [];
});
function request(worker: FakeWorker): DistantWorkerRequest {
  const message = worker.sent[worker.sent.length - 1] as DistantWorkerMessage;
  if (message.type !== "build") throw Error("Expected distant build request");
  return message.request;
}

it("retains only correctly owned relief during actual controller migration, swaps atomically, and never lends far support to collision", () => {
  vi.stubGlobal("Worker", FakeWorker);
  const world = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const controller = new TerrainWorldRenderController(
    world.authority,
    terrainDescriptor(world),
    16,
  );
  const subset: LoadedTerrainSubset = {
    header: {
      schemaVersion: 1,
      worldId: "coverage-fixture",
      spec: world.authority.identity,
      revision: 0,
      terrainRevision: 0,
      sites: world.plan!.savedSites,
    },
    journal: emptyJournal(),
    knownKeys: new Set(),
  };
  const clean = { complete: true, editedColumns: new Set<string>() };
  const worker = FakeWorker.instances[2];
  const build = (r: DistantWorkerRequest) =>
    buildDistantTerrainRelief({
      authority: world.authority,
      focus: r.focus,
      nearOwnedColumns: new Set(r.nearOwnedColumns),
      knowledge: { complete: true, editedColumns: new Set(r.editedColumns), excludedBounds: [] },
      radius: 64,
      mobile: true,
    });
  try {
    controller.update([0, -2, 9], subset, undefined, clean);
    expect(controller.status.distantColumns).toBe(0);
    const first = request(worker),
      firstData = build(first);
    worker.reply({
      type: "result",
      token: first.token,
      signature: first.signature,
      data: firstData,
    });
    const previous = controller.distantGroup.children[0] as Mesh;
    expect(previous).toBeInstanceOf(Mesh);
    expect(controller.status.distantColumns).toBeGreaterThan(0);
    const originalCount = controller.status.distantColumns;
    const edited = { complete: true, editedColumns: new Set(["-2,0"]) };
    controller.update([32, -2, 9], subset, undefined, edited);
    const second = request(worker),
      allowed = retainedReliefColumns(
        firstData,
        new Set(second.nearOwnedColumns),
        edited.editedColumns,
      );
    expect(allowed.size).toBeGreaterThan(0);
    expect(allowed.size).toBeLessThan(originalCount);
    expect(controller.status.distantColumns).toBe(allowed.size);
    expect(controller.distantGroup.children).toEqual([previous]);
    expect(controller.status.distantPending).toBe(true);
    controller.update([48, -2, 9], subset, undefined, edited);
    expect(controller.distantGroup.children).toEqual([previous]);
    // The old request must not replace the coverage for the newest focus.
    worker.reply({
      type: "result",
      token: second.token,
      signature: second.signature,
      data: build(second),
    });
    expect(controller.distantGroup.children).toEqual([previous]);
    const third = request(worker),
      thirdData = build(third);
    let freed = 0;
    previous.geometry.addEventListener("dispose", () => freed++);
    worker.reply({
      type: "result",
      token: third.token,
      signature: third.signature,
      data: thirdData,
    });
    expect(controller.distantGroup.children).toHaveLength(1);
    expect(controller.distantGroup.children[0]).not.toBe(previous);
    expect(freed).toBe(1);
    expect(controller.status.distantPending).toBe(false);
    expect(controller.status.distantColumns).toBeGreaterThan(0);
    const [tx, tz] = thirdData.columns[0].split(",").map(Number),
      x = tx * 16,
      z = tz * 16,
      y = world.authority.surfaceHeight(x, z);
    expect(controller.read([x, y - 1, z])).toBe("unready");
    controller.update([48, -2, 9], subset, undefined, {
      complete: false,
      editedColumns: new Set(),
    });
    expect(controller.distantGroup.children).toHaveLength(0);
    expect(controller.status.distantColumns).toBe(0);
    expect(controller.visualCoverage.supports([x, y, z])).toBe(false);
  } finally {
    controller.dispose();
  }
});
