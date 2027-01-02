import type { CDPSession, Page, TestInfo } from "@playwright/test";

/** Test-only, bounded sampling. RAF intervals and Event Timing are proxies for
 * responsiveness, not proof of actual GPU presentation or input-to-motion time.
 * Do not turn these noisy software-renderer observations into release thresholds. */
const MAX_SAMPLES = 3600;
const PERF_METRICS = [
  "JSHeapUsedSize",
  "JSHeapTotalSize",
  "Nodes",
  "Documents",
  "Frames",
  "JSEventListeners",
  "TaskDuration",
  "ScriptDuration",
  "LayoutDuration",
  "RecalcStyleDuration",
  "LayoutCount",
  "RecalcStyleCount",
] as const;
const CUMULATIVE = new Set<string>(PERF_METRICS.slice(6));
type Metrics = Readonly<Record<string, number>>;
interface ProcessSample {
  readonly type: string;
  readonly id: number;
  readonly cpuTime: number;
}
interface ReadinessState {
  readonly ready: string | null;
  readonly revision: string | null;
  readonly drillMode: string | null;
  readonly aircraftPhase: string | null;
  readonly rocketPhase: string | null;
  readonly rocketAltitude: string | null;
  readonly canvas: readonly [number, number] | null;
  readonly viewport: readonly [number, number];
  readonly devicePixelRatio: number;
  readonly visibility: DocumentVisibilityState;
}
interface EntrySample {
  readonly startMs: number;
  readonly durationMs: number;
}
interface InputSample extends EntrySample {
  readonly name: string;
  readonly queueDelayMs: number;
}
interface TerrainChange {
  readonly atMs: number;
  readonly ready: string | null;
  readonly revision: string | null;
}
interface ProbeResult {
  readonly elapsedMs: number;
  readonly framesMs: number[];
  readonly framesOmitted: number;
  readonly longTasks: EntrySample[] | null;
  readonly longTasksOmitted: number;
  readonly inputEvents: InputSample[] | null;
  readonly inputEventsOmitted: number;
  readonly terrainChanges: TerrainChange[];
  readonly terrainChangesOmitted: number;
  readonly before: ReadinessState;
  readonly after: ReadinessState;
}
interface PageProbe {
  finish(): ProbeResult;
}
type ProbeWindow = Window & { __pigGameDiagnosticProbe?: PageProbe };
interface Stage {
  readonly label: string;
  readonly wallStartMs: number;
  readonly cdpBefore: Metrics | null;
  readonly processesBefore: ProcessSample[] | null;
  readonly localWritesBefore: number;
  readonly probeStarted: boolean;
}

/** Nearest-rank percentiles. Null means no observations, never a zero-time claim. */
export function summarizeIntervals(samples: readonly number[]) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
  return {
    count: sorted.length,
    p50: q(0.5),
    p95: q(0.95),
    p99: q(0.99),
    max: sorted[sorted.length - 1],
    over33Ms: sorted.filter((n) => n > 33.333).length,
    over50Ms: sorted.filter((n) => n > 50).length,
  };
}

