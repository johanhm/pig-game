/** Original, deterministic, sampled sound design; no downloaded recordings.
 * No browser API, filesystem, network or audio output. Audio adapter owns buffers/playback.
 */
import { VOCAL_EFFECTS, renderVocal, vocalDurations, type VocalEffect } from "./vocalEffects";
export const EFFECTS = [
  ...VOCAL_EFFECTS,
  "animalPig",
  "animalBoar",
  "click",
  "success",
  "error",
  "talk",
  "travel",
  "engine",
  "trafficPassBy",
  "trainChuff",
  "trainWhistle",
  "trainToot",
  "playerWhistle",
  "horn",
  "shadowRustle",
  "pigRustle",
  "pigReveal",
  "footstepGrass",
  "footstepGravel",
  "footstepWood",
  "clueFound",
  "trackFound",
  "latch",
  "brakeSkid",
  "toiletFlush",
  "reverseBeep",
] as const;
export type EffectId = (typeof EFFECTS)[number];

export const AMBIENCES = ["field", "shore", "forest", "dusk", "road", "cabin"] as const;
export type AmbienceId = (typeof AMBIENCES)[number];

const TAU = Math.PI * 2;
const mix = (a: number, b: number, weight: number) => a + (b - a) * weight;
const unit = (value: number) => Math.min(1, Math.max(0, value));
const curve = (x: number) => unit(x) ** 2 * (3 - 2 * unit(x));
const osc = (cycles: number) => Math.sin(TAU * cycles);
const decay = (t: number, rate: number) => Math.exp(-Math.max(t, 0) * rate);
function pulse(t: number, start: number, duration: number, rise = 0.008): number {
  const local = t - start;
  if (local < 0 || local >= duration) return 0;
  return curve(local / rise) * curve((duration - local) / Math.max(0.018, duration * 0.28));
}
function rng(seed: number) {
  let state = seed >>> 0 || 0xa82f073b;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 2147483648 - 1;
  };
}
class Noise {
  private low = 0;
  private mid = 0;
  private high = 0;
  private readonly random: () => number;
  private readonly slowK: number;
  private readonly midK: number;
  private readonly highK: number;
  constructor(seed: number, rate: number) {
    this.random = rng(seed);
    const alpha = (frequency: number) => 1 - Math.exp((-TAU * frequency) / rate);
    this.slowK = alpha(160);
    this.midK = alpha(1350);
    this.highK = alpha(5100);
  }
  next() {
    const w = this.random();
    this.low += this.slowK * (w - this.low);
    this.mid += this.midK * (w - this.mid);
    this.high += this.highK * (w - this.high);
    return {
      low: this.low * 3,
      mid: (this.mid - this.low) * 2,
      grain: (this.high - this.mid) * 2,
      white: w,
    };
  }
}
function hashWord(word: string, seed: number) {
  let hash = (2166136261 ^ seed) >>> 0;
  for (const char of word) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return hash;
}
const durations: Record<EffectId, number> = {
  ...vocalDurations,
  animalPig: 0.8,
  animalBoar: 0.68,
  click: 0.12,
  success: 0.75,
  error: 0.3,
  talk: 0.47,
  travel: 0.46,
  engine: 0.65,
  trafficPassBy: 1.45,
  trainChuff: 0.38,
  trainWhistle: 1.05,
  trainToot: 1.62,
  playerWhistle: 0.75,
  horn: 0.44,
  shadowRustle: 0.63,
  pigRustle: 0.62,
  pigReveal: 1.05,
  footstepGrass: 0.22,
  footstepGravel: 0.24,
  footstepWood: 0.22,
  clueFound: 0.55,
  trackFound: 0.4,
  latch: 0.38,
  brakeSkid: 0.52,
  toiletFlush: 1.6,
  reverseBeep: 0.21,
};
const peaks: Record<EffectId, number> = {
  ...(Object.fromEntries(
    VOCAL_EFFECTS.map((id) => [id, id.startsWith("talk") ? 0.39 : 0.54]),
  ) as Record<VocalEffect, number>),
  animalPig: 0.52,
  animalBoar: 0.48,
  click: 0.35,
  success: 0.62,
  error: 0.46,
  talk: 0.38,
  travel: 0.5,
  engine: 0.65,
  trafficPassBy: 0.35,
  trainChuff: 0.36,
  trainWhistle: 0.45,
  trainToot: 0.64,
  playerWhistle: 0.4,
  horn: 0.65,
  shadowRustle: 0.42,
  pigRustle: 0.64,
  pigReveal: 0.72,
  footstepGrass: 0.4,
  footstepGravel: 0.43,
  footstepWood: 0.42,
  clueFound: 0.58,
  trackFound: 0.5,
  latch: 0.44,
  brakeSkid: 0.6,
  toiletFlush: 0.47,
  reverseBeep: 0.48,
};
type NoiseSample = ReturnType<Noise["next"]>;
const maxRate = 96_000;
function validateRate(rate: number) {
  if (!Number.isInteger(rate) || rate < 16_000 || rate > maxRate)
    throw new RangeError("sampleRate must be an integer between 16000 and 96000");
}
function pigGrunt(t: number, duration: number, base: number, n: NoiseSample, variation: number) {
  if (t < 0 || t >= duration) return 0;
  const u = t / duration;
  // Glottal pulses with changing pitch, nostril/tongue formants and nasal turbulence.
  const phase = base * (t - t * u * 0.36) + 0.42 * osc(8.7 * t) + variation * 0.027 * t * base;
  const voice = osc(phase) * 0.68 + osc(phase * 2 + 0.09) * 0.22 + osc(phase * 3) * 0.16;
  const rasp = (n.low * 0.52 + n.mid * 0.36) * (0.44 + 0.56 * Math.abs(osc(phase)));
  const nasal = osc(phase * 5 + 0.13) * 0.09 + osc(phase * 7) * 0.04;
  const breath = (n.grain * 0.24 + n.mid * 0.36) * decay(t, 7);
  const attack = pulse(t, 0, duration, duration * 0.075);
  return attack * (voice * 0.63 + rasp * 0.59 + nasal + breath);
}
function bell(t: number, start: number, frequency: number, lifetime: number) {
  const x = t - start;
  return (
    pulse(t, start, lifetime, 0.006) *
    decay(x, 8.5) *
    (osc(frequency * x) + 0.22 * osc(frequency * 2.013 * x) + 0.1 * osc(frequency * 3.09 * x))
  );
}
function motor(t: number, hz: number, n: NoiseSample) {
  // Combustion-like uneven cycle, broad low order harmonics plus filtered air.
  const p = hz * t + 0.12 * osc(t * 3.7);
  return (
    (0.66 * osc(p) +
      0.28 * osc(p * 2 + 0.15) +
      0.19 * osc(p * 3 + 0.05) +
      0.1 * osc(p * 5) +
      0.04 * osc(p * 8)) *
      (0.88 + 0.12 * osc((t * hz) / 2)) +
    0.16 * n.low +
    0.1 * n.mid
  );
}
function effectAt(id: EffectId, t: number, n: NoiseSample, variation: number) {
  const pitch = 1 + 0.055 * variation;
  if ((VOCAL_EFFECTS as readonly string[]).includes(id))
    return renderVocal(id as VocalEffect, t, n, variation);
  switch (id) {
    case "click":
      return (
        pulse(t, 0, 0.1, 0.003) *
        decay(t, 37) *
        (n.mid * 0.75 + n.grain * 0.27 + osc(770 * t) * 0.32)
      );
    case "success":
      return 0.68 * bell(t, 0, 620 * pitch, 0.55) + 0.5 * bell(t, 0.095, 910 * pitch, 0.64);
    case "error":
      return (
        pulse(t, 0, 0.28, 0.012) *
        decay(t, 7) *
        (0.65 * osc(210 * t - 145 * t * t) + 0.18 * osc(421 * t - 290 * t * t) + 0.15 * n.mid)
      );
    case "talk":
      return [0.0, 0.1, 0.22, 0.32].reduce((sum, start, i) => {
        const x = t - start;
        if (x < 0) return sum;
        const f = pitch * ([176, 205, 159, 188][i] ?? 180);
        return (
          sum +
          pulse(t, start, 0.105, 0.012) *
            (0.55 * osc(f * x - 60 * x * x) + 0.18 * osc(3 * f * x) + 0.15 * n.mid)
        );
      }, 0);
    case "travel": {
      const wind = pulse(t, 0, 0.43, 0.06) * (n.mid + 0.3 * n.grain) * osc(0.38 + 1.05 * t);
      return wind * 0.55 + 0.48 * bell(t, 0.16, 580 * pitch, 0.28);
    }
    case "engine":
      return pulse(t, 0, 0.64, 0.025) * motor(t, 22 + 30 * t, n) * (0.5 + 0.5 * curve(t / 0.24));
    case "trafficPassBy": {
      const swell = pulse(t, 0, 1.44, 0.55);
      const cycles = pitch * (43 * t - 8 * t * t);
      return (
        swell *
        (0.46 * osc(cycles) +
          0.28 * osc(2 * cycles) +
          0.17 * osc(4 * cycles) +
          0.36 * n.low +
          0.23 * n.mid)
      );
    }
    case "trainChuff": {
      // A sharp steam exhaust pulse with a low piston thump, airy pressure
      // release and a tiny connecting-rod tick. No rhythm track or recordings.
      const blast = pulse(t, 0, 0.31, 0.012) * decay(t, 8);
      const pressure = n.low * 0.68 + n.mid * 0.42 + n.grain * 0.22;
      const piston = osc(pitch * (69 * t - 48 * t * t)) * 0.48 * decay(t, 16);
      const rod = pulse(t, 0.07, 0.08, 0.004) * (osc(1260 * pitch * t) + n.grain) * 0.17;
      return blast * (pressure + piston) + rod;
    }
    case "trainWhistle": {
      // One gently rising/falling, hollow steam whistle; its closely coupled
      // pipe resonances and breath noise are original sound design, not music.
      const envelope = pulse(t, 0, 1.02, 0.12);
      const phase = pitch * (378 * t + 10 * t * t) + 0.65 * osc(4.5 * t);
      return (
        envelope *
        (0.57 * osc(phase) +
          0.25 * osc(2.015 * phase + 0.08) +
          0.16 * osc(3.008 * phase) +
          n.mid * 0.1 +
          n.grain * 0.06)
      );
    }
    case "trainToot": {
      // Two valve openings in a heritage steam whistle. A breathy pressure
      // onset, three close pipe resonances and mild flutter, then venting.
      const blast = (start: number, duration: number, drift: number) => {
        const u = t - start;
        if (u < 0 || u >= duration) return 0;
        const pressure = pulse(t, start, duration, 0.06);
        const phase = pitch * (335 * u + 34 * u * u - 31 * u * u * u) + 0.13 * osc(8.7 * u);
        const pipe =
          0.64 * osc(phase) +
          0.27 * osc(1.195 * phase + drift) +
          0.18 * osc(1.503 * phase + 0.22) +
          0.12 * osc(2.01 * phase) +
          0.05 * osc(3.018 * phase);
        const breath = (n.mid * 0.16 + n.grain * 0.11) * (0.55 + 0.7 * decay(u, 13));
        return pressure * ((0.94 + 0.06 * osc(11 * u)) * pipe + breath);
      };
      return blast(0, 0.57, 0) + blast(0.76, 0.81, 0.2);
    }
    case "playerWhistle": {
      const chirp = (u: number) =>
        osc(pitch * (860 * u + 650 * u * u - 380 * u * u * u)) +
        0.07 * osc(2 * pitch * (860 * u + 650 * u * u - 380 * u * u * u)) +
        0.04 * n.grain;
      return pulse(t, 0.02, 0.28, 0.035) * chirp(t) + pulse(t, 0.35, 0.36, 0.025) * chirp(t - 0.35);
    }
    case "horn":
      return (
        pulse(t, 0, 0.42, 0.026) *
        (0.62 * osc(406 * pitch * t) +
          0.57 * osc(496 * pitch * t) +
          0.2 * osc(812 * pitch * t) +
          0.16 * osc(992 * pitch * t))
      );
    case "shadowRustle":
      return (
        pulse(t, 0, 0.62, 0.08) *
        (n.mid * 0.55 + n.grain * 0.29 + n.low * 0.45) *
        (0.45 + 0.22 * osc(23 * t) + 0.2 * osc(43 * t))
      );
    case "animalPig":
      return (
        0.75 * pigGrunt(t, 0.3, 75 * pitch, n, variation) +
        0.52 * pigGrunt(t - 0.36, 0.39, 88 * pitch, n, variation)
      );
    case "animalBoar":
      return (
        0.8 * pigGrunt(t, 0.38, 63 * pitch, n, variation) +
        0.57 * pigGrunt(t - 0.31, 0.31, 61 * pitch, n, variation) +
        0.18 * n.low * pulse(t, 0, 0.64, 0.04)
      );
    case "pigRustle":
      return (
        0.72 * pigGrunt(t, 0.32, 99 * pitch, n, variation) +
        0.57 * pigGrunt(t - 0.26, 0.33, 124 * pitch, n, variation) +
        pulse(t, 0.03, 0.4, 0.05) * n.grain * 0.17
      );
    case "pigReveal":
      return (
        0.71 * pigGrunt(t, 0.35, 122 * pitch, n, variation) +
        0.82 * pigGrunt(t - 0.34, 0.42, 154 * pitch, n, variation) +
        0.16 * bell(t, 0.67, 760 * pitch, 0.35)
      );
    case "footstepGrass":
      return (
        pulse(t, 0, 0.2, 0.007) *
        decay(t, 16) *
        (0.28 * osc(73 * pitch * t) + 0.54 * n.mid + 0.38 * n.grain + 0.2 * n.low)
      );
    case "footstepGravel":
      return (
        pulse(t, 0, 0.22, 0.003) *
        decay(t, 17) *
        (0.36 * n.low + 0.55 * n.mid + 0.5 * n.grain) *
        (0.72 + 0.28 * osc(82 * t))
      );
    case "footstepWood":
      return (
        pulse(t, 0, 0.21, 0.005) *
        decay(t, 20) *
        (0.46 * osc(97 * pitch * t) + 0.24 * osc(185 * pitch * t) + 0.22 * n.grain + 0.23 * n.low)
      );
    case "clueFound":
      return (
        0.75 * bell(t, 0, 880 * pitch, 0.45) +
        0.32 * bell(t, 0.12, 1180 * pitch, 0.4) +
        pulse(t, 0, 0.17, 0.01) * n.grain * decay(t, 24) * 0.15
      );
    case "trackFound":
      return (
        0.45 * bell(t, 0.035, 680 * pitch, 0.36) +
        pulse(t, 0, 0.21, 0.007) * (n.grain * 0.48 + n.mid * 0.26) * decay(t, 10)
      );
    case "latch":
      return (
        pulse(t, 0, 0.3, 0.006) * decay(t, 9) * (n.grain * 0.36 + n.mid * 0.24) +
        0.4 * bell(t, 0.07, 1200 * pitch, 0.18) +
        pulse(t, 0.14, 0.21, 0.006) *
          decay(t - 0.14, 17) *
          (0.48 * osc(127 * pitch * (t - 0.14)) + 0.25 * n.low)
      );
    case "brakeSkid":
      return (
        pulse(t, 0, 0.51, 0.03) *
        (0.5 * n.mid + 0.25 * n.grain + 0.14 * osc(960 * t - 500 * t * t)) *
        (0.6 + 0.4 * osc(t * 19))
      );
    case "toiletFlush":
      return (
        pulse(t, 0, 1.58, 0.08) *
        (0.58 * n.mid + 0.45 * n.low + 0.16 * n.grain) *
        (0.7 + 0.28 * osc(11 * t) + 0.13 * osc(33 * t)) *
        decay(Math.max(0, t - 0.4), 1.6)
      );
    case "reverseBeep":
      return pulse(t, 0, 0.2, 0.01) * (0.8 * osc(950 * pitch * t) + 0.15 * osc(1900 * pitch * t));
    default:
      return 0;
  }
}
function normalize(data: Float32Array, targetPeak: number): Float32Array {
  // Force DC and exact ends near zero without hard clipping; peak normalization is offline once.
  let mean = 0;
  for (const x of data) mean += x;
  mean /= Math.max(1, data.length);
  let peak = 0;
  const fade = Math.max(1, Math.min(128, Math.floor(data.length / 16)));
  for (let i = 0; i < data.length; i++) {
    const edge = Math.min(1, i / fade, (data.length - 1 - i) / fade);
    data[i] = ((data[i] ?? 0) - mean) * edge;
    peak = Math.max(peak, Math.abs(data[i] ?? 0));
  }
  if (peak > 0)
    for (let i = 0; i < data.length; i++) data[i] = ((data[i] ?? 0) * targetPeak) / peak;
  return data;
}
export function renderEffect(id: EffectId, sampleRate: number, variant = 0): Float32Array {
  validateRate(sampleRate);
  if (!Number.isSafeInteger(variant) || variant < 0 || variant > 1023)
    throw new RangeError("Invalid variant");
  const samples = new Float32Array(Math.round(sampleRate * durations[id]));
  const seed = hashWord(id, variant);
  const noise = new Noise(seed, sampleRate);
  const variation = ((seed % 2001) - 1000) / 1000;
  for (let i = 0; i < samples.length; i++)
    samples[i] = effectAt(id, i / sampleRate, noise.next(), variation);
  return normalize(samples, peaks[id]);
}

