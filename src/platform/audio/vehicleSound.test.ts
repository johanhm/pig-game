import { describe, expect, it } from "vitest";
import { estimateEngine, type VehicleEngineInput } from "./vehicleSound";
const idle: VehicleEngineInput = {
  active: true,
  speedNormalized: 0,
  throttleAmount: 0,
  slipAmount: 0,
  handbrake: false,
  reversing: false,
  brakeAmount: 0,
};
describe("vehicle audio parameters", () => {
  it("uses plausible four-stroke firing order, responsive throttle and tire noise", () => {
    const stopped = estimateEngine(idle, 1);
    expect(stopped.rpm).toBe(900);
    expect(stopped.combustionHz).toBe(30);
    expect(stopped.roadGain).toBe(0);
    const accelerating = estimateEngine({ ...idle, speedNormalized: 0.12, throttleAmount: 1 }, 1);
    expect(accelerating.rpm).toBeGreaterThan(stopped.rpm);
    expect(accelerating.engineGain).toBeGreaterThan(stopped.engineGain);
    expect(
      estimateEngine({ ...idle, speedNormalized: 0.12, slipAmount: 0.8 }, 1).roadGain,
    ).toBeGreaterThan(accelerating.roadGain);
  });
  it("has gear hysteresis and no non-finite parameters even for corrupt transient values", () => {
    expect(estimateEngine({ ...idle, speedNormalized: 0.18 }, 1).gear).toBe(1);
    expect(estimateEngine({ ...idle, speedNormalized: 0.2 }, 1).gear).toBe(2);
    expect(estimateEngine({ ...idle, speedNormalized: 0.16 }, 2).gear).toBe(2);
    expect(estimateEngine({ ...idle, speedNormalized: 0.13 }, 2).gear).toBe(1);
    expect(estimateEngine({ ...idle, speedNormalized: 1, reversing: true }, 5).gear).toBe(1);
    const malformed = estimateEngine(
      {
        ...idle,
        speedNormalized: NaN,
        throttleAmount: Infinity,
        slipAmount: -2,
        brakeAmount: 4,
      },
      NaN,
    );
    expect(Object.values(malformed).every(Number.isFinite)).toBe(true);
    expect(estimateEngine({ ...idle, active: false }, 1).engineGain).toBe(0);
    expect(estimateEngine({ ...idle, active: false }, 1).roadGain).toBe(0);
  });
});

import { VehicleSound } from "./vehicleSound";
import type { AudioMixer } from "./audioMixer";
class Parameter {
  value = 0;
  targets: number[] = [];
  cancelScheduledValues() {}
  setTargetAtTime(value: number) {
    this.value = value;
    this.targets.push(value);
  }
}
class Node {
  disconnected = false;
  connect(other: Node) {
    return other;
  }
  disconnect() {
    this.disconnected = true;
  }
}
class Motor extends Node {
  frequency = new Parameter();
  started = false;
  stopped = false;
  setPeriodicWave() {}
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}
class Gain extends Node {
  gain = new Parameter();
}
class Filter extends Node {
  frequency = new Parameter();
  Q = new Parameter();
  type = "";
}
class Road extends Node {
  buffer: unknown;
  loop = false;
  playbackRate = new Parameter();
  started = false;
  stopped = false;
  start() {
    this.started = true;
  }
  stop() {
    this.stopped = true;
  }
}
class Context {
  state: AudioContextState = "suspended";
  currentTime = 0;
  motors: Motor[] = [];
  roads: Road[] = [];
  filters: Filter[] = [];
  gains: Gain[] = [];
  buffers = 0;
  createOscillator() {
    const node = new Motor();
    this.motors.push(node);
    return node;
  }
  createPeriodicWave() {
    return {};
  }
  createBufferSource() {
    const node = new Road();
    this.roads.push(node);
    return node;
  }
  createBiquadFilter() {
    const node = new Filter();
    this.filters.push(node);
    return node;
  }
  createGain() {
    const node = new Gain();
    this.gains.push(node);
    return node;
  }
  createBuffer(_channels: number, length: number) {
    this.buffers++;
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  }
}
describe("vehicle graph lifecycle", () => {
  it("allocates only after running, throttles per-frame parameter updates and reuses graph", () => {
    const context = new Context();
    const played: string[] = [];
    const mixer = {
      vehicle: new Gain(),
      play: (sound: string) => {
        played.push(sound);
        return true;
      },
    };
    const vehicle = new VehicleSound(
      context as unknown as AudioContext,
      mixer as unknown as AudioMixer,
    );
    vehicle.update(idle);
    expect(context.buffers).toBe(0);
    context.state = "running";
    vehicle.update(idle);
    expect(context.buffers).toBe(1);
    expect(context.motors).toHaveLength(1);
    for (let i = 1; i <= 120; i++) {
      context.currentTime = i / 120;
      vehicle.update({ ...idle, speedNormalized: i / 120, throttleAmount: 1 });
    }
    expect(context.motors[0]?.frequency.targets.length).toBeLessThanOrEqual(21);
    expect(context.buffers).toBe(1);
    context.currentTime = 2;
    vehicle.update({ ...idle, reversing: true });
    context.currentTime = 2.2;
    vehicle.update({ ...idle, reversing: true });
    context.currentTime = 2.5;
    vehicle.update({ ...idle, reversing: true });
    expect(played).toEqual(["reverseBeep", "reverseBeep"]);
    vehicle.update({ ...idle, active: false });
    expect(context.gains.every((g) => g.gain.value === 0)).toBe(true);
    context.currentTime = 3;
    vehicle.update(idle);
    expect(context.buffers).toBe(1);
    vehicle.setEnabled(false);
    expect(context.gains.every((g) => g.gain.value === 0)).toBe(true);
    vehicle.update(idle);
    expect(context.gains.every((g) => g.gain.value === 0)).toBe(true);
    vehicle.dispose();
    vehicle.dispose();
    expect(context.motors[0]?.stopped).toBe(true);
    expect(context.roads[0]?.stopped).toBe(true);
    expect(
      [...context.motors, ...context.roads, ...context.gains, ...context.filters].every(
        (n) => n.disconnected,
      ),
    ).toBe(true);
  });
});
