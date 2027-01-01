import { createActivityState, reduceActivity, decodeActivityProgress } from ".";
import {
  decodeGarden,
  gardenComplete,
  gardenHarvested,
  gardenPlots,
  gardenTasks,
  openGarden,
  tendGarden,
} from "./garden";
import type { Season } from "../season";
const seasons: Season[] = ["spring", "summer", "autumn", "winter"];
test("nine separate named crops require distinct seasonal chores without changing story or puzzle progress", () => {
  let state = createActivityState({ schemaVersion: 1, completed: ["toy-gate"] });
  for (const season of seasons) {
    state = reduceActivity(state, { type: "enter", id: "seasonal-garden", season });
    expect(state.active?.id === "seasonal-garden" && state.active.plots).toEqual(
      gardenPlots.map(() => 0),
    );
    for (const plot of gardenPlots)
      for (let index = 0; index < gardenTasks(season, plot).length; index++)
        state = reduceActivity(state, { type: "tend", id: "seasonal-garden", plot });
    expect(state.active?.id === "seasonal-garden" && gardenComplete(state.active)).toBe(true);
    expect(state.progress.completed).toEqual(["toy-gate"]);
    if (state.active?.id === "seasonal-garden")
      expect(tendGarden(state.active, 0)).toBe(state.active);
    state = reduceActivity(state, { type: "leave", id: "seasonal-garden" });
  }
  expect(state.progress.garden?.harvest).toEqual(gardenPlots.map(() => 1));
});
test("harvest only occurs during designated season and cannot be duplicated by reset or reopen", () => {
  let state = reduceActivity(createActivityState(), {
    type: "enter",
    id: "seasonal-garden",
    season: "summer",
  });
  for (let index = 0; index < gardenTasks("summer", 2).length; index++)
    state = reduceActivity(state, { type: "tend", id: "seasonal-garden", plot: 2 });
  expect(state.active?.id === "seasonal-garden" && gardenHarvested(state.active, 2)).toBe(true);
  expect(state.progress.garden?.harvest[2]).toBe(1);
  expect(reduceActivity(state, { type: "reset", id: "seasonal-garden" })).toBe(state);
  const restored = createActivityState(
    decodeActivityProgress(JSON.parse(JSON.stringify(state.progress)))!,
  );
  const resumed = reduceActivity(restored, {
    type: "enter",
    id: "seasonal-garden",
    season: "summer",
  });
  expect(resumed.active).toEqual(state.active);
  expect(reduceActivity(resumed, { type: "tend", id: "seasonal-garden", plot: 2 })).toBe(resumed);
});
test("legacy optional progress stays exact and malformed garden does not erase puzzles", () => {
  const legacy = { schemaVersion: 1, completed: ["balance-scale"] };
  expect(decodeActivityProgress(legacy)).toEqual(legacy);
  expect(
    decodeActivityProgress({ ...legacy, garden: { ...openGarden("spring"), plots: [999] } }),
  ).toEqual(legacy);
  expect(decodeGarden({ ...openGarden("spring"), harvest: Array(9).fill(-1) })).toBeNull();
});
