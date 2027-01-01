import { carEngineProfile, type CarEngineProfile } from "../../domain/engineProfile";
/** Lazy browser-only procedural Volvo audio. The existing oscillator remains the fallback. */
export class FiringOrderSound {
  private node: AudioWorkletNode | null = null;
  private gain: GainNode | null = null;
  private ready = false;
  private disposed = false;
  private started = false;
  private latest = { active: false, rpm: 900, gas: 0, shifted: false, variant: 0, volume: 0.6 };
  constructor(
    private readonly context: AudioContext,
    private readonly destination: AudioNode,
  ) {}
  get available() {
    return this.ready && !this.disposed;
  }
  start() {
    if (
      this.started ||
      this.disposed ||
      !this.context.audioWorklet ||
      typeof AudioWorkletNode === "undefined"
    )
      return;
    this.started = true;
    void this.load().catch(() => this.fail());
  }
  private async load() {
    const base = `${import.meta.env.BASE_URL}assets/audio/`;
    const response = await fetch(`${base}volvo-engine.wasm`);
    if (!response.ok) throw new Error("Engine WASM unavailable");
    const module = await WebAssembly.compile(await response.arrayBuffer());
    await this.context.audioWorklet.addModule(`${base}volvo-engine-worklet.js`);
    if (this.disposed) return;
    const node = new AudioWorkletNode(this.context, "pig-volvo-engine", {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.node = node;
    this.gain = this.context.createGain();
    this.gain.gain.value = 0;
    node.connect(this.gain).connect(this.destination);
    node.onprocessorerror = () => this.fail();
    node.port.onmessage = ({ data }) => {
      if (this.disposed) return;
      if (data === "failed") this.fail();
      if (data === "ready") {
        this.ready = true;
        this.apply();
      }
    };
    node.port.postMessage({ module, variant: this.latest.variant });
  }
  update(
    active: boolean,
    rpm: number,
    gas: number,
    shifted = false,
    profile?: CarEngineProfile,
    volume = 0.6,
  ) {
    this.latest = { active, rpm, gas, shifted, variant: carEngineProfile(profile).index, volume };
    this.apply();
  }
  private apply() {
    if (!this.ready || !this.node || !this.gain) return;
    this.node.port.postMessage(this.latest);
    const now = this.context.currentTime;
    this.gain.gain.cancelScheduledValues(now);
    this.gain.gain.setTargetAtTime(this.latest.active ? this.latest.volume : 0, now, 0.055);
  }
  private fail() {
    this.ready = false;
    this.node?.disconnect();
    this.node?.port.close();
    this.gain?.disconnect();
    this.node = null;
    this.gain = null;
  }
  dispose() {
    this.disposed = true;
    this.fail();
  }
}
