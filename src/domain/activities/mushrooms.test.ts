import { createActivityState, decodeActivityProgress, reduceActivity } from ".";
import {
  mushroomId,
  mushroomPatch,
  freshMushrooms,
  preparedMushrooms,
  decodeMushrooms,
} from "./mushrooms";
import type { Season } from "../season";
test("only autumn allows collecting three individual fictional mushrooms; cooking and storage conserve stock", () => {
  let state = createActivityState({ schemaVersion: 1, completed: ["toy-gate"] });
  for (const season of ["spring", "summer", "winter"] as Season[])
    expect(reduceActivity(state, { type: "enter", id: mushroomId, season })).toBe(state);
  state = reduceActivity(state, { type: "enter", id: mushroomId, season: "autumn" });
  state = reduceActivity(state, { type: "pick-mushroom", id: mushroomId, slot: 0 });
  expect(reduceActivity(state, { type: "pick-mushroom", id: mushroomId, slot: 0 })).toBe(state);
  expect(reduceActivity(state, { type: "prepare-mushroom", id: "preserve-kitchen" })).toBe(state);
  state = reduceActivity(state, { type: "leave", id: mushroomId });
  state = reduceActivity(state, { type: "enter", id: "preserve-kitchen" });
  state = reduceActivity(state, { type: "prepare-mushroom", id: "preserve-kitchen" });
  expect(reduceActivity(state, { type: "prepare-mushroom", id: "preserve-kitchen" })).toBe(state);
  expect(freshMushrooms(state.progress.mushrooms!)).toBe(0);
  expect(preparedMushrooms(state.progress.mushrooms!)).toBe(1);
  state = reduceActivity(state, { type: "leave", id: "preserve-kitchen" });
  state = reduceActivity(state, { type: "enter", id: "root-cellar" });
  state = reduceActivity(state, { type: "store-mushroom", id: "root-cellar", deposit: true });
  expect(reduceActivity(state, { type: "store-mushroom", id: "root-cellar", deposit: true })).toBe(
    state,
  );
  expect(state.progress.mushrooms?.stored).toBe(1);
  const restored = decodeActivityProgress(JSON.parse(JSON.stringify(state.progress)))!;
  expect(restored).toEqual(state.progress);
  state = reduceActivity(createActivityState(restored), {
    type: "enter",
    id: mushroomId,
    season: "autumn",
  });
  expect(reduceActivity(state, { type: "pick-mushroom", id: mushroomId, slot: 0 })).toBe(state);
  state = reduceActivity(state, { type: "next-care-day", day: 2 });
  state = reduceActivity(state, { type: "pick-mushroom", id: mushroomId, slot: 0 });
  expect(state.progress.mushrooms).toEqual({
    day: 2,
    pickedSlots: [0],
    picked: 2,
    processed: 1,
    stored: 1,
  });
  expect(state.progress.completed).toEqual(["toy-gate"]);
});
test("rejects malformed, duplicate or unbacked stock without rewriting old optional progress", () => {
  const old = { schemaVersion: 1, completed: ["toy-gate"] };
  expect(decodeActivityProgress(old)).toEqual(old);
  expect(decodeMushrooms({ ...mushroomPatch(1), pickedSlots: [0, 0], picked: 2 })).toBeNull();
  expect(decodeMushrooms({ ...mushroomPatch(1), processed: 1 })).toBeNull();
  expect(decodeMushrooms({ ...mushroomPatch(1), picked: 1, processed: 1, stored: 2 })).toBeNull();
});
