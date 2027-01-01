// @vitest-environment node
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

it("instantiates the genuine C++ WASM worklet and produces finite responsive stereo samples", () => {
  const module = new WebAssembly.Module(readFileSync("public/assets/audio/volvo-engine.wasm"));
  expect(WebAssembly.Module.imports(module)).toEqual([]);
  type Worklet = {
    port: { onmessage: (event: { data: unknown }) => void };
    process: (inputs: unknown[], outputs: Float32Array[][]) => boolean;
  };
  let Processor: new () => Worklet;
  const messages: unknown[] = [];
  runInNewContext(readFileSync("public/assets/audio/volvo-engine-worklet.js", "utf8"), {
    AudioWorkletProcessor: class {
      port = {
        onmessage() {},
        postMessage(data: unknown) {
          messages.push(data);
        },
      };
    },
    registerProcessor: (_: string, value: new () => Worklet) => {
      Processor = value;
    },
    sampleRate: 44100,
    WebAssembly,
    Float32Array,
    Error,
  });
  const processor = new Processor!();
  processor.port.onmessage({ data: { module } });
  expect(messages).toEqual(["ready"]);
  const l = new Float32Array(128),
    r = new Float32Array(128);
  const output = [[l, r]];
  processor.port.onmessage({ data: { rpm: 900, gas: 0.12, active: true } });
  for (let i = 0; i < 20; i++) processor.process([], output);
  const idle = [...l];
  expect([...l, ...r].every(Number.isFinite)).toBe(true);
  expect(idle.some((x) => Math.abs(x) > 0.001)).toBe(true);
  processor.port.onmessage({ data: { rpm: 4200, gas: 1, active: true, shifted: true } });
  for (let i = 0; i < 50; i++) processor.process([], output);
  expect([...l, ...r].every(Number.isFinite)).toBe(true);
  expect(idle).not.toEqual([...l]);
  // All fleet profiles use the real upstream-derived engine at distinct variants.
  const waveByVariant: number[][] = [];
  for (const variant of [0, 2, 4, 5]) {
    processor.port.onmessage({ data: { variant, rpm: 1600, gas: 0.8, active: true } });
    for (let i = 0; i < 50; i++) processor.process([], output);
    expect([...l, ...r].every(Number.isFinite)).toBe(true);
    expect([...l].some((x) => Math.abs(x) > 0.001)).toBe(true);
    waveByVariant.push([...l]);
  }
  expect(new Set(waveByVariant.map((wave) => JSON.stringify(wave))).size).toBe(4);
  expect(messages).toEqual(["ready"]);
  processor.port.onmessage({ data: { active: false } });
  const silent = [[new Float32Array(128), new Float32Array(128)]];
  expect(processor.process([], silent)).toBe(true);
  expect(silent[0][0].every((x) => x === 0)).toBe(true);
});
