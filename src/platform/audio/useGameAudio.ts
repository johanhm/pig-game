import { useCallback, useEffect, useRef } from "react";
import type { SoundtrackMood, VehicleEngineState } from "../../domain/model";

type EffectName =
  | "click"
  | "success"
  | "error"
  | "talk"
  | "travel"
  | "engine"
  | "horn"
  | "shadowRustle"
  | "pigRustle"
  | "pigReveal";

interface InstrumentConfig {
  wave: OscillatorType;
  gain: number;
  filterType: BiquadFilterType;
  filterFrequency: number;
  filterQ?: number;
  attack?: number;
  release?: number;
}

type StepPattern = Array<number | null>;
type GrooveName = "soft" | "drive" | "coast" | "bloom" | "march";

interface TrackBar {
  chord: number[];
  lead: StepPattern;
  counter: StepPattern;
  bass: StepPattern;
  groove: GrooveName;
  sparkle: StepPattern;
}

interface TrackConfig {
  stepMs: number;
  bars: TrackBar[];
  padSteps: number[];
  lead: InstrumentConfig;
  counter: InstrumentConfig;
  bass: InstrumentConfig;
  pad: InstrumentConfig;
  sparkle?: InstrumentConfig;
}

interface TrackOverrides {
  stepMs: number;
  bars: TrackBar[];
  padSteps?: number[];
  lead?: Partial<InstrumentConfig>;
  counter?: Partial<InstrumentConfig>;
  bass?: Partial<InstrumentConfig>;
  pad?: Partial<InstrumentConfig>;
  sparkle?: Partial<InstrumentConfig>;
}

interface VehicleEngineNodes {
  masterGain: GainNode;
  filter: BiquadFilterNode;
  rumbleOscillator: OscillatorNode;
  growlOscillator: OscillatorNode;
  engineOscillator: OscillatorNode;
  whineOscillator: OscillatorNode;
  pulseOscillator: OscillatorNode;
}

const R = null;
const SOUNDTRACK_GAIN_MULTIPLIER = 1.9;
const EFFECT_GAIN_MULTIPLIER = 2.1;
const VEHICLE_GAIN_MULTIPLIER = 1.65;

const silentVehicleEngineState: VehicleEngineState = {
  active: false,
  speedNormalized: 0,
  throttleAmount: 0,
  slipAmount: 0,
  handbrake: false,
  reversing: false,
  brakeAmount: 0,
};

const grooveLibrary: Record<GrooveName, { kick: boolean[]; snare: boolean[]; hat: boolean[] }> = {
  soft: {
    kick: [true, false, false, false, true, false, false, false],
    snare: [false, false, false, false, true, false, false, false],
    hat: [false, true, false, true, false, true, false, true],
  },
  drive: {
    kick: [true, false, false, true, true, false, true, false],
    snare: [false, false, false, false, true, false, false, false],
    hat: [true, true, true, true, true, true, true, true],
  },
  coast: {
    kick: [true, false, false, false, false, true, false, false],
    snare: [false, false, false, false, true, false, false, false],
    hat: [false, true, false, true, false, true, false, true],
  },
  bloom: {
    kick: [true, false, false, false, true, false, true, false],
    snare: [false, false, false, false, true, false, false, false],
    hat: [true, false, true, true, false, true, true, true],
  },
  march: {
    kick: [true, false, true, false, true, false, true, false],
    snare: [false, false, false, false, true, false, false, false],
    hat: [false, true, false, true, false, true, false, true],
  },
};

function createBar(
  chord: number[],
  lead: StepPattern,
  counter: StepPattern,
  bass: StepPattern,
  groove: GrooveName,
  sparkle: StepPattern = [R, R, R, R, R, R, R, R],
): TrackBar {
  return { chord, lead, counter, bass, groove, sparkle };
}

function mergeInstrument(defaults: InstrumentConfig, overrides?: Partial<InstrumentConfig>) {
  return {
    ...defaults,
    ...overrides,
  };
}

function createTrack(config: TrackOverrides): TrackConfig {
  return {
    stepMs: config.stepMs,
    bars: config.bars,
    padSteps: config.padSteps ?? [0, 4],
    lead: mergeInstrument(
      {
        wave: "triangle",
        gain: 0.011,
        filterType: "lowpass",
        filterFrequency: 1700,
        filterQ: 0.8,
        attack: 0.02,
        release: 0.2,
      },
      config.lead,
    ),
    counter: mergeInstrument(
      {
        wave: "sine",
        gain: 0.007,
        filterType: "highpass",
        filterFrequency: 700,
        filterQ: 0.8,
        attack: 0.02,
        release: 0.22,
      },
      config.counter,
    ),
    bass: mergeInstrument(
      {
        wave: "triangle",
        gain: 0.012,
        filterType: "lowpass",
        filterFrequency: 520,
        filterQ: 0.9,
        attack: 0.012,
        release: 0.3,
      },
      config.bass,
    ),
    pad: mergeInstrument(
      {
        wave: "sine",
        gain: 0.0052,
        filterType: "lowpass",
        filterFrequency: 940,
        filterQ: 0.7,
        attack: 0.04,
        release: 0.42,
      },
      config.pad,
    ),
    sparkle: config.sparkle
      ? mergeInstrument(
          {
            wave: "triangle",
            gain: 0.0048,
            filterType: "highpass",
            filterFrequency: 1300,
            filterQ: 0.7,
            attack: 0.01,
            release: 0.16,
          },
          config.sparkle,
        )
      : undefined,
  };
}