async function startProbe(page: Page): Promise<boolean> {
  try {
    await page.evaluate((cap) => {
      const host = window as ProbeWindow;
      if (host.__pigGameDiagnosticProbe) host.__pigGameDiagnosticProbe.finish();
      const state = (): ReadinessState => {
        const terrain = document.querySelector("[data-terrain-ready]");
        const attr = (name: string) =>
          document.querySelector(`[${name}]`)?.getAttribute(name) ?? null;
        const canvas = document.querySelector("canvas");
        return {
          ready: terrain?.getAttribute("data-terrain-ready") ?? null,
          revision: terrain?.getAttribute("data-terrain-revision") ?? null,
          drillMode: attr("data-mining-mode"),
          aircraftPhase: attr("data-airplane-phase"),
          rocketPhase: attr("data-flight-phase"),
          rocketAltitude: attr("data-flight-altitude"),
          canvas: canvas ? [canvas.width, canvas.height] : null,
          viewport: [window.innerWidth, window.innerHeight],
          devicePixelRatio: window.devicePixelRatio,
          visibility: document.visibilityState,
        };
      };
      const before = state();
      const started = performance.now();
      let raf = 0;
      let last: number | null = null;
      let framesOmitted = 0,
        longTasksOmitted = 0,
        inputEventsOmitted = 0;
      const framesMs: number[] = [];
      const supported =
        typeof PerformanceObserver === "undefined" ? [] : PerformanceObserver.supportedEntryTypes;
      let longTasks: EntrySample[] | null = supported.includes("longtask") ? [] : null;
      let inputEvents: InputSample[] | null = supported.includes("event") ? [] : null;
      const terrainChanges: TerrainChange[] = [
        { atMs: 0, ready: before.ready, revision: before.revision },
      ];
      let terrainChangesOmitted = 0;
      const noteTerrain = () => {
        const node = document.querySelector("[data-terrain-ready]");
        const ready = node?.getAttribute("data-terrain-ready") ?? null;
        const revision = node?.getAttribute("data-terrain-revision") ?? null;
        const previous = terrainChanges[terrainChanges.length - 1];
        if (previous.ready === ready && previous.revision === revision) return;
        if (terrainChanges.length >= cap) terrainChangesOmitted++;
        else terrainChanges.push({ atMs: performance.now() - started, ready, revision });
      };
      const terrainObserver = new MutationObserver(noteTerrain);
      terrainObserver.observe(document.documentElement, {
        subtree: true,
        attributes: true,
        attributeFilter: ["data-terrain-ready", "data-terrain-revision"],
      });
      const appendLongTasks = (entries: readonly PerformanceEntry[]) => {
        if (!longTasks) return;
        for (const entry of entries) {
          if (entry.startTime < started) continue;
          if (longTasks.length >= cap) longTasksOmitted++;
          else longTasks.push({ startMs: entry.startTime - started, durationMs: entry.duration });
        }
      };
      const appendInput = (entries: readonly PerformanceEntry[]) => {
        if (!inputEvents) return;
        for (const entry of entries) {
          if (entry.startTime < started || !("processingStart" in entry)) continue;
          const event = entry as PerformanceEventTiming;
          if (inputEvents.length >= cap) inputEventsOmitted++;
          else
            inputEvents.push({
              name: event.name,
              startMs: event.startTime - started,
              durationMs: event.duration,
              queueDelayMs: Math.max(0, event.processingStart - event.startTime),
            });
        }
      };
      let longObserver: PerformanceObserver | null = null,
        eventObserver: PerformanceObserver | null = null;
      if (longTasks) {
        try {
          longObserver = new PerformanceObserver((list) => appendLongTasks(list.getEntries()));
          longObserver.observe({ type: "longtask" });
        } catch {
          longObserver?.disconnect();
          longObserver = null;
          longTasks = null;
        }
      }
      if (inputEvents) {
        try {
          eventObserver = new PerformanceObserver((list) => appendInput(list.getEntries()));
          // Chromium Event Timing only exposes entries above its duration floor.
          // The extension is not yet declared in the repository's DOM typings.
          const options: PerformanceObserverInit & { durationThreshold: number } = {
            type: "event",
            durationThreshold: 16,
          };
          eventObserver.observe(options);
        } catch {
          eventObserver?.disconnect();
          eventObserver = null;
          inputEvents = null;
        }
      }
      const frame = (timestamp: number) => {
        if (last !== null && timestamp > last) {
          if (framesMs.length >= cap) framesOmitted++;
          else framesMs.push(timestamp - last);
        }
        last = timestamp;
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
      host.__pigGameDiagnosticProbe = {
        finish() {
          cancelAnimationFrame(raf);
          if (longObserver) {
            appendLongTasks(longObserver.takeRecords());
            longObserver.disconnect();
          }
          if (eventObserver) {
            appendInput(eventObserver.takeRecords());
            eventObserver.disconnect();
          }
          noteTerrain();
          terrainObserver.disconnect();
          delete host.__pigGameDiagnosticProbe;
          return {
            elapsedMs: performance.now() - started,
            framesMs,
            framesOmitted,
            longTasks,
            longTasksOmitted,
            inputEvents,
            inputEventsOmitted,
            terrainChanges,
            terrainChangesOmitted,
            before,
            after: state(),
          };
        },
      };
    }, MAX_SAMPLES);
    return true;
  } catch {
    return false;
  }
}

async function finishProbe(page: Page): Promise<ProbeResult | null> {
  try {
    return await page.evaluate(
      () => (window as ProbeWindow).__pigGameDiagnosticProbe?.finish() ?? null,
    );
  } catch {
    // Navigation, browser failure, or the document being replaced loses the
    // document-local frame probe; keep null rather than inventing data.
    return null;
  }
}

async function readMetrics(session: CDPSession | null): Promise<Metrics | null> {
  if (!session) return null;
  try {
    const response = await session.send("Performance.getMetrics");
    const selected = response.metrics.filter(
      ({ name, value }) =>
        (PERF_METRICS as readonly string[]).includes(name) && Number.isFinite(value),
    );
    return selected.length
      ? Object.fromEntries(selected.map(({ name, value }) => [name, value]))
      : null;
  } catch {
    return null;
  }
}
async function readProcesses(session: CDPSession | null): Promise<ProcessSample[] | null> {
  if (!session) return null;
  try {
    const response = await session.send("SystemInfo.getProcessInfo");
    return response.processInfo
      .map(({ type, id, cpuTime }) => ({ type, id, cpuTime }))
      .filter(({ cpuTime }) => Number.isFinite(cpuTime));
  } catch {
    return null;
  }
}
function metricDelta(before: Metrics | null, after: Metrics | null): Metrics | null {
  if (!before || !after) return null;
  return Object.fromEntries(
    Object.entries(after).flatMap(([name, value]) =>
      CUMULATIVE.has(name) && Number.isFinite(before[name]) && value >= before[name]
        ? [[name, value - before[name]]]
        : [],
    ),
  );
}
function processDelta(before: ProcessSample[] | null, after: ProcessSample[] | null) {
  if (!before || !after) return null;
  const old = new Map(before.map((sample) => [`${sample.type}:${sample.id}`, sample]));
  const matched = new Set<string>();
  const secondsByType: Record<string, number> = {};
  for (const sample of after) {
    const key = `${sample.type}:${sample.id}`;
    const previous = old.get(key);
    if (!previous || sample.cpuTime < previous.cpuTime) continue;
    matched.add(key);
    secondsByType[sample.type] =
      (secondsByType[sample.type] ?? 0) + sample.cpuTime - previous.cpuTime;
  }
  return {
    secondsByType,
    matchedProcesses: matched.size,
    newOrRestartedProcesses: after.length - matched.size,
    removedOrRestartedProcesses: before.length - matched.size,
  };
}

/** Stage sampler used only inside actual Playwright gameplay. No persistent page
 * hooks, private data/keys, product code edits, or competing browser launch. */
export class GamePerformanceDiagnostics {
  private session: CDPSession | null = null;
  private browserSession: CDPSession | null = null;
  private localWrites = 0;
  private storageAvailable = false;
  private active: Stage | null = null;
  private glRenderer: string | null = null;
  private browserVersion: string | null = null;
  private constructor(
    private readonly page: Page,
    private readonly testInfo: TestInfo,
  ) {}

  static async create(page: Page, testInfo: TestInfo) {
    const result = new GamePerformanceDiagnostics(page, testInfo);
    try {
      result.session = await page.context().newCDPSession(page);
      await result.session.send("Performance.enable");
      const count = (event: { storageId: { isLocalStorage: boolean } }) => {
        if (event.storageId.isLocalStorage) result.localWrites++;
      };
      result.session.on("DOMStorage.domStorageItemAdded", count);
      result.session.on("DOMStorage.domStorageItemUpdated", count);
      result.session.on("DOMStorage.domStorageItemRemoved", count);
      await result.session.send("DOMStorage.enable");
      result.storageAvailable = true;
    } catch {
      /* Optional Chromium telemetry, not a workflow failure. */
    }
    try {
      const browser = page.context().browser();
      result.browserVersion = browser?.version() ?? null;
      result.browserSession = browser ? await browser.newBrowserCDPSession() : null;
      if (result.browserSession) {
        const info = await result.browserSession.send("SystemInfo.getInfo");
        const renderer = info.gpu.auxAttributes?.glRenderer;
        if (typeof renderer === "string") result.glRenderer = renderer;
      }
    } catch {
      /* No process telemetry on this browser. */
    }
    return result;
  }

  async start(label: string) {
    if (this.active) throw Error(`Performance stage already active: ${this.active.label}`);
    const [cdpBefore, processesBefore] = await Promise.all([
      readMetrics(this.session),
      readProcesses(this.browserSession),
    ]);
    const localWritesBefore = this.localWrites;
    const probeStarted = await startProbe(this.page);
    this.active = {
      label,
      wallStartMs: Date.now(),
      cdpBefore,
      processesBefore,
      localWritesBefore,
      probeStarted,
    };
  }

  async stop() {
    const stage = this.active;
    if (!stage) return;
    this.active = null;
    const wallMs = Date.now() - stage.wallStartMs;
    const probe = stage.probeStarted ? await finishProbe(this.page) : null;
    const [cdpAfter, processesAfter] = await Promise.all([
      readMetrics(this.session),
      readProcesses(this.browserSession),
    ]);
    const changes = probe?.terrainChanges ?? [];
    const knownReadiness =
      changes.length > 0 &&
      changes.every((change) => change.ready === "true" || change.ready === "false");
    const summary = {
      label: stage.label,
      glRenderer: this.glRenderer,
      browserVersion: this.browserVersion,
      wallMs,
      documentProbe: probe ? "available" : stage.probeStarted ? "lost-document" : "unavailable",
      documentElapsedMs: probe?.elapsedMs ?? null,
      rafMs: probe ? summarizeIntervals(probe.framesMs) : null,
      rafOmitted: probe?.framesOmitted ?? null,
      longTasks: probe?.longTasks
        ? {
            count: probe.longTasks.length,
            totalMs: probe.longTasks.reduce((sum, task) => sum + task.durationMs, 0),
            maxMs: Math.max(0, ...probe.longTasks.map((task) => task.durationMs)),
            omitted: probe.longTasksOmitted,
          }
        : null,
      inputQueueDelayMs: probe?.inputEvents
        ? summarizeIntervals(probe.inputEvents.map((event) => event.queueDelayMs))
        : null,
      inputEventDurationMs: probe?.inputEvents
        ? summarizeIntervals(probe.inputEvents.map((event) => event.durationMs))
        : null,
      inputEventsObserved: probe?.inputEvents?.length ?? null,
      inputEventsOmitted: probe?.inputEventsOmitted ?? null,
      terrainReadinessTransitions: probe
        ? changes.slice(1).filter((change, i) => change.ready !== changes[i].ready).length
        : null,
      terrainRevisionTransitions: probe
        ? changes.slice(1).filter((change, i) => change.revision !== changes[i].revision).length
        : null,
      terrainUnreadyObservedMs:
        probe && knownReadiness && !probe.terrainChangesOmitted
          ? changes.reduce(
              (sum, change, i) =>
                sum +
                (change.ready === "false"
                  ? (changes[i + 1]?.atMs ?? probe.elapsedMs) - change.atMs
                  : 0),
              0,
            )
          : null,
      terrainChangesOmitted: probe?.terrainChangesOmitted ?? null,
      before: probe?.before ?? null,
      after: probe?.after ?? null,
      cdpBefore: stage.cdpBefore,
      cdpAfter,
      cdpDelta: probe ? metricDelta(stage.cdpBefore, cdpAfter) : null,
      browserProcessCpu: processDelta(stage.processesBefore, processesAfter),
      localStorageChangeEvents: this.storageAvailable
        ? this.localWrites - stage.localWritesBefore
        : null,
    };
    // Successful CI currently retains logs, but only uploads test-results on
    // failure. Keep compact JSON in stdout and bounded raw observations attached.
    console.log("PIG_GAME_PERF", JSON.stringify(summary));
    try {
      await this.testInfo.attach(`performance-${stage.label.replace(/[^a-zA-Z0-9_-]/g, "-")}`, {
        body: JSON.stringify({
          summary,
          probe,
          notes: [
            "RAF measures callback intervals, not guaranteed displayed FPS.",
            "Event Timing samples slow entries only (>=16ms requested threshold), not control-to-motion latency.",
            "CDP timings are cumulative renderer counters; cpuTime is process CPU seconds, including software GPU process, not hardware GPU utilization.",
            "LocalStorage event count is observable changed values; no IndexedDB write-rate metric or payloads collected.",
            "Terrain readiness/revision comes from visible HUD attributes and asynchronous mutation observations, not worker timings.",
          ],
        }),
        contentType: "application/json",
      });
    } catch {
      /* Stdout already preserves the summary; never mask gameplay failure. */
    }
    return summary;
  }

  async measure<T>(label: string, action: () => Promise<T>): Promise<T> {
    await this.start(label);
    try {
      return await action();
    } finally {
      await this.stop();
    }
  }

  async close() {
    await this.stop();
    await this.session?.detach().catch(() => undefined);
    await this.browserSession?.detach().catch(() => undefined);
  }
}
