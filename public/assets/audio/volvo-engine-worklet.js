/* Engine audio adapter for Meenic/Firing Order; see vendor/firing-order/LICENSE. */
class VolvoEngineProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.engine = null;
    this.active = false;
    this.variant = 0;
    this.position = 256;
    this.block = null;
    this.phase = 0;
    this.previous = [0, 0];
    this.next = [0, 0];
    this.port.onmessage = ({ data }) => {
      try {
        if (data.module) {
          this.engine = new WebAssembly.Instance(data.module).exports;
          this.engine._initialize();
          this.variant = data.variant ?? 0;
          if (!this.engine.pig_init(this.variant)) throw new Error("Engine initialization failed");
          this.port.postMessage("ready");
        } else if (this.engine) {
          this.active = Boolean(data.active);
          if (this.active) {
            const variant = data.variant ?? 0;
            if (variant !== this.variant) {
              if (!this.engine.pig_init(variant)) throw new Error("Engine variant unavailable");
              this.variant = variant;
              this.position = 256;
              this.phase = 0;
              this.previous = [0, 0];
              this.next = [0, 0];
            }
            this.engine.pig_hold(data.rpm, data.gas, data.shifted ? 1 : 0);
          } else {
            this.position = 256;
            this.phase = 0;
            this.previous = [0, 0];
            this.next = [0, 0];
          }
        }
      } catch {
        this.fail();
      }
    };
  }
  fail() {
    this.active = false;
    this.engine = null;
    this.port.postMessage("failed");
  }
  advance() {
    this.previous[0] = this.next[0];
    this.previous[1] = this.next[1];
    if (this.position === 256) {
      const ptr = this.engine.pig_render(256);
      if (!ptr) throw new Error("Engine render failed");
      this.block = new Float32Array(this.engine.memory.buffer, ptr, 512);
      this.position = 0;
    }
    const offset = this.position++ * 2;
    this.next[0] = this.block[offset];
    this.next[1] = this.block[offset + 1];
  }
  process(_inputs, outputs) {
    if (!this.engine || !this.active) return true;
    try {
      const channels = outputs[0];
      const ratio = 48000 / sampleRate;
      for (let i = 0; i < channels[0].length; i++) {
        this.phase += ratio;
        while (this.phase >= 1) {
          this.advance();
          this.phase--;
        }
        channels[0][i] = this.previous[0] + (this.next[0] - this.previous[0]) * this.phase;
        if (channels[1])
          channels[1][i] = this.previous[1] + (this.next[1] - this.previous[1]) * this.phase;
      }
    } catch {
      this.fail();
    }
    return true;
  }
}
registerProcessor("pig-volvo-engine", VolvoEngineProcessor);
