/** Original little cartoon voices and farm calls, not music or sampled recordings. */
const tau = Math.PI * 2;
const sin = (cycles: number) => Math.sin(tau * cycles);
const clamp = (x: number) => Math.max(0, Math.min(1, x));
type NoiseSample = { low: number; mid: number; grain: number };
export const VOCAL_EFFECTS = [
  "talkSunny",
  "talkSoft",
  "talkLow",
  "animalCow",
  "animalHighlandCow",
  "animalSheep",
  "animalGoat",
  "animalDog",
  "animalCat",
  "animalHen",
  "animalRooster",
  "animalHorse",
  "animalDuck",
  "animalGoose",
  "animalMagpie",
] as const;
export type VocalEffect = (typeof VOCAL_EFFECTS)[number];
export const vocalDurations = {
  talkSunny: 0.75,
  talkSoft: 0.72,
  talkLow: 0.78,
  animalCow: 1.4,
  animalHighlandCow: 1.58,
  animalSheep: 0.98,
  animalGoat: 0.9,
  animalDog: 0.75,
  animalCat: 1.1,
  animalHen: 0.8,
  animalRooster: 1.5,
  animalHorse: 1.3,
  animalDuck: 0.74,
  animalGoose: 0.85,
  animalMagpie: 0.65,
} satisfies Record<VocalEffect, number>;
const envelope = (x: number, duration: number) =>
  x < 0 || x >= duration ? 0 : clamp(x / 0.02) * clamp((duration - x) / 0.055);
/** Harmonic glottal source with a vowel-formant spectral envelope. */
function vowel(phase: number, f0: number, first: number, second: number) {
  let value = 0.2 * sin(phase);
  for (let h = 2; h <= 12; h++) {
    const frequency = h * f0;
    const weight =
      Math.exp(-(((frequency - first) / 210) ** 2)) +
      0.65 * Math.exp(-(((frequency - second) / 310) ** 2));
    value += (weight * sin(h * phase)) / Math.sqrt(h);
  }
  return value;
}
function syllable(
  t: number,
  duration: number,
  f: number,
  first: number,
  second: number,
  n: NoiseSample,
  glide = 0,
  tremor = 0,
) {
  if (t < 0 || t >= duration) return 0;
  const phase = f * t + (glide * t * t) / (2 * duration) + 0.14 * sin(6 * t);
  return (
    envelope(t, duration) *
    (vowel(phase, f + (glide * t) / duration, first, second) * (0.8 + 0.2 * sin(tremor * t)) +
      0.065 * n.mid +
      0.08 * n.grain * Math.max(0, 1 - t / 0.05))
  );
}
export function renderVocal(id: VocalEffect, t: number, n: NoiseSample, variation: number): number {
  const pitch = 1 + 0.055 * variation;
  switch (id) {
    case "talkSunny":
    case "talkSoft":
    case "talkLow": {
      const base = (id === "talkSunny" ? 290 : id === "talkSoft" ? 222 : 146) * pitch;
      const pitches =
        id === "talkSunny"
          ? [1, 1.18, 0.99, 1.28]
          : id === "talkSoft"
            ? [1.08, 0.96, 1.13, 0.87]
            : [1, 0.9, 1.14, 0.82];
      const starts = [0, 0.16, 0.32, 0.49];
      const formants = [
        [450, 1600],
        [760, 1200],
        [320, 1900],
        [630, 1500],
      ];
      return starts.reduce(
        (total, start, i) =>
          total +
          syllable(
            t - start,
            i === 3 ? 0.23 : 0.14,
            base * pitches[i]!,
            formants[i]![0]!,
            formants[i]![1]!,
            n,
            i === 3 ? -base * 0.24 : base * 0.08,
          ),
        0,
      );
    }
    case "animalCow":
      return syllable(t, 1.3, 108 * pitch, 380, 800, n, -38, 3) + 0.12 * n.low * envelope(t, 1.3);
    case "animalHighlandCow":
      return syllable(t, 1.5, 95 * pitch, 310, 730, n, -29, 4) + 0.18 * n.low * envelope(t, 1.5);
    case "animalSheep":
      return syllable(t, 0.9, 220 * pitch, 840, 1550, n, -65, 11);
    case "animalGoat":
      return syllable(t, 0.82, 270 * pitch, 1000, 1900, n, -100, 16);
    case "animalCat":
      return syllable(t, 0.96, 410 * pitch, 680, 1900, n, -205, 4);
    case "animalDog":
      return [0, 0.31].reduce((sum, start) => {
        const x = t - start;
        return (
          sum +
          envelope(x, 0.22) *
            (vowel(190 * pitch * x - 110 * x * x, 190 * pitch, 650, 1350) * 0.62 +
              n.mid * 0.5 +
              n.grain * 0.25)
        );
      }, 0);
    case "animalHen":
      return [0, 0.18, 0.35, 0.51].reduce(
        (sum, start) => sum + syllable(t - start, 0.13, 400 * pitch, 1100, 2300, n, -200),
        0,
      );
    case "animalRooster":
      return (
        syllable(t, 0.21, 450 * pitch, 1000, 2050, n, 190) +
        syllable(t - 0.24, 0.26, 570 * pitch, 1100, 2300, n, 140) +
        syllable(t - 0.56, 0.78, 665 * pitch, 1300, 2400, n, -360, 7)
      );
    case "animalHorse":
      return (
        syllable(t, 1.18, 460 * pitch, 950, 2400, n, -220, 9) +
        envelope(t - 0.76, 0.44) * 0.12 * n.mid
      );
    case "animalDuck":
      return [0, 0.24, 0.46].reduce(
        (sum, start) => sum + syllable(t - start, 0.2, 245 * pitch, 990, 1700, n, -55),
        0,
      );
    case "animalGoose":
      return [0, 0.39].reduce(
        (sum, start) => sum + syllable(t - start, 0.33, 290 * pitch, 1050, 1650, n, -115),
        0,
      );
    case "animalMagpie":
      return [0, 0.12, 0.24, 0.36, 0.48].reduce(
        (sum, start) =>
          sum +
          envelope(t - start, 0.095) *
            (n.mid * 0.65 + n.grain * 0.35 + 0.35 * sin(1200 * pitch * (t - start))),
        0,
      );
  }
}
/** Existing canonical NPC ids are a deterministic key, not imitation of a real person. */
export function dialogueCue(id: string | null | undefined): "talkSunny" | "talkSoft" | "talkLow" {
  let value = 0;
  for (const char of id ?? "") value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return (["talkSunny", "talkSoft", "talkLow"] as const)[value % 3]!;
}
export function animalCue(species: string): VocalEffect | "animalPig" | "animalBoar" | null {
  const cues: Readonly<Record<string, VocalEffect | "animalPig" | "animalBoar">> = {
    cow: "animalCow",
    "highland-cow": "animalHighlandCow",
    sheep: "animalSheep",
    goat: "animalGoat",
    dog: "animalDog",
    cat: "animalCat",
    hen: "animalHen",
    rooster: "animalRooster",
    horse: "animalHorse",
    duck: "animalDuck",
    goose: "animalGoose",
    magpie: "animalMagpie",
    "wild-boar": "animalBoar",
    pig: "animalPig",
  };
  return cues[species] ?? null;
}
