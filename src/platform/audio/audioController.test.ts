import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioController } from "./audioController";
class Context {
  state: AudioContextState = "suspended";
  private pendingResume: (() => void) | null = null;
  private pendingReject: (() => void) | null = null;
  private pendingSuspend: (() => void) | null = null;
  resume = vi.fn(
    () =>
      new Promise<void>((resolve, reject) => {
        this.pendingResume = () => {
          this.state = "running";
          resolve();
        };
        this.pendingReject = () => reject(new Error("not allowed"));
      }),
  );
  suspend = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        this.pendingSuspend = () => {
          this.state = "suspended";
          resolve();
        };
      }),
  );
  close = vi.fn(async () => {
    this.state = "closed";
  });
  resolveResume() {
    this.pendingResume?.();
  }
  rejectResume() {
    this.pendingReject?.();
  }
  resolveSuspend() {
    this.pendingSuspend?.();
  }
}
function make() {
  const context = new Context();
  const mixer = {
    play: vi.fn(() => true),
    setMuted: vi.fn(),
    setAmbience: vi.fn(),
    dispose: vi.fn(),
  };
  const soundtrack = { setMood: vi.fn(), stop: vi.fn() };
  const vehicle = { setEnabled: vi.fn(), update: vi.fn(), dispose: vi.fn() };
  const factory = vi.fn(() => ({
    context: context as unknown as AudioContext,
    mixer,
    soundtrack,
    vehicle,
  }));
  return { context, mixer, soundtrack, vehicle, factory };
}
describe("audio browser gesture and lifetime", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("never creates before a gesture and does not lose first cue while resume completes", async () => {
    const r = make();
    const c = new AudioController(true, "landing", r.factory);
    c.setSettings(true, "farm");
    c.passive("pigRustle");
    expect(r.factory).not.toHaveBeenCalled();
    c.gesture("click");
    expect(r.factory).toHaveBeenCalledTimes(1);
    expect(r.context.resume).toHaveBeenCalledTimes(1);
    expect(r.mixer.play).not.toHaveBeenCalled();
    r.context.resolveResume();
    await Promise.resolve();
    expect(r.mixer.play).toHaveBeenCalledWith("click");
    expect(r.soundtrack.setMood).toHaveBeenCalledWith("farm");
    vi.runAllTimers();
    expect(r.mixer.setAmbience).toHaveBeenCalledExactlyOnceWith("field");
    c.gesture("travel");
    vi.runAllTimers();
    expect(r.mixer.setAmbience).toHaveBeenCalledTimes(1);
    c.setSettings(true, "kvallsviken");
    vi.runAllTimers();
    expect(r.mixer.setAmbience).toHaveBeenLastCalledWith("shore");
    expect(r.factory).toHaveBeenCalledTimes(1);
    c.dispose();
  });
  it("mute before asynchronous unlock cancels pending effects", async () => {
    const r = make();
    const c = new AudioController(false, "farm", r.factory);
    c.gesture("click");
    expect(r.factory).not.toHaveBeenCalled();
    c.setEnabledFromGesture(true);
    c.setEnabledFromGesture(false);
    r.context.resolveResume();
    await Promise.resolve();
    vi.runAllTimers();
    expect(r.mixer.play).not.toHaveBeenCalled();
    expect(r.mixer.setAmbience).not.toHaveBeenCalled();
    expect(r.context.suspend).toHaveBeenCalled();
    c.dispose();
  });
  it("retries after blocked autoplay only upon a later explicit input", async () => {
    const r = make();
    const c = new AudioController(true, "farm", r.factory);
    c.gesture("click");
    r.context.rejectResume();
    await Promise.resolve();
    await Promise.resolve();
    c.passive("pigReveal");
    expect(r.context.resume).toHaveBeenCalledTimes(1);
    c.gesture("travel");
    expect(r.context.resume).toHaveBeenCalledTimes(2);
    r.context.resolveResume();
    await Promise.resolve();
    expect(r.mixer.play).toHaveBeenCalledExactlyOnceWith("travel");
    c.dispose();
  });
  it("disposal invalidates late resume and cancels all owned resources", async () => {
    const r = make();
    const c = new AudioController(true, "farm", r.factory);
    c.gesture("travel");
    c.dispose();
    r.context.resolveResume();
    await Promise.resolve();
    vi.runAllTimers();
    expect(r.mixer.play).not.toHaveBeenCalled();
    expect(r.soundtrack.stop).toHaveBeenCalled();
    expect(r.vehicle.dispose).toHaveBeenCalledTimes(1);
    expect(r.mixer.dispose).toHaveBeenCalledTimes(1);
    expect(r.context.close).toHaveBeenCalledTimes(1);
  });
  it("hide pauses, and rapid hide/restore during suspend still resumes", async () => {
    const r = make();
    const c = new AudioController(true, "farm", r.factory);
    c.gesture("travel");
    r.context.resolveResume();
    await Promise.resolve();
    c.setHidden(true);
    c.setHidden(false);
    r.context.resolveSuspend();
    await Promise.resolve();
    expect(r.context.resume).toHaveBeenCalledTimes(2);
    r.context.resolveResume();
    await Promise.resolve();
    expect(r.soundtrack.setMood).toHaveBeenLastCalledWith("farm");
    c.dispose();
  });
  it("passive steam train cues cannot unlock or restart muted/hidden audio", async () => {
    const r = make();
    const c = new AudioController(true, "farm", r.factory);
    c.passive("trainChuff");
    expect(r.factory).not.toHaveBeenCalled();
    c.gesture("click");
    r.context.resolveResume();
    await Promise.resolve();
    c.passive("trainChuff");
    expect(r.mixer.play).toHaveBeenLastCalledWith("trainChuff");
    r.mixer.play.mockClear();
    c.setSettings(false, "farm");
    c.passive("trainWhistle");
    expect(r.mixer.play).not.toHaveBeenCalled();
    expect(r.context.resume).toHaveBeenCalledTimes(1);
    c.dispose();
  });
});
