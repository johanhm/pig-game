import { expect, test } from "vitest";
import { reduceActivity, createActivityState } from "../domain/activities";
import type { ActivityAction } from "../domain/activities";
import { buildFarmDiaryView } from "./farmDiary";
import {
  emptyAnimalCare,
  performAnimalCare,
  advanceAnimalCareDay,
} from "../domain/activities/animalCare";
import { loadActivityProgress, saveActivityProgress } from "../platform/activityPersistence";

test("empty diary reports no invented harvest, food, storage or chores", () => {
  const view = buildFarmDiaryView({ schemaVersion: 1, completed: [] }, "spring", 1);
  expect(view.farmName).toBe("Äppelgläntans gård");
  expect(view.day).toBe(1);
  expect(view.coins).toBe(0);
  expect(view.sales).toEqual([]);
  expect(view.crops).toHaveLength(9);
  expect(view.crops.find((crop) => crop.name === "Tomater")).toEqual({
    name: "Tomater",
    icon: "🍅",
    done: [],
    next: "Så frön",
    remaining: 2,
  });
  expect(view.crops.every((crop) => crop.done.length === 0)).toBe(true);
  for (const section of [
    view.harvest,
    view.prepared,
    view.pantry,
    view.cellar,
    view.recipesAvailable,
    view.careTotals,
  ])
    expect(section).toEqual([]);
  expect(view.careTasks.every((task) => !task.done)).toBe(true);
});
test("actual planted, harvested, cooked and stored progress renders correctly without duplicating inventory", () => {
  let state = createActivityState();
  const act = (action: ActivityAction) => {
    state = reduceActivity(state, action);
  };
  act({ type: "enter", id: "seasonal-garden", season: "spring" });
  act({ type: "tend", id: "seasonal-garden", plot: 5 });
  const planted = buildFarmDiaryView(state.progress, "spring", 1);
  expect(planted.crops.find((c) => c.name === "Tomater")?.done).toEqual(["Sått frön"]);
  expect(planted.crops.find((c) => c.name === "Tomater")?.next).toBe("Vattna");
  act({ type: "leave", id: "seasonal-garden" });
  act({ type: "enter", id: "seasonal-garden", season: "autumn" });
  act({ type: "tend", id: "seasonal-garden", plot: 0 });
  act({ type: "tend", id: "seasonal-garden", plot: 1 });
  act({ type: "leave", id: "seasonal-garden" });
  act({ type: "enter", id: "preserve-kitchen" });
  act({ type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" });
  act({ type: "leave", id: "preserve-kitchen" });
  act({ type: "enter", id: "root-cellar" });
  act({ type: "cellar", id: "root-cellar", item: "pear", deposit: true });
  act({ type: "cellar", id: "root-cellar", item: "apple-juice", deposit: true });
  act({ type: "leave", id: "root-cellar" });
  expect(saveActivityProgress("diary-fixture", state.progress)).toBe(true);
  const persisted = loadActivityProgress("diary-fixture");
  const diary = buildFarmDiaryView(persisted, "autumn", 5);
  expect(diary.harvest.map((r) => [r.name, r.quantity])).toEqual([
    ["Äpplen", "1 korg"],
    ["Päron", "1 korg"],
  ]);
  expect(diary.prepared.map((r) => [r.name, r.quantity])).toEqual([["Äppeljuice", "1 flaska"]]);
  expect(diary.cellar.map((r) => [r.name, r.quantity])).toEqual([
    ["Päron", "1 korg"],
    ["Äppeljuice", "1 flaska"],
  ]);
  expect(diary.pantry).toEqual([]);
  expect(diary.recipesAvailable).toEqual([]);
  expect(diary.crops.find((c) => c.name === "Äppelträd")?.done).toEqual(["Skördat"]);
  expect(diary.crops.find((c) => c.name === "Äppelträd")?.next).toBe("Rensa och kratta");
  const winter = buildFarmDiaryView(persisted, "winter", 6);
  expect(winter.harvest).toEqual(diary.harvest);
  expect(winter.cellar).toEqual(diary.cellar);
  expect(winter.crops.every((c) => c.done.length === 0)).toBe(true);
  expect(buildFarmDiaryView(loadActivityProgress("other-diary"), "winter", 1).harvest).toEqual([]);
});
test("daily chores do not stay falsely completed when a new day starts; lifetime totals survive", () => {
  let care = emptyAnimalCare();
  care = performAnimalCare(care, "feed", "morning");
  care = performAnimalCare(care, "eggs", "morning");
  care = performAnimalCare(care, "shelter", "evening");
  care = advanceAnimalCareDay(care, 2);
  care = performAnimalCare(care, "feed", "morning");
  care = performAnimalCare(care, "eggs", "morning");
  const progress = { schemaVersion: 1 as const, completed: [], care };
  expect(saveActivityProgress("diary-care-fixture", progress)).toBe(true);
  const loaded = loadActivityProgress("diary-care-fixture");
  const today = buildFarmDiaryView(loaded, "summer", 2);
  expect(today.careTasks.map((c) => c.done)).toEqual([true, true, false]);
  expect(today.careTotals.map((c) => c.quantity)).toEqual(["2 dagar", "4 ägg", "1 dag"]);
  expect(today.pantry).toEqual([{ name: "Ägg", icon: "🥚", quantity: "4 ägg" }]);
  const tomorrow = buildFarmDiaryView(loaded, "summer", 3);
  expect(tomorrow.careTasks.every((c) => !c.done)).toBe(true);
  expect(tomorrow.careTotals).toEqual(today.careTotals);
});

test("sales use the real conserved ledger; available, stored and historical goods stay distinct", () => {
  let state = createActivityState();
  const act = (action: ActivityAction) => {
    state = reduceActivity(state, action);
  };
  act({ type: "enter", id: "seasonal-garden", season: "autumn" });
  act({ type: "tend", id: "seasonal-garden", plot: 0 });
  act({ type: "tend", id: "seasonal-garden", plot: 1 });
  act({ type: "leave", id: "seasonal-garden" });
  act({ type: "enter", id: "preserve-kitchen" });
  act({ type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" });
  act({ type: "leave", id: "preserve-kitchen" });
  act({ type: "enter", id: "root-cellar" });
  act({ type: "cellar", id: "root-cellar", item: "apple-juice", deposit: true });
  act({ type: "leave", id: "root-cellar" });
  act({ type: "enter", id: "farm-shop" });
  act({ type: "sell", id: "farm-shop", item: "pear", source: "available" });
  act({ type: "sell", id: "farm-shop", item: "apple-juice", source: "cellar" });
  act({ type: "leave", id: "farm-shop" });
  expect(saveActivityProgress("diary-shop-fixture", state.progress)).toBe(true);
  const diary = buildFarmDiaryView(loadActivityProgress("diary-shop-fixture"), "autumn", 1);
  expect(diary.coins).toBe(9);
  expect(diary.sales.map((r) => [r.name, r.quantity])).toEqual([
    ["Päron", "1 korg"],
    ["Äppeljuice", "1 flaska"],
  ]);
  expect(diary.pantry).toEqual([]);
  expect(diary.cellar).toEqual([]);
  expect(diary.harvest).toHaveLength(2);
  expect(diary.prepared).toHaveLength(1);
});

test("mushroom diary distinguishes gathered, fresh and stored real game portions", () => {
  const view = buildFarmDiaryView(
    {
      schemaVersion: 1,
      completed: [],
      mushrooms: { day: 1, pickedSlots: [0, 1, 2], picked: 3, processed: 2, stored: 1 },
    },
    "autumn",
    1,
  );
  expect(view.harvest).toContainEqual({
    name: "Plockad spelsvamp",
    icon: "🍄",
    quantity: "3 svampar",
  });
  expect(view.prepared).toContainEqual({
    name: "Förvälld spelsvamp",
    icon: "🍄",
    quantity: "2 portioner",
  });
  expect(view.pantry).toContainEqual({ name: "Färsk spelsvamp", icon: "🍄", quantity: "1 svamp" });
  expect(view.pantry).toContainEqual({
    name: "Förvälld spelsvamp",
    icon: "🍄",
    quantity: "1 portion",
  });
  expect(view.cellar).toContainEqual({
    name: "Förvälld spelsvamp",
    icon: "🍄",
    quantity: "1 portion",
  });
});
