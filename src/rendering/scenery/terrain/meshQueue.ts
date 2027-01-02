/** Bounded renderer queue. Tokens are local scheduling identities, independent of global journal revisions. */
export interface KeyedRevision {
  readonly key: string;
  readonly revision: number;
  readonly detail: string;
}
export interface MeshTicket<Job extends KeyedRevision> {
  readonly token: number;
  readonly job: Job;
}
export interface AsyncMeshWorker<Job extends KeyedRevision, Result> {
  run(ticket: MeshTicket<Job>): Promise<Result>;
  dispose(): void;
}
export class MeshQueue<Job extends KeyedRevision, Result> {
  private readonly pending = new Map<string, MeshTicket<Job>>();
  private readonly wanted = new Map<string, MeshTicket<Job>>();
  private readonly urgent = new Set<string>();
  private readonly busy = new Set<AsyncMeshWorker<Job, Result>>();
  private sequence = 0;
  private closed = false;
  constructor(
    private readonly workers: readonly AsyncMeshWorker<Job, Result>[],
    private readonly deliver: (ticket: MeshTicket<Job>, result: Result) => void,
    private readonly fail: (ticket: MeshTicket<Job>, error: unknown) => void,
    private readonly maxPending = 32,
    private readonly maxTracked = 96,
  ) {
    if (
      workers.length < 1 ||
      workers.length > 2 ||
      !Number.isInteger(maxPending) ||
      maxPending < 1 ||
      !Number.isInteger(maxTracked) ||
      maxTracked < maxPending
    )
      throw new Error("Invalid terrain queue capacity");
  }
  /** False means caller must defer/retry; no implicit unbounded backlog. */
  request(job: Job, urgent = false): boolean {
    if (this.closed || !Number.isSafeInteger(job.revision) || job.revision < 0) return false;
    const previous = this.wanted.get(job.key);
    if (previous && previous.job.revision > job.revision) return false;
    if (previous && previous.job.revision === job.revision && previous.job.detail === job.detail) {
      if (urgent && this.pending.has(job.key)) this.urgent.add(job.key);
      return true;
    }
    if (!previous && this.wanted.size >= this.maxTracked) return false;
    if (
      !this.pending.has(job.key) &&
      this.pending.size >= this.maxPending &&
      this.busy.size === this.workers.length
    ) {
      // A newer requested revision must invalidate any in-flight old result even
      // when the bounded queue cannot yet admit its replacement.
      if (previous) this.release(job.key);
      return false;
    }
    const ticket = { token: ++this.sequence, job };
    this.wanted.set(job.key, ticket);
    this.pending.set(job.key, ticket);
    if (urgent) this.urgent.add(job.key);
    this.pump();
    return true;
  }
  /** An off-screen/released chunk may never be resurrected by a late worker result. */
  release(key: string): void {
    this.wanted.delete(key);
    this.pending.delete(key);
    this.urgent.delete(key);
  }
  private current(ticket: MeshTicket<Job>): boolean {
    return !this.closed && this.wanted.get(ticket.job.key)?.token === ticket.token;
  }
  private pump(): void {
    if (this.closed) return;
    for (const worker of this.workers) {
      if (this.busy.has(worker)) continue;
      // Committed edits block drive/hand-tool readiness. Finish their exact
      // replacement meshes ahead of queued background exploration, without
      // increasing the backlog or cancelling a running worker.
      const preferred = this.urgent.values().next().value;
      const ticket =
        preferred === undefined ? this.pending.values().next().value : this.pending.get(preferred);
      if (!ticket) break;
      this.pending.delete(ticket.job.key);
      this.urgent.delete(ticket.job.key);
      this.busy.add(worker);
      void this.execute(worker, ticket);
    }
  }
  private async execute(
    worker: AsyncMeshWorker<Job, Result>,
    ticket: MeshTicket<Job>,
  ): Promise<void> {
    try {
      const result = await worker.run(ticket);
      if (this.current(ticket)) this.deliver(ticket, result);
    } catch (error) {
      if (this.current(ticket)) {
        this.wanted.delete(ticket.job.key);
        this.fail(ticket, error);
      }
    } finally {
      this.busy.delete(worker);
      this.pump();
    }
  }
  get status() {
    return { pending: this.pending.size, inFlight: this.busy.size, tracked: this.wanted.size };
  }
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.pending.clear();
    this.wanted.clear();
    this.urgent.clear();
    this.workers.forEach((worker) => worker.dispose());
  }
}
