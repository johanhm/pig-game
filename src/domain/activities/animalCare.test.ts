import { createActivityState, decodeActivityProgress, reduceActivity } from ".";
import { careId, emptyAnimalCare, decodeAnimalCare } from "./animalCare";
test("feed, eggs and nighttime shelter are once per real game day, with no punishment for missed days", () => {
  let state = reduceActivity(createActivityState(), { type: "enter", id: careId, phase: "day" });
  for (const task of ["feed", "eggs"] as const) {
    state = reduceActivity(state, { type: "care", id: careId, task });
    expect(reduceActivity(state, { type: "care", id: careId, task })).toBe(state);
  }
  expect(reduceActivity(state, { type: "care", id: careId, task: "shelter" })).toBe(state);
  expect(state.progress.care?.totals).toEqual({ feedingDays: 1, eggs: 2, eveningDays: 0 });
  state = reduceActivity(state, { type: "leave", id: careId });
  state = reduceActivity(state, { type: "enter", id: careId, phase: "evening" });
  state = reduceActivity(state, { type: "care", id: careId, task: "shelter" });
  expect(state.progress.care?.sheltered).toBe(true);
  expect(reduceActivity(state, { type: "next-care-day", day: 1 })).toBe(state);
  state = reduceActivity(state, { type: "next-care-day", day: 2 });
  expect(state.progress.care).toEqual({
    ...emptyAnimalCare(),
    day: 2,
    totals: { feedingDays: 1, eggs: 2, eveningDays: 1 },
  });
  state = reduceActivity(state, { type: "next-care-day", day: 9 });
  expect(state.progress.care?.day).toBe(9);
  expect(state.progress.care?.totals.eggs).toBe(2);
  expect(state.progress.completed).toEqual([]);
});
test("decode validates constrained day counts and preserves existing activity progress", () => {
  expect(
    decodeAnimalCare({ ...emptyAnimalCare(), totals: { feedingDays: 2, eggs: 1, eveningDays: 0 } }),
  ).toBeNull();
  const prev = { schemaVersion: 1, completed: ["toy-gate"] };
  expect(decodeActivityProgress(prev)).toEqual(prev);
  expect(decodeActivityProgress({ ...prev, care: emptyAnimalCare() })).toEqual({
    ...prev,
    care: emptyAnimalCare(),
  });
});