/** A quiet, loopable field/shore/forest/dusk/road/cabin ambience. Use whole-scene
 * routing and conservative gain; no clue-critical cue may depend solely on sound.
 */
export function renderAmbience(id: AmbienceId, sampleRate: number, seconds = 12): Float32Array {
  validateRate(sampleRate);
  if (!Number.isFinite(seconds) || seconds < 4 || seconds > 30)
    throw new RangeError("Ambience seconds must be 4..30");
  const length = Math.round(sampleRate * seconds);
  const overlap = Math.round(sampleRate * 0.5);
  const raw = new Float32Array(length + overlap);
  const noise = new Noise(hashWord(id, 17), sampleRate);
  const profiles: Record<AmbienceId, readonly [number, number, number]> = {
    field: [0.6, 0.28, 0.12],
    shore: [0.68, 0.47, 0.08],
    forest: [0.43, 0.32, 0.14],
    dusk: [0.25, 0.16, 0.21],
    road: [0.82, 0.22, 0.09],
    cabin: [0.3, 0.11, 0.04],
  };
  const [low, mid, high] = profiles[id];
  const chirps = rng(hashWord(id, 33));
  const events = Array.from(
    {
      length: id === "field" ? 9 : id === "forest" ? 6 : id === "dusk" ? 5 : id === "shore" ? 3 : 0,
    },
    (_, k) => ({
      t: 0.75 + (k * (seconds - 1.8)) / 9 + Math.max(0, chirps()) * 0.24,
      hz: mix(1350, 2200, unit(0.5 + chirps() * 0.5)),
    }),
  );
  for (let i = 0; i < raw.length; i++) {
    const t = i / sampleRate;
    const n = noise.next();
    const swell = 0.7 + 0.23 * osc(t * (id === "shore" ? 0.19 : 0.38)) + 0.07 * osc(t * 1.43);
    let sound = swell * (n.low * low + n.mid * mid + n.grain * high);
    for (const event of events) {
      const x = t - event.t;
      if (x >= 0 && x < 0.2)
        sound += pulse(x, 0, 0.2, 0.014) * 0.11 * osc(event.hz * x + 1500 * x * x);
    }
    raw[i] = sound;
  }
  // Seam crossfade: first sample is old continuous tail, end sample approaches old tail start.
  const loop = raw.slice(0, length);
  for (let i = 0; i < overlap; i++) {
    const w = curve(i / overlap);
    loop[i] = mix(raw[length + i] ?? 0, raw[i] ?? 0, w);
  }
  let mean = 0,
    peak = 0;
  for (const x of loop) mean += x;
  mean /= loop.length;
  for (let i = 0; i < loop.length; i++) {
    loop[i] = (loop[i] ?? 0) - mean;
    peak = Math.max(peak, Math.abs(loop[i] ?? 0));
  }
  for (let i = 0; i < loop.length; i++) loop[i] = ((loop[i] ?? 0) * 0.48) / (peak || 1);
  return loop;
}
