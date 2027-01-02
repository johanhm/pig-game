import { describe, expect, it } from "vitest";
import { MeshQueue, type AsyncMeshWorker, type MeshTicket, type KeyedRevision } from "./meshQueue";
class FakeWorker implements AsyncMeshWorker<KeyedRevision, string> {
  readonly jobs: MeshTicket<KeyedRevision>[] = [];
  private current?: { resolve: (result: string) => void; reject: (error: Error) => void };
  disposed = false;
  run(ticket: MeshTicket<KeyedRevision>) {
    this.jobs.push(ticket);
    return new Promise<string>((resolve, reject) => {
      this.current = { resolve, reject };
    });
  }
  resolve(result: string) {
    this.current?.resolve(result);
    this.current = undefined;
  }
  reject() {
    this.current?.reject(new Error("fake worker error"));
    this.current = undefined;
  }
  dispose() {
    this.disposed = true;
    this.reject();
  }
}
const job = (key: string, revision = 0, detail = "merged") => ({ key, revision, detail });
async function tick() {
  await Promise.resolve();
  await Promise.resolve();
}
describe("bounded terrain worker queue", () => {
  it("limits workers and pending/tracked keys without silent overflow", async () => {
    const a = new FakeWorker(),
      b = new FakeWorker(),
      accepted: string[] = [];
    const q = new MeshQueue(
      [a, b],
      (t) => accepted.push(t.job.key),
      () => {},
      2,
      4,
    );
    for (const key of ["a", "b", "c", "d"]) expect(q.request(job(key))).toBe(true);
    expect(q.request(job("e"))).toBe(false);
    expect(q.status).toEqual({ pending: 2, inFlight: 2, tracked: 4 });
    a.resolve("a");
    b.resolve("b");
    await tick();
    expect(accepted).toEqual(["a", "b"]);
    expect(q.status.inFlight).toBe(2);
    q.dispose();
    expect(a.disposed && b.disposed).toBe(true);
  });
  it("replaces queued revisions, rejects stale responses even after release/re-request", async () => {
    const a = new FakeWorker(),
      accepted: number[] = [];
    const q = new MeshQueue(
      [a],
      (t) => accepted.push(t.job.revision),
      () => {},
    );
    q.request(job("x", 1));
    q.request(job("x", 2));
    q.request(job("x", 3));
    expect(q.request(job("x", 2))).toBe(false);
    a.resolve("stale");
    await tick();
    expect(accepted).toEqual([]);
    expect(a.jobs.map((t) => t.job.revision)).toEqual([1, 3]);
    q.release("x");
    q.request(job("x", 3));
    a.resolve("released");
    await tick();
    expect(accepted).toEqual([]);
    a.resolve("current");
    await tick();
    expect(accepted).toEqual([3]);
    q.dispose();
  });
  it("invalidates an older in-flight response when new revision is deferred for capacity", async () => {
    const a = new FakeWorker(),
      accepted: string[] = [];
    const q = new MeshQueue(
      [a],
      (t) => accepted.push(t.job.key),
      () => {},
      1,
      4,
    );
    q.request(job("x", 1));
    q.request(job("y", 1));
    expect(q.request(job("x", 2))).toBe(false);
    a.resolve("stale");
    await tick();
    expect(accepted).toEqual([]);
    expect(q.request(job("x", 2))).toBe(true);
    a.resolve("y");
    await tick();
    a.resolve("x");
    await tick();
    expect(accepted).toEqual(["y", "x"]);
    q.dispose();
  });
  it("serves dirty committed remesh before background jobs without exceeding the queue", async () => {
    const a = new FakeWorker(),
      accepted: string[] = [];
    const q = new MeshQueue(
      [a],
      (t) => accepted.push(t.job.key),
      () => {},
      3,
      4,
    );
    q.request(job("active"));
    q.request(job("far-1"));
    q.request(job("far-2"));
    expect(q.request(job("edit", 1), true)).toBe(true);
    expect(q.status).toEqual({ pending: 3, inFlight: 1, tracked: 4 });
    expect(q.request(job("overflow"), true)).toBe(false);
    a.resolve("active");
    await tick();
    expect(a.jobs.map((t) => t.job.key)).toEqual(["active", "edit"]);
    a.resolve("edit");
    await tick();
    a.resolve("far-1");
    await tick();
    a.resolve("far-2");
    await tick();
    expect(accepted).toEqual(["active", "edit", "far-1", "far-2"]);
    q.dispose();
  });
  it("does not reuse same revision with changed detail", async () => {
    const a = new FakeWorker(),
      accepted: string[] = [];
    const q = new MeshQueue(
      [a],
      (t) => accepted.push(t.job.detail),
      () => {},
    );
    q.request(job("x", 1, "detailed"));
    q.request(job("x", 1, "merged"));
    a.resolve("old");
    await tick();
    a.resolve("new");
    await tick();
    expect(accepted).toEqual(["merged"]);
    q.dispose();
  });
  it("retries current failed tasks and suppresses shutdown errors", async () => {
    const a = new FakeWorker(),
      errors: string[] = [];
    const q = new MeshQueue(
      [a],
      () => {},
      (t) => errors.push(t.job.key),
    );
    q.request(job("x"));
    a.reject();
    await tick();
    expect(errors).toEqual(["x"]);
    expect(q.request(job("x"))).toBe(true);
    q.dispose();
    await tick();
    expect(errors).toEqual(["x"]);
    expect(q.request(job("z"))).toBe(false);
  });
});
