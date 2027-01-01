import { createActivityState, reduceActivity } from ".";
import { gardenComplete, gardenPlots, gardenSteps, openGarden, tendGarden } from "./garden";
import type { Season } from "../season";
const seasons: Season[] = ["spring", "summer", "autumn", "winter"];
test("four independent beds require the correct seasonal number of actions and never award story progress", () => {
  for (const season of seasons) {
    const initial = createActivityState({ schemaVersion: 1, completed: ["toy-gate"] });
    let state = reduceActivity(initial, { type: "enter", id: "seasonal-garden", season });
    expect(state.active).toEqual(openGarden(season));
    for (const plot of gardenPlots)
      for (let i = 0; i < gardenSteps(season); i++)
        state = reduceActivity(state, { type: "tend", id: "seasonal-garden", plot });
    expect(state.active?.id === "seasonal-garden" && gardenComplete(state.active)).toBe(true);
    expect(state.progress).toBe(initial.progress);
    if (state.active?.id === "seasonal-garden")
      expect(tendGarden(state.active, 0)).toBe(state.active);
  }
});