const soundtrackLibrary: Record<SoundtrackMood, TrackConfig> = {
  landing: createTrack({
    stepMs: 360,
    padSteps: [0],
    bars: [
      createBar(
        [60, 64, 67],
        [67, R, 69, R, 72, 69, 67, 64],
        [64, R, 67, R, 64, R, 67, R],
        [48, R, 48, R, 55, R, 52, R],
        "soft",
      ),
      createBar(
        [57, 60, 64],
        [69, R, 72, R, 74, 72, 69, 67],
        [64, R, 67, R, 69, R, 67, R],
        [45, R, 45, R, 52, R, 48, R],
        "soft",
      ),
      createBar(
        [53, 57, 60],
        [65, R, 67, R, 72, 69, 67, 64],
        [60, R, 64, R, 65, R, 64, R],
        [41, R, 41, R, 48, R, 45, R],
        "soft",
      ),
      createBar(
        [60, 64, 67],
        [72, R, 71, 69, 67, 69, 71, 72],
        [67, R, 64, R, 67, R, 64, R],
        [48, R, 55, R, 48, R, 55, R],
        "soft",
      ),
    ],
  }),
  overworld: createTrack({
    stepMs: 300,
    lead: { wave: "sawtooth", gain: 0.0102, filterFrequency: 1440 },
    counter: { wave: "triangle", gain: 0.0066, filterFrequency: 760 },
    sparkle: { wave: "triangle", gain: 0.0042, filterFrequency: 1450 },
    bars: [
      createBar(
        [55, 59, 62],
        [62, R, 62, 64, 67, 64, 62, 59],
        [67, R, 67, R, 69, R, 67, R],
        [43, R, 43, 50, 43, R, 50, R],
        "drive",
        [74, R, R, R, 76, R, 74, R],
      ),
      createBar(
        [50, 54, 57],
        [59, R, 59, 62, 66, 62, 59, 57],
        [66, R, 66, R, 69, R, 66, R],
        [38, R, 38, 45, 38, R, 45, R],
        "drive",
      ),
      createBar(
        [52, 55, 59],
        [59, R, 59, 62, 67, 62, 59, 55],
        [64, R, 67, R, 71, R, 67, R],
        [40, R, 40, 47, 40, R, 47, R],
        "drive",
      ),
      createBar(
        [48, 52, 55],
        [55, R, 55, 59, 62, 59, 55, 52],
        [64, R, 67, R, 64, R, 60, R],
        [36, R, 36, 43, 36, R, 43, R],
        "drive",
      ),
      createBar(
        [55, 59, 62],
        [67, R, 67, 69, 71, 69, 67, 64],
        [71, R, 69, R, 67, R, 69, R],
        [43, R, 43, 50, 43, R, 50, R],
        "drive",
        [79, R, 76, R, 74, R, 72, R],
      ),
      createBar(
        [52, 55, 59],
        [67, R, 71, 74, 71, 67, 64, 62],
        [71, R, 67, R, 64, R, 67, R],
        [40, R, 40, 47, 40, R, 47, R],
        "drive",
      ),
    ],
  }),
  farm: createTrack({
    stepMs: 330,
    bars: [
      createBar(
        [60, 64, 67],
        [67, R, 69, 71, 72, 71, 69, 67],
        [64, R, 67, R, 64, R, 62, R],
        [48, R, 48, 55, 48, R, 55, R],
        "bloom",
      ),
      createBar(
        [55, 59, 62],
        [67, R, 66, 67, 71, 67, 66, 64],
        [62, R, 64, R, 62, R, 59, R],
        [43, R, 43, 50, 43, R, 50, R],
        "bloom",
      ),
      createBar(
        [57, 60, 64],
        [69, R, 72, 74, 72, 69, 67, 64],
        [64, R, 67, R, 69, R, 67, R],
        [45, R, 45, 52, 45, R, 52, R],
        "bloom",
      ),
      createBar(
        [53, 57, 60],
        [69, R, 72, 74, 72, 69, 65, 64],
        [65, R, 64, R, 60, R, 64, R],
        [41, R, 48, R, 41, R, 48, R],
        "bloom",
      ),
    ],
  }),
  solglantan: createTrack({
    stepMs: 320,
    sparkle: { wave: "triangle", gain: 0.0048, filterFrequency: 1400 },
    bars: [
      createBar(
        [60, 64, 67],
        [67, R, 69, 71, 72, 71, 69, 67],
        [64, R, 67, R, 64, R, 62, R],
        [48, R, 48, 55, 48, R, 55, R],
        "bloom",
        [79, R, R, 81, R, R, 79, R],
      ),
      createBar(
        [55, 59, 62],
        [67, R, 66, 67, 71, 67, 66, 64],
        [62, R, 64, R, 62, R, 59, R],
        [43, R, 43, 50, 43, R, 50, R],
        "bloom",
      ),
      createBar(
        [57, 60, 64],
        [69, R, 72, 74, 72, 69, 67, 64],
        [64, R, 67, R, 69, R, 67, R],
        [45, R, 45, 52, 45, R, 52, R],
        "bloom",
        [81, R, R, 83, R, 81, R, R],
      ),
      createBar(
        [53, 57, 60],
        [65, R, 69, 72, 69, 65, 64, 60],
        [60, R, 64, R, 65, R, 64, R],
        [41, R, 41, 48, 41, R, 48, R],
        "bloom",
      ),
      createBar(
        [60, 64, 67],
        [72, R, 71, 69, 67, 69, 71, 72],
        [67, R, 64, R, 67, R, 64, R],
        [48, R, 55, R, 48, R, 55, R],
        "bloom",
        [84, R, 83, R, 81, R, 79, R],
      ),
      createBar(
        [57, 60, 64],
        [72, R, 74, 76, 74, 72, 69, 67],
        [69, R, 67, R, 64, R, 67, R],
        [45, R, 52, R, 45, R, 52, R],
        "bloom",
      ),
    ],
  }),
  kvallsviken: createTrack({
    stepMs: 340,
    bass: { wave: "sine", gain: 0.0115, filterFrequency: 480 },
    pad: { wave: "triangle", gain: 0.0046, filterFrequency: 820 },
    sparkle: { wave: "triangle", gain: 0.004, filterFrequency: 1500 },
    bars: [
      createBar(
        [62, 66, 69],
        [69, R, 71, R, 74, 71, 69, 66],
        [74, R, 71, R, 69, R, 66, R],
        [38, R, 38, R, 45, R, 38, R],
        "coast",
        [81, R, R, 79, R, R, 78, R],
      ),
      createBar(
        [57, 61, 64],
        [69, R, 68, R, 66, 64, 66, 68],
        [73, R, 69, R, 68, R, 64, R],
        [45, R, 45, R, 52, R, 45, R],
        "coast",
      ),
      createBar(
        [55, 59, 62],
        [67, R, 69, R, 71, 69, 67, 62],
        [71, R, 67, R, 66, R, 62, R],
        [43, R, 43, R, 50, R, 43, R],
        "coast",
      ),
      createBar(
        [59, 62, 66],
        [66, R, 69, R, 74, 71, 69, 66],
        [74, R, 71, R, 69, R, 66, R],
        [47, R, 47, R, 54, R, 47, R],
        "coast",
      ),
      createBar(
        [62, 66, 69],
        [74, R, 76, R, 74, 71, 69, 66],
        [78, R, 74, R, 71, R, 69, R],
        [38, R, 45, R, 38, R, 45, R],
        "coast",
        [83, R, 81, R, 79, R, 78, R],
      ),
      createBar(
        [55, 59, 62],
        [71, R, 74, R, 71, 69, 67, 62],
        [74, R, 71, R, 67, R, 62, R],
        [43, R, 50, R, 43, R, 50, R],
        "coast",
      ),
    ],
  }),
  granbacka: createTrack({
    stepMs: 360,
    lead: { filterFrequency: 1360 },
    counter: { filterFrequency: 660 },
    bass: { wave: "sine", gain: 0.0122, filterFrequency: 450 },
    pad: { wave: "triangle", gain: 0.0046, filterFrequency: 760 },
    bars: [
      createBar(
        [57, 60, 64],
        [64, R, 69, R, 72, 69, 64, 60],
        [60, R, 64, R, 67, R, 64, R],
        [45, R, 45, R, 52, R, 45, R],
        "soft",
      ),
      createBar(
        [55, 59, 62],
        [62, R, 67, R, 71, 67, 62, 59],
        [59, R, 62, R, 67, R, 62, R],
        [43, R, 43, R, 50, R, 43, R],
        "soft",
      ),
      createBar(
        [50, 53, 57],
        [57, R, 62, R, 65, 62, 57, 53],
        [53, R, 57, R, 60, R, 57, R],
        [38, R, 38, R, 45, R, 38, R],
        "soft",
      ),
      createBar(
        [53, 57, 60],
        [60, R, 65, R, 69, 65, 60, 57],
        [57, R, 60, R, 65, R, 60, R],
        [41, R, 41, R, 48, R, 41, R],
        "soft",
      ),
      createBar(
        [57, 60, 64],
        [72, R, 74, R, 72, 69, 64, 60],
        [67, R, 64, R, 60, R, 64, R],
        [45, R, 52, R, 45, R, 52, R],
        "soft",
      ),
      createBar(
        [53, 57, 60],
        [69, R, 72, R, 69, 65, 60, 57],
        [65, R, 60, R, 57, R, 60, R],
        [41, R, 48, R, 41, R, 48, R],
        "soft",
      ),
    ],
  }),
  tulpanfarmen: createTrack({
    stepMs: 300,
    lead: { gain: 0.0118, filterFrequency: 1860 },
    counter: { filterFrequency: 940 },
    sparkle: { wave: "triangle", gain: 0.0054, filterFrequency: 1640 },
    bars: [
      createBar(
        [62, 66, 69],
        [74, R, 76, 78, 81, 78, 76, 74],
        [69, R, 74, R, 76, R, 74, R],
        [50, R, 50, 57, 50, R, 57, R],
        "bloom",
        [86, R, 83, R, 86, R, 83, R],
      ),
      createBar(
        [57, 61, 64],
        [73, R, 74, 76, 81, 76, 74, 73],
        [69, R, 73, R, 74, R, 73, R],
        [45, R, 45, 52, 45, R, 52, R],
        "bloom",
        [85, R, R, 81, R, 83, R, R],
      ),
      createBar(
        [59, 62, 66],
        [74, R, 78, 81, 78, 74, 73, 69],
        [66, R, 69, R, 74, R, 69, R],
        [47, R, 47, 54, 47, R, 54, R],
        "bloom",
        [86, R, 88, R, 86, R, 83, R],
      ),
      createBar(
        [55, 59, 62],
        [71, R, 74, 78, 74, 71, 69, 66],
        [67, R, 71, R, 74, R, 71, R],
        [43, R, 43, 50, 43, R, 50, R],
        "bloom",
        [83, R, 86, R, 83, R, 81, R],
      ),
      createBar(
        [62, 66, 69],
        [81, R, 79, 78, 76, 74, 76, 78],
        [76, R, 74, R, 69, R, 74, R],
        [50, R, 57, R, 50, R, 57, R],
        "bloom",
        [88, R, 86, R, 83, R, 81, R],
      ),
    ],
  }),
  toilet: createTrack({
    stepMs: 270,
    lead: { wave: "square", gain: 0.0092, filterFrequency: 1240 },
    counter: { wave: "triangle", gain: 0.0062, filterFrequency: 840 },
    bars: [
      createBar(
        [60, 64, 67],
        [72, 69, 72, 67, 71, 67, 64, 60],
        [67, R, 64, R, 60, R, 64, R],
        [48, R, 48, R, 43, R, 48, R],
        "march",
      ),
      createBar(
        [63, 67, 70],
        [70, 67, 70, 74, 72, 67, 63, 60],
        [67, R, 63, R, 60, R, 63, R],
        [39, R, 39, R, 46, R, 39, R],
        "march",
      ),
      createBar(
        [65, 69, 72],
        [72, 69, 65, 69, 74, 72, 69, 65],
        [69, R, 65, R, 60, R, 65, R],
        [41, R, 41, R, 48, R, 41, R],
        "march",
      ),
      createBar(
        [57, 60, 64],
        [69, 72, 69, 67, 72, 69, 64, 60],
        [64, R, 60, R, 57, R, 60, R],
        [45, R, 45, R, 52, R, 45, R],
        "march",
      ),
    ],
  }),
  reveal: createTrack({
    stepMs: 320,
    sparkle: { wave: "triangle", gain: 0.0046, filterFrequency: 1500 },
    bars: [
      createBar(
        [60, 64, 67],
        [72, R, 76, R, 79, 76, 72, 69],
        [67, R, 72, R, 76, R, 72, R],
        [48, R, 48, R, 55, R, 48, R],
        "soft",
        [84, R, R, 83, R, 81, R, R],
      ),
      createBar(
        [57, 60, 64],
        [72, R, 74, R, 76, 74, 72, 69],
        [69, R, 72, R, 74, R, 72, R],
        [45, R, 45, R, 52, R, 45, R],
        "soft",
      ),
      createBar(
        [65, 69, 72],
        [77, R, 81, R, 84, 81, 77, 74],
        [72, R, 77, R, 81, R, 77, R],
        [41, R, 41, R, 48, R, 41, R],
        "soft",
        [88, R, R, 86, R, 84, R, R],
      ),
      createBar(
        [67, 71, 74],
        [86, R, 88, 86, 83, 79, 76, 74],
        [83, R, 79, R, 76, R, 79, R],
        [43, R, 50, R, 43, R, 50, R],
        "soft",
      ),
    ],
  }),
  finale: createTrack({
    stepMs: 300,
    counter: { wave: "triangle", gain: 0.0078, filterFrequency: 920 },
    sparkle: { wave: "triangle", gain: 0.005, filterFrequency: 1520 },
    bars: [
      createBar(
        [60, 64, 67],
        [72, R, 74, 76, 79, 76, 74, 72],
        [67, R, 72, R, 74, R, 72, R],
        [48, R, 48, 55, 48, R, 55, R],
        "bloom",
        [84, R, 86, R, 84, R, 81, R],
      ),
      createBar(
        [55, 59, 62],
        [71, R, 72, 74, 79, 74, 72, 71],
        [67, R, 71, R, 72, R, 71, R],
        [43, R, 43, 50, 43, R, 50, R],
        "bloom",
      ),
      createBar(
        [57, 60, 64],
        [72, R, 76, 79, 76, 72, 69, 67],
        [69, R, 72, R, 76, R, 72, R],
        [45, R, 45, 52, 45, R, 52, R],
        "bloom",
        [84, R, 88, R, 86, R, 84, R],
      ),
      createBar(
        [60, 64, 67],
        [79, R, 81, 84, 81, 79, 76, 72],
        [76, R, 72, R, 69, R, 72, R],
        [48, R, 55, R, 48, R, 55, R],
        "bloom",
        [91, R, 93, R, 91, R, 88, R],
      ),
      createBar(
        [60, 64, 67],
        [84, R, 83, 81, 79, 76, 74, 72],
        [79, R, 76, R, 72, R, 76, R],
        [48, R, 55, R, 48, R, 55, R],
        "bloom",
      ),
    ],
  }),
};

