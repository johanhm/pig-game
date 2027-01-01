import { carEngineProfile } from "../../domain/engineProfile";
import { AudioMixer } from "./audioMixer";
import { FiringOrderSound } from "./firingOrderSound";
import { renderAmbience } from "./soundBank";

import type { VehicleEngineState } from "../../domain/model";
export type VehicleEngineInput = VehicleEngineState;
export interface EngineParameters {
  gear: number;
  rpm: number;
  combustionHz: number;
  engineGain: number;
  engineLowPassHz: number;
  roadGain: number;
  roadFilterHz: number;
  roadPlaybackRate: number;
}
const finiteUnit = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
const thresholds = [0, 0.17, 0.34, 0.58, 0.81, 1] as const;

/** A stylized four-stroke inline-four, two firing events per crank revolution.
 * RPM/gear are audio estimates from existing gameplay, not simulated telemetry.
 */
export function estimateEngine(state: VehicleEngineInput, previousGear: number): EngineParameters {
  const speed = finiteUnit(state.speedNormalized);
  const throttle = finiteUnit(state.throttleAmount);
  const slip = finiteUnit(state.slipAmount);
  const brake = finiteUnit(state.brakeAmount);
  let gear = Number.isInteger(previousGear) ? Math.min(5, Math.max(1, previousGear)) : 1;
  if (state.reversing) gear = 1;
  else {
    while (gear < 5 && speed > (thresholds[gear] ?? 1) + 0.025) gear++;
    while (gear > 1 && speed < (thresholds[gear - 1] ?? 0) - 0.025) gear--;
  }
  const lower = thresholds[gear - 1] ?? 0;
  const upper = thresholds[gear] ?? 1;
  const progress = finiteUnit((speed - lower) / (upper - lower));
  const estimatedRpm = Math.min(
    5200,
    900 +
      (gear === 1 ? 3000 : 2250) * progress +
      680 * throttle +
      290 * slip +
      (gear === 1 ? 0 : 580) -
      brake * 180,
  );
  if (Number.isInteger(state.gear) && state.gear! >= 1 && state.gear! <= 5) gear = state.gear!;
  const profile = carEngineProfile(state.engineProfile);
  const rpm =
    typeof state.rpm === "number" && Number.isFinite(state.rpm)
      ? Math.min(profile.maxRpm, Math.max(profile.idle * 0.85, state.rpm))
      : estimatedRpm;
  const engagement = state.active ? 1 : 0;
  return {
    gear,
    rpm: Math.max(profile.idle * 0.85, rpm),
    combustionHz: (Math.max(profile.idle * 0.85, rpm) * profile.cylinders) / 120,
    engineGain: engagement * (0.065 + 0.085 * throttle + 0.035 * speed),
    engineLowPassHz: 280 + 720 * throttle + 420 * progress,
    roadGain:
      engagement * (0.1 * speed ** 1.65 + 0.13 * slip + 0.055 * (state.handbrake ? 1 : 0) * speed),
    roadFilterHz: 240 + 1350 * speed + 950 * slip,
    roadPlaybackRate: 0.75 + 0.72 * speed + 0.38 * slip,
  };
}

interface VehicleNodes {
  motor: OscillatorNode;
  bodyFilter: BiquadFilterNode;
  motorGain: GainNode;
  road: AudioBufferSourceNode;
  roadFilter: BiquadFilterNode;
  roadGain: GainNode;
}
/** No state changes or data access. Lazily allocates one graph for context lifetime.
 * Use setEnabled(false) before suspending; dispose only on context close.
 */
