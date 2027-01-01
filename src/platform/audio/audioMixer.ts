import { type AmbienceId, type EffectId, renderAmbience, renderEffect } from "./soundBank";

/** Platform-only WebAudio adapter.  Source generation stays pure in soundBank.
 * Existing authored soundtrack and engine control can connect to music/vehicle buses
 * without changing notes, timing or game-state semantics.
 */
const SAMPLE_RATE = 22050;
const VARIANTS = 3;
const MAX_VOICES = 12;
const EFFECT_MIN_INTERVAL: Partial<Record<EffectId, number>> = {
  click: 0.06,
  talk: 0.22,
  talkSunny: 0.4,
  talkSoft: 0.4,
  talkLow: 0.4,
  pigRustle: 0.3,
  pigReveal: 0.55,
  footstepGrass: 0.18,
  footstepGravel: 0.18,
  footstepWood: 0.18,
  reverseBeep: 0.3,
  trainChuff: 0.22,
  trainWhistle: 12,
  trainToot: 1.7,
  brakeSkid: 0.28,
  clueFound: 0.15,
  trackFound: 0.15,
};
const PRIORITY = new Set<EffectId>([
  "pigReveal",
  "clueFound",
  "trackFound",
  "success",
  "error",
  "horn",
  "trainToot",
]);
const FOOTSTEPS = new Set<EffectId>(["footstepGrass", "footstepGravel", "footstepWood"]);

