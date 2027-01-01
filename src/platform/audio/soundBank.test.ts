import assert from "node:assert/strict";
import { test } from "vitest";
import { EFFECTS, AMBIENCES, renderEffect, renderAmbience } from "./soundBank";
function peak(data: Float32Array) {
  return data.reduce((result, value) => Math.max(result, Math.abs(value)), 0);
}
function rms(data: Float32Array) {
  return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length);
}
function mean(data: Float32Array) {
  return data.reduce((sum, value) => sum + value, 0) / data.length;
}
test("all effects are finite, audible, bounded and click-free at ends", () => {
  for (const effect of EFFECTS) {
    for (const rate of [22050, 44100, 48000]) {
      const samples = renderEffect(effect, rate);
      assert(samples.every(Number.isFinite), effect);
      assert(peak(samples) <= 0.73 && peak(samples) >= 0.34, effect);
      assert(rms(samples) > 0.005, effect);
      assert(Math.abs(mean(samples)) < 0.005, effect);
      assert(Math.abs(samples[0] ?? 1) < 1e-8, effect);
      assert(Math.abs(samples[samples.length - 1] ?? 1) < 1e-8, effect);
      assert(samples.length >= rate * 0.1 && samples.length <= rate * 1.7, effect);
    }
  }
});
test("sample identity is deterministic yet distinct effect ids and variants differ", () => {
  const keys = new Set<string>();
  for (const effect of EFFECTS) {
    const first = renderEffect(effect, 48000, 4);
    assert.deepEqual(first, renderEffect(effect, 48000, 4));
    assert.notDeepEqual(first, renderEffect(effect, 48000, 5));
    const key = Buffer.from(first.buffer).toString("base64").slice(40, 1000);
    assert(!keys.has(key));
    keys.add(key);
  }
});
test("ambient loops are deterministic, bounded, and continuous across their seam", () => {
  for (const mood of AMBIENCES) {
    const samples = renderAmbience(mood, 22050, 5);
    assert.equal(samples.length, 110250);
    assert(samples.every(Number.isFinite), mood);
    assert(peak(samples) <= 0.481 && rms(samples) > 0.015, mood);
    assert(Math.abs(mean(samples)) < 1e-6, mood);
    // Compare seam jump to maximum sample-to-sample movement inside the loop.
    let maxStep = 0;
    for (let i = 1; i < samples.length; i++)
      maxStep = Math.max(maxStep, Math.abs((samples[i] ?? 0) - (samples[i - 1] ?? 0)));
    assert(Math.abs((samples[0] ?? 0) - (samples[samples.length - 1] ?? 0)) <= maxStep, mood);
    assert.deepEqual(samples, renderAmbience(mood, 22050, 5));
  }
});
test("bad sample rate, variant and duration fail without large allocations", () => {
  for (const rate of [0, NaN, 16000.5, 192000])
    assert.throws(() => renderEffect("click", rate), RangeError);
  for (const variant of [-1, 1.5, 1e10])
    assert.throws(() => renderEffect("click", 22050, variant), RangeError);
  for (const duration of [NaN, 0, 60])
    assert.throws(() => renderAmbience("field", 22050, duration), RangeError);
});

test("character and farm cues are distinct and available in the effect bank", async () => {
  const { animalCue, dialogueCue } = await import("./vocalEffects");
  const cues = [
    "cow",
    "highland-cow",
    "sheep",
    "goat",
    "dog",
    "cat",
    "hen",
    "rooster",
    "horse",
    "duck",
    "goose",
    "magpie",
    "pig",
    "wild-boar",
  ].map(animalCue);
  assert.equal(new Set(cues).size, cues.length);
  assert(cues.every((cue) => cue !== null && EFFECTS.includes(cue)));
  assert.equal(animalCue("hare"), null);
  assert.equal(
    new Set(
      ["marta", "rune", "kim", "berta", "stig", "lollo", "ulla", "per", "signe"].map(dialogueCue),
    ).size,
    3,
  );
});

test("clicked steam train makes two clear separate whistle blasts", () => {
  const rate = 22050;
  const samples = renderEffect("trainToot", rate);
  const window = (start: number, end: number) =>
    samples.subarray(Math.floor(start * rate), Math.floor(end * rate));
  assert(rms(window(0.13, 0.42)) > 0.12);
  assert(rms(window(0.58, 0.73)) < 0.001);
  assert(rms(window(0.88, 1.38)) > 0.12);
});
