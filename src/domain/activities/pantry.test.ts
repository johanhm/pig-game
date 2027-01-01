import {
  createActivityState,
  decodeActivityProgress,
  reduceActivity,
  type ActivityAction,
} from "./index";
import { emptyPantry, preserveAvailable, produceAvailable, recipes } from "./pantry";
import { gardenId, gardenPlots, gardenTasks } from "./garden";
import { loadActivityProgress, saveActivityProgress } from "../../platform/activityPersistence";

function harvestAutumn() {
  let state = createActivityState();
  state = reduceActivity(state, { type: "enter", id: gardenId, season: "autumn" });
  for (const plot of [0, 1, 7] as const)
    state = reduceActivity(state, { type: "tend", id: gardenId, plot });
  return reduceActivity(state, { type: "leave", id: gardenId });
}
describe("kitchen and root cellar", () => {
  it("crafts only from real harvest and prevents spending the same basket twice", () => {
    let state = createActivityState();
    state = reduceActivity(state, { type: "enter", id: "preserve-kitchen" });
    expect(
      reduceActivity(state, { type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" }),
    ).toBe(state);
    state = reduceActivity(harvestAutumn(), { type: "enter", id: "preserve-kitchen" });
    expect(
      reduceActivity(state, { type: "prepare", id: "preserve-kitchen", recipe: "strawberry-jam" }),
    ).toBe(state);
    state = reduceActivity(state, {
      type: "prepare",
      id: "preserve-kitchen",
      recipe: "apple-juice",
    });
    expect(state.progress.garden?.harvest[0]).toBe(1);
    expect(produceAvailable(state.progress.pantry!, state.progress.garden, "apple")).toBe(0);
    expect(preserveAvailable(state.progress.pantry!, "apple-juice")).toBe(1);
    expect(
      reduceActivity(state, { type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" }),
    ).toBe(state);
    expect(
      reduceActivity(state, {
        type: "cellar",
        id: "root-cellar",
        item: "apple-juice",
        deposit: true,
      }),
    ).toBe(state);
  });
  it("stores and retrieves only existing goods through winter and a save/reload", () => {
    let state = harvestAutumn();
    const dispatch = (action: ActivityAction) => (state = reduceActivity(state, action));
    dispatch({ type: "enter", id: "preserve-kitchen" });
    dispatch({ type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" });
    dispatch({ type: "leave", id: "preserve-kitchen" });
    dispatch({ type: "enter", id: "root-cellar" });
    dispatch({ type: "cellar", id: "root-cellar", item: "pear", deposit: true });
    dispatch({ type: "cellar", id: "root-cellar", item: "apple-juice", deposit: true });
    expect(state.progress.pantry?.storedProduce[1]).toBe(1);
    expect(state.progress.pantry?.storedPreserves[0]).toBe(1);
    expect(
      reduceActivity(state, { type: "cellar", id: "root-cellar", item: "pear", deposit: true }),
    ).toBe(state);
    dispatch({ type: "leave", id: "root-cellar" });
    dispatch({ type: "enter", id: gardenId, season: "winter" });
    dispatch({ type: "tend", id: gardenId, plot: 0 });
    dispatch({ type: "leave", id: gardenId });
    expect(saveActivityProgress("pantry-world", state.progress)).toBe(true);
    const restored = loadActivityProgress("pantry-world");
    expect(restored).toEqual(state.progress);
    expect(loadActivityProgress("another-world").pantry).toBeUndefined();
    state = createActivityState(restored);
    dispatch({ type: "enter", id: "root-cellar" });
    dispatch({ type: "cellar", id: "root-cellar", item: "pear", deposit: false });
    dispatch({ type: "cellar", id: "root-cellar", item: "apple-juice", deposit: false });
    expect(
      reduceActivity(state, { type: "cellar", id: "root-cellar", item: "pear", deposit: false }),
    ).toBe(state);
    expect(produceAvailable(state.progress.pantry!, state.progress.garden, "pear")).toBe(1);
    expect(preserveAvailable(state.progress.pantry!, "apple-juice")).toBe(1);
    dispatch({ type: "leave", id: "root-cellar" });
    dispatch({ type: "enter", id: "preserve-kitchen" });
    dispatch({ type: "prepare", id: "preserve-kitchen", recipe: "pear-juice" });
    expect(preserveAvailable(state.progress.pantry!, "pear-juice")).toBe(1);
  });
  it("supports every authored crop and recipe across the actual harvest seasons", () => {
    let state = createActivityState();
    for (const season of ["summer", "autumn"] as const) {
      state = reduceActivity(state, { type: "enter", id: gardenId, season });
      for (const plot of gardenPlots)
        for (let i = 0; i < gardenTasks(season, plot).length; i++)
          state = reduceActivity(state, { type: "tend", id: gardenId, plot });
      state = reduceActivity(state, { type: "leave", id: gardenId });
    }
    state = reduceActivity(state, { type: "enter", id: "preserve-kitchen" });
    for (const recipe of recipes)
      state = reduceActivity(state, { type: "prepare", id: "preserve-kitchen", recipe: recipe.id });
    expect(state.progress.pantry?.produced).toEqual(recipes.map(() => 1));
    expect(state.progress.pantry?.consumed).toEqual(gardenPlots.map(() => 1));
    expect(decodeActivityProgress(state.progress)).toEqual(state.progress);
  });
  it("keeps old saves valid, rejects fabricated or impossible stock", () => {
    const progress = harvestAutumn().progress;
    expect(decodeActivityProgress(progress)).toEqual(progress);
    const p = emptyPantry();
    expect(
      decodeActivityProgress({
        ...progress,
        pantry: { ...p, storedProduce: [2, 0, 0, 0, 0, 0, 0, 0, 0] },
      }),
    ).toBeNull();
    expect(
      decodeActivityProgress({
        ...progress,
        pantry: { ...p, produced: [1, 0, 0, 0, 0, 0, 0, 0, 0] },
      }),
    ).toBeNull();
  });
});
