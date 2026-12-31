import type { SoundtrackMood, VehicleEngineState } from "../../domain/model";
import type { AmbienceId, EffectId } from "./soundBank";
import { AudioMixer } from "./audioMixer";
import { VehicleSound } from "./vehicleSound";
import { createSoundtrackPlayer, type SoundtrackPlayer } from "./soundtrack";

const inactiveVehicle: VehicleEngineState = {
  active: false,
  speedNormalized: 0,
  throttleAmount: 0,
  slipAmount: 0,
  handbrake: false,
  reversing: false,
  brakeAmount: 0,
};
const ambienceByMood: Record<SoundtrackMood, AmbienceId | null> = {
  landing: null,
  overworld: "road",
  farm: "field",
  solglantan: "field",
  kvallsviken: "shore",
  granbacka: "forest",
  tulpanfarmen: "dusk",
  toilet: "cabin",
  reveal: "field",
  finale: null,
};

interface Runtime {
  context: AudioContext;
  mixer: Pick<AudioMixer, "play" | "setMuted" | "setAmbience" | "dispose">;
  vehicle: Pick<VehicleSound, "setEnabled" | "update" | "dispose">;
  soundtrack: SoundtrackPlayer;
}
export interface AudioRuntimeFactory {
  (): Runtime | null;
}
function createBrowserRuntime(): Runtime | null {
  if (typeof window === "undefined") return null;
  const legacyWindow = window as Window & {
    webkitAudioContext?: typeof AudioContext;
  };
  const Constructor = window.AudioContext ?? legacyWindow.webkitAudioContext;
  if (!Constructor) return null;
  let context: AudioContext | null = null;
  try {
    context = new Constructor();
    const mixer = new AudioMixer(context);
    return {
      context,
      mixer,
      vehicle: new VehicleSound(context, mixer),
      soundtrack: createSoundtrackPlayer(context, mixer.music),
    };
  } catch {
    // Playback is optional. Permission or device errors cannot prevent gameplay.
    if (context) void context.close().catch(() => undefined);
    return null;
  }
}

/** Owns one context/mixer per mounted app. Only explicit user gesture may create
 * it; passive scene/vehicle updates never create or resume audio. Pending resume
 * results are guarded against mute, unmount and visibility changes.
 */
export class AudioController {
  private runtime: Runtime | null = null;
  private vehicleState: VehicleEngineState = inactiveVehicle;
  private unlocked = false;
  private hidden = false;
  private disposed = false;
  private resumePending = false;
  private pendingEffect: EffectId | null = null;
  private ambienceTimer: ReturnType<typeof setTimeout> | null = null;
  private ambienceMood: SoundtrackMood | null = null;
  constructor(
    private enabled: boolean,
    private mood: SoundtrackMood,
    private readonly factory: AudioRuntimeFactory = createBrowserRuntime,
  ) {}

  private get mayPlay() {
    return this.enabled && !this.hidden && !this.disposed;
  }
  setSettings(enabled: boolean, mood: SoundtrackMood) {
    if (this.disposed) return;
    this.enabled = enabled;
    this.mood = mood;
    if (!this.mayPlay) this.pause();
    else if (this.runtime?.context.state === "running") this.sync();
    else if (this.unlocked) this.resume(false);
  }
  /** Call directly inside the audio-toggle click, before state dispatch. */
  setEnabledFromGesture(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) this.gesture("click");
    else this.pause();
  }
  setHidden(hidden: boolean) {
    this.hidden = hidden;
    if (hidden) this.pause();
    else if (this.mayPlay && this.unlocked) this.resume(false);
  }
  /** Effect tied to real pointer/key action, safe with autoplay policies. */
  gesture(effect?: EffectId) {
    if (!this.mayPlay) return;
    try {
      this.runtime ??= this.factory();
    } catch {
      return;
    }
    if (!this.runtime) return;
    if (effect) this.pendingEffect = effect;
    this.resume(true);
  }
  /** Simulation, animation and dialogue events may only play if already running. */
  passive(effect: EffectId) {
    if (!this.mayPlay || this.runtime?.context.state !== "running" || !this.unlocked) return;
    this.runtime.mixer.play(effect);
  }
  setVehicle(state: VehicleEngineState) {
    this.vehicleState = state;
    if (this.mayPlay && this.unlocked && this.runtime?.context.state === "running") {
      this.runtime.vehicle.update(state);
    }
  }

  private cancelAmbience() {
    if (this.ambienceTimer !== null) clearTimeout(this.ambienceTimer);
    this.ambienceTimer = null;
    this.ambienceMood = null;
  }
  private sync() {
    const runtime = this.runtime;
    if (!runtime || !this.mayPlay || runtime.context.state !== "running") return;
    this.unlocked = true;
    runtime.mixer.setMuted(false);
    runtime.vehicle.setEnabled(true);
    runtime.vehicle.update(this.vehicleState);
    runtime.soundtrack.setMood(this.mood);
    if (this.ambienceMood !== this.mood) {
      this.cancelAmbience();
      const requestedMood = this.mood;
      this.ambienceMood = requestedMood;
      // Defer one-time loop generation, never on a frame tick or repeated cue.
      this.ambienceTimer = setTimeout(() => {
        this.ambienceTimer = null;
        if (
          this.mayPlay &&
          runtime === this.runtime &&
          this.mood === requestedMood &&
          runtime.context.state === "running"
        )
          runtime.mixer.setAmbience(ambienceByMood[requestedMood]);
      }, 0);
    }
    const effect = this.pendingEffect;
    this.pendingEffect = null;
    if (effect) runtime.mixer.play(effect);
  }
  private resume(gesture: boolean) {
    const runtime = this.runtime;
    if (!runtime || !this.mayPlay || (!gesture && !this.unlocked)) return;
    if (runtime.context.state === "running") {
      this.sync();
      return;
    }
    if (runtime.context.state === "closed" || this.resumePending) return;
    this.resumePending = true;
    // Calling resume synchronously while inside input handler preserves browser gesture.
    void runtime.context
      .resume()
      .then(() => {
        if (runtime !== this.runtime) return;
        this.resumePending = false;
        if (this.mayPlay) this.sync();
        else this.pause();
      })
      .catch(() => {
        if (runtime !== this.runtime) return;
        this.resumePending = false;
        this.pendingEffect = null;
      });
  }
  private pause() {
    this.pendingEffect = null;
    this.cancelAmbience();
    const runtime = this.runtime;
    if (!runtime) return;
    runtime.soundtrack.stop();
    runtime.vehicle.setEnabled(false);
    runtime.mixer.setMuted(true);
    if (runtime.context.state === "running") {
      void runtime.context
        .suspend()
        .then(() => {
          if (runtime === this.runtime && this.mayPlay && this.unlocked) this.resume(false);
        })
        .catch(() => undefined);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.pause();
    const runtime = this.runtime;
    this.runtime = null;
    this.resumePending = false;
    if (!runtime) return;
    runtime.vehicle.dispose();
    runtime.mixer.dispose();
    void runtime.context.close().catch(() => undefined);
  }
}
