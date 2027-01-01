import { describe, expect, it } from "vitest";
import { AudioMixer } from "./audioMixer";

class FakeParam {
  value = 0;
  targets: number[] = [];
  cancelScheduledValues() {}
  setTargetAtTime(value: number) {
    this.targets.push(value);
    this.value = value;
  }
}
class FakeNode {
  readonly gain = new FakeParam();
  disconnected = false;
  connections: FakeNode[] = [];
  connect(node: FakeNode) {
    this.connections.push(node);
    return node;
  }
  disconnect() {
    this.disconnected = true;
    this.connections = [];
  }
}
class FakeSource extends FakeNode {
  buffer: unknown;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  scheduledStop = false;
  start() {
    this.started = true;
  }
  stop(time?: number) {
    if (time === undefined) {
      this.stopped = true;
      this.onended?.();
    } else this.scheduledStop = true;
  }
  finish() {
    this.stopped = true;
    this.onended?.();
  }
}
class FakeCompressor extends FakeNode {
  readonly threshold = new FakeParam();
  readonly knee = new FakeParam();
  readonly ratio = new FakeParam();
  readonly attack = new FakeParam();
  readonly release = new FakeParam();
}
class FakeContext {
  state: AudioContextState = "suspended";
  currentTime = 0;
  destination = new FakeNode();
  sources: FakeSource[] = [];
  gains: FakeNode[] = [];
  buffers = 0;
  createGain() {
    const gain = new FakeNode();
    this.gains.push(gain);
    return gain;
  }
  createDynamicsCompressor() {
    return new FakeCompressor();
  }
  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  createBuffer(_channels: number, length: number) {
    this.buffers++;
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
  adapter() {
    return new AudioMixer(this as unknown as AudioContext);
  }
  live() {
    return this.sources.filter((s) => !s.disconnected);
  }
}
describe("audio mixer", () => {
  it("does not allocate before explicit context resume, avoids rapid input and caches three variants", () => {
    const context = new FakeContext();
    const mixer = context.adapter();
    expect(mixer.play("click")).toBe(false);
    mixer.setAmbience("field");
    expect(context.buffers).toBe(0);
    context.state = "running";
    expect(mixer.play("click")).toBe(true);
    expect(mixer.play("click")).toBe(false);
    for (let i = 1; i <= 8; i++) {
      context.currentTime = i;
      expect(mixer.play("click")).toBe(true);
      context.live().forEach((source) => source.finish());
    }
    expect(context.buffers).toBe(3);
    expect(context.live()).toHaveLength(0);
  });
  it("caps live one-shots and allows an important clue to replace low-priority sound", () => {
    const context = new FakeContext();
    const mixer = context.adapter();
    context.state = "running";
    for (let i = 0; i < 12; i++) {
      context.currentTime += 0.1;
      expect(mixer.play("click")).toBe(true);
    }
    context.currentTime += 0.1;
    expect(mixer.play("click")).toBe(false);
    expect(mixer.play("clueFound")).toBe(true);
    expect(context.live()).toHaveLength(12);
    expect(context.sources[0]?.stopped).toBe(true);
  });
  it("does not accumulate repeated ambience requests, crossfades at most two and deallocates on mute/unmount", () => {
    const context = new FakeContext();
    const mixer = context.adapter();
    context.state = "running";
    mixer.setAmbience("forest");
    mixer.setAmbience("forest");
    expect(context.buffers).toBe(1);
    expect(context.live()).toHaveLength(1);
    mixer.setAmbience("shore");
    expect(context.live()).toHaveLength(2);
    expect(context.sources[0]?.scheduledStop).toBe(true);
    mixer.setAmbience("cabin");
    expect(context.live()).toHaveLength(2);
    expect(context.sources[0]?.disconnected).toBe(true);
    mixer.setMuted(true);
    expect(context.live()).toHaveLength(0);
    expect(mixer.play("pigReveal")).toBe(false);
    mixer.setAmbience("field");
    expect(context.live()).toHaveLength(0);
    mixer.setMuted(false);
    expect(mixer.play("pigReveal")).toBe(true);
    mixer.dispose();
    mixer.dispose();
    expect(context.live()).toHaveLength(0);
    expect(context.gains.every((node) => node.disconnected)).toBe(true);
    expect(mixer.play("pigReveal")).toBe(false);
  });
  it("caps steps globally across surface changes", () => {
    const context = new FakeContext();
    const mixer = context.adapter();
    context.state = "running";
    expect(mixer.play("footstepGrass")).toBe(true);
    context.currentTime = 0.12;
    expect(mixer.play("footstepWood")).toBe(false);
    context.currentTime = 0.2;
    expect(mixer.play("footstepWood")).toBe(true);
  });
  it("uses quiet, rate-limited train effects and cancels them immediately on mute", () => {
    const context = new FakeContext();
    const mixer = context.adapter();
    context.state = "running";
    expect(mixer.play("trainChuff")).toBe(true);
    expect(context.gains[context.gains.length - 1]?.gain.value).toBeLessThan(0.7);
    context.currentTime = 0.1;
    expect(mixer.play("trainChuff")).toBe(false);
    expect(mixer.play("trainWhistle")).toBe(true);
    expect(context.gains[context.gains.length - 1]?.gain.value).toBeLessThan(0.5);
    context.currentTime = 2;
    expect(mixer.play("trainWhistle")).toBe(false);
    // A deliberate toot is independent of the ambient whistle cooldown.
    expect(mixer.play("trainToot")).toBe(true);
    context.currentTime = 2.2;
    expect(mixer.play("trainToot")).toBe(false);
    mixer.setMuted(true);
    expect(context.live()).toHaveLength(0);
    expect(mixer.play("trainChuff")).toBe(false);
    expect(mixer.play("trainToot")).toBe(false);
  });
});