function getAudioContextConstructor() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.AudioContext ?? null;
}

function clampUnit(value: number) {
  return Math.max(0, Math.min(1, value));
}

function midiToFrequency(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12);
}

function scaleGain(gain: number, multiplier = 1) {
  return Math.min(0.18, gain * multiplier);
}

export function useGameAudio(enabled: boolean, soundtrack: SoundtrackMood) {
  const audioContextRef = useRef<AudioContext | null>(null);
  const loopIdRef = useRef<number | null>(null);
  const unlockedRef = useRef(false);
  const noteIndexRef = useRef(0);
  const activeSoundtrackRef = useRef<SoundtrackMood | null>(null);
  const vehicleEngineNodesRef = useRef<VehicleEngineNodes | null>(null);
  const vehicleEngineStateRef = useRef<VehicleEngineState>(silentVehicleEngineState);
  const lastReverseBeepAtRef = useRef(-Infinity);
  const reverseBeepReadyRef = useRef(true);

  function stopLoop() {
    if (loopIdRef.current !== null) {
      window.clearInterval(loopIdRef.current);
      loopIdRef.current = null;
    }
  }

  function resetAudioContext() {
    stopLoop();
    disposeVehicleEngine();

    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context) {
      void context.close().catch(() => undefined);
    }
  }

  function ensureContext() {
    const AudioContextConstructor = getAudioContextConstructor();
    if (!AudioContextConstructor) {
      return null;
    }

    if (!audioContextRef.current) {
      audioContextRef.current = new AudioContextConstructor();
    }

    return audioContextRef.current;
  }

  function disposeVehicleEngine() {
    const nodes = vehicleEngineNodesRef.current;
    vehicleEngineNodesRef.current = null;

    if (!nodes) {
      return;
    }

    try {
      nodes.rumbleOscillator.stop();
      nodes.growlOscillator.stop();
      nodes.engineOscillator.stop();
      nodes.whineOscillator.stop();
      nodes.pulseOscillator.stop();
    } catch {
      // Oscillators may already be stopped during cleanup.
    }

    nodes.rumbleOscillator.disconnect();
    nodes.growlOscillator.disconnect();
    nodes.engineOscillator.disconnect();
    nodes.whineOscillator.disconnect();
    nodes.pulseOscillator.disconnect();
    nodes.filter.disconnect();
    nodes.masterGain.disconnect();
  }

  function ensureVehicleEngine() {
    const context = ensureContext();
    if (!context) {
      return null;
    }

    if (vehicleEngineNodesRef.current) {
      return vehicleEngineNodesRef.current;
    }

    const masterGain = context.createGain();
    const filter = context.createBiquadFilter();
    const rumbleOscillator = context.createOscillator();
    const growlOscillator = context.createOscillator();
    const engineOscillator = context.createOscillator();
    const whineOscillator = context.createOscillator();
    const pulseOscillator = context.createOscillator();

    masterGain.gain.value = 0.0001;
    filter.type = "lowpass";
    filter.frequency.value = 360;
    filter.Q.value = 1.2;

    rumbleOscillator.type = "square";
    rumbleOscillator.frequency.value = 26;
    rumbleOscillator.detune.value = -8;
    growlOscillator.type = "sawtooth";
    growlOscillator.frequency.value = 44;
    growlOscillator.detune.value = 7;
    engineOscillator.type = "sawtooth";
    engineOscillator.frequency.value = 72;
    engineOscillator.detune.value = -3;
    whineOscillator.type = "triangle";
    whineOscillator.frequency.value = 124;
    whineOscillator.detune.value = 5;
    pulseOscillator.type = "square";
    pulseOscillator.frequency.value = 18;
    pulseOscillator.detune.value = -2;

    rumbleOscillator.connect(filter);
    growlOscillator.connect(filter);
    engineOscillator.connect(filter);
    whineOscillator.connect(filter);
    pulseOscillator.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(context.destination);

    rumbleOscillator.start();
    growlOscillator.start();
    engineOscillator.start();
    whineOscillator.start();
    pulseOscillator.start();

    vehicleEngineNodesRef.current = {
      masterGain,
      filter,
      rumbleOscillator,
      growlOscillator,
      engineOscillator,
      whineOscillator,
      pulseOscillator,
    };

    return vehicleEngineNodesRef.current;
  }

  function playInstrumentNote(
    frequency: number,
    duration: number,
    instrument: InstrumentConfig,
    when = 0,
    gainMultiplier = 1,
  ) {
    const context = ensureContext();
    if (!context || !enabled || !unlockedRef.current) {
      return;
    }

    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const startAt = context.currentTime + when;
    const stopAt = startAt + duration;

    oscillator.type = instrument.wave;
    oscillator.frequency.setValueAtTime(frequency, startAt);
    filter.type = instrument.filterType;
    filter.frequency.setValueAtTime(instrument.filterFrequency, startAt);
    filter.Q.value = instrument.filterQ ?? 0.8;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(
      scaleGain(instrument.gain, gainMultiplier),
      startAt + (instrument.attack ?? 0.02),
    );
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      stopAt + Math.min(instrument.release ?? 0.2, 0.22),
    );

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(stopAt + Math.min(instrument.release ?? 0.2, 0.24));
  }

  function playGlideNote(
    startFrequency: number,
    endFrequency: number,
    duration: number,
    instrument: InstrumentConfig,
    when = 0,
    gainMultiplier = 1,
  ) {
    const context = ensureContext();
    if (!context || !enabled || !unlockedRef.current) {
      return;
    }

    const oscillator = context.createOscillator();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    const startAt = context.currentTime + when;
    const stopAt = startAt + duration;

    oscillator.type = instrument.wave;
    oscillator.frequency.setValueAtTime(Math.max(10, startFrequency), startAt);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(10, endFrequency), stopAt);
    filter.type = instrument.filterType;
    filter.frequency.setValueAtTime(instrument.filterFrequency, startAt);
    filter.Q.value = instrument.filterQ ?? 0.9;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(
      scaleGain(instrument.gain, gainMultiplier),
      startAt + (instrument.attack ?? 0.02),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt + 0.04);

    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(context.destination);
    oscillator.start(startAt);
    oscillator.stop(stopAt + 0.05);
  }

  function playChord(
    midiNotes: number[],
    duration: number,
    instrument: InstrumentConfig,
    when = 0,
    gainMultiplier = 1,
  ) {
    midiNotes.forEach((midi, index) => {
      playInstrumentNote(
        midiToFrequency(midi),
        duration,
        { ...instrument, gain: instrument.gain * (index === 0 ? 1 : 0.92) },
        when + index * 0.012,
        gainMultiplier,
      );
    });
  }

  function playKick(when = 0) {
    playGlideNote(
      136,
      44,
      0.18,
      {
        wave: "sine",
        gain: 0.04,
        filterType: "lowpass",
        filterFrequency: 620,
        filterQ: 1,
        attack: 0.008,
      },
      when,
      SOUNDTRACK_GAIN_MULTIPLIER,
    );
  }

  function playSnare(when = 0) {
    playGlideNote(
      220,
      154,
      0.11,
      {
        wave: "triangle",
        gain: 0.011,
        filterType: "bandpass",
        filterFrequency: 1400,
        filterQ: 1.8,
        attack: 0.008,
      },
      when,
      SOUNDTRACK_GAIN_MULTIPLIER,
    );
    playInstrumentNote(
      1840,
      0.04,
      {
        wave: "square",
        gain: 0.0038,
        filterType: "highpass",
        filterFrequency: 1600,
        filterQ: 0.7,
        attack: 0.004,
        release: 0.06,
      },
      when + 0.008,
      SOUNDTRACK_GAIN_MULTIPLIER,
    );
  }

  function playHat(when = 0) {
    playGlideNote(
      3200,
      1800,
      0.05,
      {
        wave: "square",
        gain: 0.0028,
        filterType: "highpass",
        filterFrequency: 2100,
        filterQ: 0.7,
        attack: 0.004,
      },
      when,
      SOUNDTRACK_GAIN_MULTIPLIER,
    );
  }

  function playPulse(when = 0) {
    playInstrumentNote(
      988,
      0.05,
      { wave: "square", gain: 0.0062, filterType: "bandpass", filterFrequency: 1400, filterQ: 2.2 },
      when,
      EFFECT_GAIN_MULTIPLIER,
    );
    playInstrumentNote(
      740,
      0.07,
      {
        wave: "triangle",
        gain: 0.0048,
        filterType: "highpass",
        filterFrequency: 980,
        filterQ: 1.1,
      },
      when + 0.03,
      EFFECT_GAIN_MULTIPLIER,
    );
  }

  function playSpeechSyllable(
    startFrequency: number,
    endFrequency: number,
    when: number,
    type: OscillatorType,
    gainAmount: number,
  ) {
    playGlideNote(
      startFrequency,
      endFrequency,
      0.09,
      {
        wave: type,
        gain: gainAmount,
        filterType: "bandpass",
        filterFrequency: 1180,
        filterQ: 4.6,
        attack: 0.01,
        release: 0.08,
      },
      when,
      EFFECT_GAIN_MULTIPLIER,
    );
  }

  function playBabblePhrase() {
    playSpeechSyllable(560, 410, 0, "sawtooth", 0.0085);
    playSpeechSyllable(430, 320, 0.06, "triangle", 0.0074);
    playSpeechSyllable(620, 470, 0.12, "sawtooth", 0.0088);
    playSpeechSyllable(520, 360, 0.19, "triangle", 0.0072);
    playSpeechSyllable(470, 330, 0.25, "triangle", 0.0068);
  }

  function playReverseBeep(when = 0) {
    playGlideNote(
      1080,
      920,
      0.09,
      {
        wave: "square",
        gain: 0.0076,
        filterType: "bandpass",
        filterFrequency: 1500,
        filterQ: 3.4,
        attack: 0.008,
        release: 0.08,
      },
      when,
      EFFECT_GAIN_MULTIPLIER,
    );
    playInstrumentNote(
      1340,
      0.05,
      {
        wave: "triangle",
        gain: 0.0038,
        filterType: "highpass",
        filterFrequency: 1200,
        filterQ: 1,
        attack: 0.006,
        release: 0.04,
      },
      when + 0.015,
      EFFECT_GAIN_MULTIPLIER,
    );
  }

  function playHorn(when = 0) {
    playGlideNote(
      392,
      372,
      0.34,
      {
        wave: "sawtooth",
        gain: 0.018,
        filterType: "lowpass",
        filterFrequency: 920,
        filterQ: 1.2,
        attack: 0.018,
        release: 0.18,
      },
      when,
      EFFECT_GAIN_MULTIPLIER,
    );
    playGlideNote(
      494,
      470,
      0.34,
      {
        wave: "sawtooth",
        gain: 0.016,
        filterType: "lowpass",
        filterFrequency: 980,
        filterQ: 1.1,
        attack: 0.018,
        release: 0.18,
      },
      when + 0.002,
      EFFECT_GAIN_MULTIPLIER,
    );
    playInstrumentNote(
      294,
      0.26,
      {
        wave: "triangle",
        gain: 0.008,
        filterType: "lowpass",
        filterFrequency: 720,
        filterQ: 0.8,
        attack: 0.018,
        release: 0.16,
      },
      when + 0.018,
      EFFECT_GAIN_MULTIPLIER,
    );
  }

  function playPigOink(when = 0) {
    const context = ensureContext();
    if (!context || !enabled || !unlockedRef.current) {
      return;
    }

    const startAt = context.currentTime + when;
    const stopAt = startAt + 0.24;
    const filter = context.createBiquadFilter();
    const gain = context.createGain();

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1400, startAt);
    filter.frequency.exponentialRampToValueAtTime(520, stopAt);
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(scaleGain(0.05, EFFECT_GAIN_MULTIPLIER), startAt + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    filter.connect(gain);
    gain.connect(context.destination);

    [
      { type: "sawtooth" as OscillatorType, detune: -4 },
      { type: "square" as OscillatorType, detune: 5 },
    ].forEach((layer) => {
      const oscillator = context.createOscillator();
      oscillator.type = layer.type;
      oscillator.detune.setValueAtTime(layer.detune, startAt);
      oscillator.frequency.setValueAtTime(460, startAt);
      oscillator.frequency.exponentialRampToValueAtTime(190, startAt + 0.12);
      oscillator.frequency.linearRampToValueAtTime(250, stopAt);
      oscillator.connect(filter);
      oscillator.start(startAt);
      oscillator.stop(stopAt);
    });
  }

  function playShadowRustle(when = 0) {
    playGlideNote(
      980,
      260,
      0.3,
      {
        wave: "sawtooth",
        gain: 0.0074,
        filterType: "highpass",
        filterFrequency: 760,
        filterQ: 1.8,
        attack: 0.01,
        release: 0.18,
      },
      when,
      EFFECT_GAIN_MULTIPLIER,
    );
    playGlideNote(
      360,
      150,
      0.26,
      {
        wave: "triangle",
        gain: 0.0058,
        filterType: "bandpass",
        filterFrequency: 480,
        filterQ: 2.1,
        attack: 0.014,
        release: 0.2,
      },
      when + 0.03,
      EFFECT_GAIN_MULTIPLIER,
    );
    playInstrumentNote(
      1480,
      0.06,
      {
        wave: "square",
        gain: 0.0024,
        filterType: "highpass",
        filterFrequency: 1900,
        filterQ: 1.2,
        attack: 0.004,
        release: 0.05,
      },
      when + 0.015,
      EFFECT_GAIN_MULTIPLIER,
    );
  }

  function syncVehicleEngine(state: VehicleEngineState) {
    vehicleEngineStateRef.current = state;

    const isActive = enabled && unlockedRef.current && state.active;
    const context = audioContextRef.current ?? (isActive ? ensureContext() : null);
    const nodes = vehicleEngineNodesRef.current ?? (isActive ? ensureVehicleEngine() : null);
    if (!context || !nodes) {
      return;
    }

    const now = context.currentTime;
    const speed = clampUnit(state.speedNormalized);
    const throttle = clampUnit(state.throttleAmount);
    const slip = clampUnit(state.slipAmount);
    const brake = clampUnit(state.brakeAmount);

    nodes.masterGain.gain.cancelScheduledValues(now);
    nodes.filter.frequency.cancelScheduledValues(now);
    nodes.rumbleOscillator.frequency.cancelScheduledValues(now);
    nodes.growlOscillator.frequency.cancelScheduledValues(now);
    nodes.engineOscillator.frequency.cancelScheduledValues(now);
    nodes.whineOscillator.frequency.cancelScheduledValues(now);
    nodes.pulseOscillator.frequency.cancelScheduledValues(now);

    if (!isActive) {
      nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.06);
      nodes.filter.frequency.setTargetAtTime(340, now, 0.08);
      reverseBeepReadyRef.current = true;
      return;
    }

    if (state.reversing) {
      if (reverseBeepReadyRef.current || now - lastReverseBeepAtRef.current >= 0.42) {
        playReverseBeep();
        lastReverseBeepAtRef.current = now;
        reverseBeepReadyRef.current = false;
      }
    } else {
      reverseBeepReadyRef.current = true;
    }

    const pitchLift =
      throttle * 0.18 + slip * 0.1 + (state.handbrake ? 0.06 : 0) - (state.reversing ? 0.05 : 0);
    nodes.masterGain.gain.setTargetAtTime(
      Math.min(
        0.12,
        (0.016 + speed * 0.034 + throttle * 0.018 + slip * 0.011 + brake * 0.003) *
          VEHICLE_GAIN_MULTIPLIER,
      ),
      now,
      0.08,
    );
    nodes.filter.frequency.setTargetAtTime(
      360 + speed * 760 + throttle * 210 + slip * 120 - brake * 80,
      now,
      0.09,
    );
    nodes.rumbleOscillator.frequency.setTargetAtTime(24 + speed * 14 + pitchLift * 8, now, 0.08);
    nodes.growlOscillator.frequency.setTargetAtTime(40 + speed * 20 + pitchLift * 14, now, 0.08);
    nodes.engineOscillator.frequency.setTargetAtTime(
      62 + speed * 76 + pitchLift * 30 - brake * 8,
      now,
      0.08,
    );
    nodes.whineOscillator.frequency.setTargetAtTime(
      104 + speed * 136 + pitchLift * 34 - brake * 16,
      now,
      0.08,
    );
    nodes.pulseOscillator.frequency.setTargetAtTime(
      17 + speed * 10 + throttle * 5 + slip * 2,
      now,
      0.08,
    );
  }

  function playTrackStep(track: TrackConfig, step: number) {
    const stepsPerBar = 8;
    const totalSteps = Math.max(1, track.bars.length * stepsPerBar);
    const normalizedStep = ((step % totalSteps) + totalSteps) % totalSteps;
    const barIndex = Math.floor(normalizedStep / stepsPerBar);
    const stepInBar = normalizedStep % stepsPerBar;
    const bar = track.bars[barIndex] ?? track.bars[0];
    const groove = grooveLibrary[bar.groove];
    const stepDuration = track.stepMs / 1000;
    const offbeatDelay = stepInBar % 2 === 1 ? 0.025 : 0;

    if (track.padSteps.includes(stepInBar)) {
      playChord(bar.chord, stepDuration * 3.6, track.pad, 0, SOUNDTRACK_GAIN_MULTIPLIER);
    }

    const leadNote = bar.lead[stepInBar];
    if (leadNote !== null) {
      playInstrumentNote(
        midiToFrequency(leadNote),
        stepDuration * 0.82,
        track.lead,
        offbeatDelay * 0.35,
        SOUNDTRACK_GAIN_MULTIPLIER,
      );
    }

    const counterNote = bar.counter[stepInBar];
    if (counterNote !== null) {
      playInstrumentNote(
        midiToFrequency(counterNote),
        stepDuration * 0.72,
        track.counter,
        0.03 + offbeatDelay * 0.45,
        SOUNDTRACK_GAIN_MULTIPLIER,
      );
    }

    const bassNote = bar.bass[stepInBar];
    if (bassNote !== null) {
      playInstrumentNote(
        midiToFrequency(bassNote),
        stepDuration * 1.22,
        track.bass,
        0.01,
        SOUNDTRACK_GAIN_MULTIPLIER,
      );
    }

    const sparkleNote = bar.sparkle[stepInBar];
    if (sparkleNote !== null && track.sparkle) {
      playInstrumentNote(
        midiToFrequency(sparkleNote),
        stepDuration * 0.52,
        track.sparkle,
        0.06,
        SOUNDTRACK_GAIN_MULTIPLIER,
      );
    }

    if (groove.kick[stepInBar]) {
      playKick();
    }
    if (groove.snare[stepInBar]) {
      playSnare(0.01);
    }
    if (groove.hat[stepInBar]) {
      playHat(offbeatDelay);
    }
  }

  function startSoundtrackLoop() {
    stopLoop();

    if (!enabled || !unlockedRef.current) {
      return;
    }

    const track = soundtrackLibrary[soundtrack] ?? soundtrackLibrary.overworld;
    noteIndexRef.current = 0;
    playTrackStep(track, noteIndexRef.current);
    noteIndexRef.current += 1;

    loopIdRef.current = window.setInterval(() => {
      playTrackStep(track, noteIndexRef.current);
      noteIndexRef.current += 1;
    }, track.stepMs);
  }

  function unlockAudio() {
    const context = ensureContext();
    if (!context || !enabled) {
      return;
    }

    unlockedRef.current = true;
    if (context.state !== "running") {
      void context.resume().catch(() => undefined);
    }
  }

  function signalInteraction() {
    if (!enabled) {
      return;
    }

    unlockAudio();
    if (loopIdRef.current === null) {
      startSoundtrackLoop();
    }
  }

  function playEffect(effectName: EffectName) {
    signalInteraction();

    switch (effectName) {
      case "click":
        playPulse();
        break;

      case "success":
        playChord(
          [60, 64, 67],
          0.3,
          {
            wave: "triangle",
            gain: 0.0086,
            filterType: "lowpass",
            filterFrequency: 1280,
            filterQ: 0.9,
            attack: 0.012,
            release: 0.18,
          },
          0,
        );
        playPulse(0.04);
        break;

      case "error":
        playGlideNote(
          280,
          118,
          0.22,
          {
            wave: "sawtooth",
            gain: 0.013,
            filterType: "lowpass",
            filterFrequency: 760,
            filterQ: 1.2,
            attack: 0.012,
            release: 0.12,
          },
          0,
        );
        break;

      case "talk":
        playBabblePhrase();
        break;

      case "travel":
        playChord(
          [62, 66, 69],
          0.24,
          {
            wave: "triangle",
            gain: 0.0078,
            filterType: "bandpass",
            filterFrequency: 1120,
            filterQ: 0.9,
            attack: 0.01,
            release: 0.14,
          },
          0,
        );
        playPulse(0.05);
        break;

      case "engine":
        playGlideNote(
          92,
          148,
          0.22,
          {
            wave: "sawtooth",
            gain: 0.012,
            filterType: "lowpass",
            filterFrequency: 560,
            filterQ: 1.3,
            attack: 0.01,
            release: 0.12,
          },
          0,
        );
        playGlideNote(
          58,
          82,
          0.24,
          {
            wave: "square",
            gain: 0.009,
            filterType: "lowpass",
            filterFrequency: 420,
            filterQ: 1.1,
            attack: 0.012,
            release: 0.14,
          },
          0.02,
        );
        break;

      case "horn":
        playHorn();
        break;

      case "shadowRustle":
        playShadowRustle();
        break;

      case "pigRustle":
        playPigOink(0.01);
        break;

      case "pigReveal":
        playPigOink();
        playChord(
          [67, 71, 74],
          0.42,
          {
            wave: "triangle",
            gain: 0.0092,
            filterType: "lowpass",
            filterFrequency: 1440,
            filterQ: 0.9,
            attack: 0.012,
            release: 0.22,
          },
          0.03,
        );
        break;

      default:
        break;
    }
  }

  // The effects only follow soundtrack/enabled transitions. Publish the newest
  // event handlers separately so a React render does not restart the music loop.
  const controlsRef = useRef({
    stopLoop,
    resetAudioContext,
    syncVehicleEngine,
    ensureContext,
    startSoundtrackLoop,
    signalInteraction,
    playEffect,
  });
  useEffect(() => {
    controlsRef.current = {
      stopLoop,
      resetAudioContext,
      syncVehicleEngine,
      ensureContext,
      startSoundtrackLoop,
      signalInteraction,
      playEffect,
    };
  });

  const stablePlayEffect = useCallback(
    (effectName: EffectName) => controlsRef.current.playEffect(effectName),
    [],
  );
  const stableSignalInteraction = useCallback(() => controlsRef.current.signalInteraction(), []);
  const stableSetVehicleEngineState = useCallback(
    (state: VehicleEngineState) => controlsRef.current.syncVehicleEngine(state),
    [],
  );

  useEffect(() => {
    const { stopLoop, resetAudioContext, syncVehicleEngine, ensureContext, startSoundtrackLoop } =
      controlsRef.current;
    if (!enabled) {
      stopLoop();
      syncVehicleEngine(silentVehicleEngineState);
      activeSoundtrackRef.current = null;

      const context = audioContextRef.current;
      if (context && context.state === "running") {
        void context.suspend().catch(() => undefined);
      }

      return;
    }

    if (!unlockedRef.current) {
      return;
    }

    const shouldResetContext =
      audioContextRef.current !== null &&
      activeSoundtrackRef.current !== null &&
      activeSoundtrackRef.current !== soundtrack;

    if (shouldResetContext) {
      resetAudioContext();
    }

    const context = ensureContext();
    if (context && context.state !== "running") {
      void context.resume().catch(() => undefined);
    }

    startSoundtrackLoop();
    syncVehicleEngine(vehicleEngineStateRef.current);
    activeSoundtrackRef.current = soundtrack;

    return () => {
      stopLoop();
    };
  }, [enabled, soundtrack]);

  useEffect(() => {
    return () => {
      activeSoundtrackRef.current = null;
      controlsRef.current.resetAudioContext();
    };
  }, []);

  return {
    playEffect: stablePlayEffect,
    signalInteraction: stableSignalInteraction,
    setVehicleEngineState: stableSetVehicleEngineState,
  };
}