interface Voice {
  source: AudioBufferSourceNode;
  trim: GainNode;
  started: number;
  id: EffectId;
}
interface AmbienceVoice {
  source: AudioBufferSourceNode;
  trim: GainNode;
  id: AmbienceId;
}
export class AudioMixer {
  readonly music: GainNode;
  readonly effects: GainNode;
  readonly vehicle: GainNode;
  readonly ambience: GainNode;
  private readonly output: GainNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly voices = new Map<AudioBufferSourceNode, Voice>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly ambienceVoices = new Set<AmbienceVoice>();
  private readonly counts = new Map<EffectId, number>();
  private readonly last = new Map<EffectId, number>();
  private currentAmbience: AmbienceVoice | null = null;
  private lastFootstep = -Infinity;
  private muted = false;
  private disposed = false;
  constructor(private readonly context: AudioContext) {
    this.music = context.createGain();
    this.effects = context.createGain();
    this.vehicle = context.createGain();
    this.ambience = context.createGain();
    this.output = context.createGain();
    this.compressor = context.createDynamicsCompressor();
    this.music.gain.value = 0.58;
    this.effects.gain.value = 0.38;
    this.vehicle.gain.value = 0.6;
    this.ambience.gain.value = 0.13;
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 5;
    this.compressor.attack.value = 0.006;
    this.compressor.release.value = 0.12;
    this.output.gain.value = 0.8;
    this.music.connect(this.compressor);
    this.effects.connect(this.compressor);
    this.vehicle.connect(this.compressor);
    this.ambience.connect(this.compressor);
    this.compressor.connect(this.output);
    this.output.connect(context.destination);
  }
  private get canPlay() {
    return !this.disposed && !this.muted && this.context.state === "running";
  }
  private makeBuffer(samples: Float32Array): AudioBuffer {
    const buffer = this.context.createBuffer(1, samples.length, SAMPLE_RATE);
    // set avoids ArrayBufferLike generic mismatch between browsers/TS libs.
    buffer.getChannelData(0).set(samples);
    return buffer;
  }
  private bufferFor(effect: EffectId, variant: number): AudioBuffer {
    const key = effect + ":" + variant;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const buffer = this.makeBuffer(renderEffect(effect, SAMPLE_RATE, variant));
    this.buffers.set(key, buffer);
    return buffer;
  }
  play(effect: EffectId): boolean {
    if (!this.canPlay) return false;
    const now = this.context.currentTime;
    const elapsed = now - (this.last.get(effect) ?? -Infinity);
    if (elapsed < (EFFECT_MIN_INTERVAL[effect] ?? 0.045)) return false;
    if (FOOTSTEPS.has(effect) && now - this.lastFootstep < 0.18) return false;
    // Never let repeated input indefinitely grow source nodes. Priority notices
    // may replace the oldest nonpriority cue; otherwise discard the new sound.
    if (this.voices.size >= MAX_VOICES) {
      if (!PRIORITY.has(effect)) return false;
      const oldest = [...this.voices.values()].find((voice) => !PRIORITY.has(voice.id));
      if (!oldest) return false;
      // Disconnect immediately to preserve the hard cap. This only happens on
      // exceptional spam; apply normal voice releases in the sample itself.
      this.stopVoice(oldest);
    }
    const variant = (this.counts.get(effect) ?? 0) % VARIANTS;
    const source = this.context.createBufferSource();
    source.buffer = this.bufferFor(effect, variant);
    const trim = this.context.createGain();
    trim.gain.value = FOOTSTEPS.has(effect)
      ? 0.56
      : effect.startsWith("animal")
        ? 0.65
        : effect === "reverseBeep"
          ? 0.75
          : effect === "trainChuff"
            ? 0.58
            : effect === "trainWhistle"
              ? 0.44
              : 1;
    source.connect(trim);
    trim.connect(this.effects);
    const voice = { source, trim, started: now, id: effect };
    this.voices.set(source, voice);
    source.onended = () => this.releaseVoice(voice);
    source.start(now);
    this.last.set(effect, now);
    this.counts.set(effect, variant + 1);
    if (FOOTSTEPS.has(effect)) this.lastFootstep = now;
    return true;
  }
  private releaseVoice(voice: Voice) {
    if (!this.voices.delete(voice.source)) return;
    voice.source.onended = null;
    voice.source.disconnect();
    voice.trim.disconnect();
  }
  private stopVoice(voice: Voice) {
    this.releaseVoice(voice);
    try {
      voice.source.stop();
    } catch {
      /* already stopped */
    }
  }
  /** This renders one small (~900 KiB) original loop on a scene transition.
   * For mobile smoothness schedule this method from an idle callback/effect,
   * never from the simulation frame loop. Only active and fading loop exist.
   */
  setAmbience(id: AmbienceId | null): void {
    if (this.disposed || (id && !this.canPlay)) return;
    if (id === (this.currentAmbience?.id ?? null)) return;
    const now = this.context.currentTime;
    // On rapid transitions cancel prior fading loops; at most two coexist.
    for (const voice of this.ambienceVoices)
      if (voice !== this.currentAmbience) this.stopAmbience(voice);
    const previous = this.currentAmbience;
    this.currentAmbience = null;
    if (previous) {
      previous.trim.gain.cancelScheduledValues(now);
      previous.trim.gain.setTargetAtTime(0.0001, now, 0.12);
      try {
        previous.source.stop(now + 0.5);
      } catch {
        this.releaseAmbience(previous);
      }
    }
    if (id) {
      const source = this.context.createBufferSource();
      source.loop = true;
      source.buffer = this.makeBuffer(renderAmbience(id, SAMPLE_RATE, 10));
      const trim = this.context.createGain();
      trim.gain.value = 0.0001;
      source.connect(trim);
      trim.connect(this.ambience);
      trim.gain.setTargetAtTime(1, now, 0.12);
      const voice = { source, trim, id };
      this.currentAmbience = voice;
      this.ambienceVoices.add(voice);
      source.onended = () => this.releaseAmbience(voice);
      source.start(now);
    }
  }
  private releaseAmbience(voice: AmbienceVoice) {
    if (!this.ambienceVoices.delete(voice)) return;
    voice.source.onended = null;
    voice.source.disconnect();
    voice.trim.disconnect();
    if (this.currentAmbience === voice) this.currentAmbience = null;
  }
  private stopAmbience(voice: AmbienceVoice) {
    this.releaseAmbience(voice);
    try {
      voice.source.stop();
    } catch {
      /* already stopped */
    }
  }
  /** Mute immediately prevents new cues and cancels active one-shots. The hook
   * owns resume/suspend and soundtrack scheduling, never the mixer.
   */
  setMuted(muted: boolean) {
    if (this.disposed || this.muted === muted) return;
    this.muted = muted;
    this.output.gain.cancelScheduledValues(this.context.currentTime);
    this.output.gain.setTargetAtTime(muted ? 0 : 0.8, this.context.currentTime, 0.02);
    if (muted) {
      for (const voice of this.voices.values()) this.stopVoice(voice);
      for (const voice of this.ambienceVoices) this.stopAmbience(voice);
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const voice of this.voices.values()) this.stopVoice(voice);
    for (const voice of this.ambienceVoices) this.stopAmbience(voice);
    this.buffers.clear();
    this.music.disconnect();
    this.effects.disconnect();
    this.vehicle.disconnect();
    this.ambience.disconnect();
    this.compressor.disconnect();
    this.output.disconnect();
  }
}