export class VehicleSound {
  private nodes: VehicleNodes | null = null;
  private enabled = true;
  private disposed = false;
  private gear = 1;
  private lastUpdate = -Infinity;
  private lastReverseAt = -Infinity;
  private active = false;
  private reversing = false;
  private firingOrder: FiringOrderSound;
  constructor(
    private readonly context: AudioContext,
    private readonly mixer: AudioMixer,
  ) {
    this.firingOrder = new FiringOrderSound(context, mixer.vehicle);
  }
  private createNodes(): VehicleNodes {
    const { context } = this;
    const motor = context.createOscillator();
    const harmonics = new Float32Array([0, 0.82, 0.44, 0.33, 0.22, 0.14, 0.09, 0.065, 0.04, 0.025]);
    motor.setPeriodicWave(
      context.createPeriodicWave(new Float32Array(harmonics.length), harmonics),
    );
    motor.frequency.value = 30;
    const bodyFilter = context.createBiquadFilter();
    bodyFilter.type = "lowpass";
    bodyFilter.frequency.value = 400;
    bodyFilter.Q.value = 0.8;
    const motorGain = context.createGain();
    motorGain.gain.value = 0;
    motor.connect(bodyFilter);
    bodyFilter.connect(motorGain);
    motorGain.connect(this.mixer.vehicle);
    const road = context.createBufferSource();
    const samples = renderAmbience("road", 22050, 5);
    const buffer = context.createBuffer(1, samples.length, 22050);
    buffer.getChannelData(0).set(samples);
    road.buffer = buffer;
    road.loop = true;
    const roadFilter = context.createBiquadFilter();
    roadFilter.type = "bandpass";
    roadFilter.frequency.value = 700;
    roadFilter.Q.value = 0.65;
    const roadGain = context.createGain();
    roadGain.gain.value = 0;
    road.connect(roadFilter);
    roadFilter.connect(roadGain);
    roadGain.connect(this.mixer.vehicle);
    motor.start();
    road.start();
    this.nodes = { motor, bodyFilter, motorGain, road, roadFilter, roadGain };
    return this.nodes;
  }
  private retarget(param: AudioParam, value: number, now: number, timeConstant: number) {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, timeConstant);
  }
  update(input: VehicleEngineInput): void {
    if (this.disposed || !this.enabled || this.context.state !== "running") return;
    if (!input.active) {
      if (this.active) this.fadeOut();
      return;
    }
    const now = this.context.currentTime;
    const reversingChanged = input.reversing !== this.reversing;
    if (this.active && !reversingChanged && now - this.lastUpdate < 0.05) return;
    const nodes = this.nodes ?? this.createNodes();
    const sound = estimateEngine(input, this.gear);
    const shifted = this.gear !== sound.gear;
    this.gear = sound.gear;
    this.firingOrder.start();
    this.firingOrder.update(
      true,
      sound.rpm,
      finiteUnit(input.throttleAmount),
      shifted,
      input.engineProfile,
      input.soundMode === "toy-flight" ? 0.32 : 0.6,
    );
    this.retarget(nodes.motor.frequency, sound.combustionHz, now, 0.085);
    this.retarget(nodes.bodyFilter.frequency, sound.engineLowPassHz, now, 0.1);
    this.retarget(
      nodes.motorGain.gain,
      this.firingOrder.available ? 0 : sound.engineGain,
      now,
      0.075,
    );
    this.retarget(
      nodes.roadGain.gain,
      input.soundMode === "toy-flight" ? 0.18 * finiteUnit(input.throttleAmount) : sound.roadGain,
      now,
      0.075,
    );
    this.retarget(nodes.roadFilter.frequency, sound.roadFilterHz, now, 0.09);
    this.retarget(nodes.road.playbackRate, sound.roadPlaybackRate, now, 0.08);
    if (input.reversing && (!this.reversing || now - this.lastReverseAt >= 0.42)) {
      if (this.mixer.play("reverseBeep")) this.lastReverseAt = now;
    }
    this.reversing = input.reversing;
    this.lastUpdate = now;
    this.active = true;
  }
  private fadeOut() {
    this.active = false;
    this.firingOrder.update(false, 900, 0);
    this.reversing = false;
    this.gear = 1;
    this.lastUpdate = -Infinity;
    if (!this.nodes) return;
    const now = this.context.currentTime;
    this.retarget(this.nodes.motorGain.gain, 0, now, 0.07);
    this.retarget(this.nodes.roadGain.gain, 0, now, 0.07);
  }
  setEnabled(enabled: boolean) {
    if (this.disposed) return;
    this.enabled = enabled;
    if (!enabled) this.fadeOut();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.firingOrder.dispose();
    const nodes = this.nodes;
    this.nodes = null;
    if (!nodes) return;
    try {
      nodes.motor.stop();
    } catch {
      /* already stopped */
    }
    try {
      nodes.road.stop();
    } catch {
      /* already stopped */
    }
    for (const node of Object.values(nodes)) node.disconnect();
  }
}
