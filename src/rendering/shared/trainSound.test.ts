import { describe, expect, it } from "vitest";
import {
  advanceTrainSound,
  canTrainToot,
  initialTrainSound,
  type TrainSoundCue,
} from "./trainSound";

describe("scenic train audio pacing", () => {
  it("chuffs in proportion to absolute rail travel and whistles sparingly", () => {
    let state = initialTrainSound();
    const cues: { time: number; cue: TrainSoundCue }[] = [];
    // Forward then reverse, including station dwell; no reverse-specific silence.
    for (let i = 0; i < 60 * 20; i++) {
      const t = i / 20;
      const distance = t < 20 ? t * 4 : t < 30 ? 80 : t < 50 ? 80 - (t - 30) * 4 : 0;
      const result = advanceTrainSound(state, distance, 10, 0.05, true);
      state = result.state;
      if (result.cue) cues.push({ time: t, cue: result.cue });
    }
    const chuffs = cues.filter((c) => c.cue === "trainChuff");
    const whistles = cues.filter((c) => c.cue === "trainWhistle");
    expect(chuffs.length).toBeGreaterThan(50);
    expect(chuffs.some((c) => c.time > 30 && c.time < 50)).toBe(true);
    expect(cues.some((c) => c.time > 21 && c.time < 29)).toBe(false);
    expect(whistles.length).toBeGreaterThan(0);
    expect(whistles.length).toBeLessThanOrEqual(3);
    expect(whistles.every((w, i) => i === 0 || w.time - whistles[i - 1].time >= 22 - 0.1)).toBe(
      true,
    );
  });

  it("is silent when remote, paused, hidden or stationary, without accumulating a burst", () => {
    let state = initialTrainSound();
    for (let i = 0; i < 600; i++) {
      const far = advanceTrainSound(state, i, 50, 0.1, true);
      expect(far.cue).toBeUndefined();
      state = far.state;
      const paused = advanceTrainSound(state, i, 5, 0.1, false);
      expect(paused.cue).toBeUndefined();
      state = paused.state;
    }
    const resumed = advanceTrainSound(state, 1000, 5, 0.1, true);
    expect(resumed.cue).toBeUndefined();
    state = resumed.state;
    for (let i = 0; i < 600; i++) {
      const still = advanceTrainSound(state, 1000, 5, 0.1, true);
      expect(still.cue).toBeUndefined();
      state = still.state;
    }
    expect(advanceTrainSound(state, 1000.2, 5, 0.1, true).cue).toBe("trainWhistle");
  });
});

it("only plays a deliberate primary click or tap on a visible active train", () => {
  expect(canTrainToot(true, false, 0, 0)).toBe(true);
  expect(canTrainToot(true, false, 0, 6)).toBe(true);
  expect(canTrainToot(true, false, 0, 6.01)).toBe(false);
  expect(canTrainToot(true, false, 2, 0)).toBe(false);
  expect(canTrainToot(false, false, 0, 0)).toBe(false);
  expect(canTrainToot(true, true, 0, 0)).toBe(false);
  expect(canTrainToot(true, false, 0, NaN)).toBe(false);
});
