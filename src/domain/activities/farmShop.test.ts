import { expect, test } from "vitest";
import {
  createActivityState,
  decodeActivityProgress,
  reduceActivity,
  type ActivityAction,
} from "./index";
import {
  decodePantry,
  emptyPantry,
  preserveAvailable,
  produceAvailable,
  sellFarmStock,
} from "./pantry";
import { farmShopBalance, farmShopEggsAvailable } from "./farmShop";
import { loadActivityProgress, saveActivityProgress } from "../../platform/activityPersistence";

test("raw sale and cellar preserve sale spend exact stock once, persist funds and retain historical harvest", () => {
  let state = createActivityState();
  const doAction = (action: ActivityAction) => {
    state = reduceActivity(state, action);
  };
  doAction({ type: "enter", id: "seasonal-garden", season: "autumn" });
  doAction({ type: "tend", id: "seasonal-garden", plot: 0 });
  doAction({ type: "tend", id: "seasonal-garden", plot: 1 });
  doAction({ type: "leave", id: "seasonal-garden" });
  doAction({ type: "enter", id: "preserve-kitchen" });
  doAction({ type: "prepare", id: "preserve-kitchen", recipe: "apple-juice" });
  doAction({ type: "leave", id: "preserve-kitchen" });
  doAction({ type: "enter", id: "root-cellar" });
  doAction({ type: "cellar", id: "root-cellar", item: "apple-juice", deposit: true });
  doAction({ type: "leave", id: "root-cellar" });
  doAction({ type: "enter", id: "farm-shop" });
  expect(
    reduceActivity(state, {
      type: "sell",
      id: "farm-shop",
      item: "apple-juice",
      source: "available",
    }),
  ).toBe(state);
  doAction({ type: "sell", id: "farm-shop", item: "pear", source: "available" });
  doAction({ type: "sell", id: "farm-shop", item: "apple-juice", source: "cellar" });
  expect(state.progress.garden?.harvest.slice(0, 2)).toEqual([1, 1]);
  expect(produceAvailable(state.progress.pantry!, state.progress.garden, "pear")).toBe(0);
  expect(preserveAvailable(state.progress.pantry!, "apple-juice")).toBe(0);
  expect(state.progress.pantry?.storedPreserves[0]).toBe(0);
  expect(farmShopBalance(state.progress.pantry?.shop)).toBe(9);
  expect(
    reduceActivity(state, { type: "sell", id: "farm-shop", item: "pear", source: "available" }),
  ).toBe(state);
  expect(
    reduceActivity(state, { type: "sell", id: "farm-shop", item: "apple-juice", source: "cellar" }),
  ).toBe(state);
  doAction({ type: "leave", id: "farm-shop" });
  expect(saveActivityProgress("shop-ledger-proof", state.progress)).toBe(true);
  expect(loadActivityProgress("shop-ledger-proof")).toEqual(state.progress);
  expect(loadActivityProgress("another-world").pantry).toBeUndefined();
  doAction({ type: "enter", id: "preserve-kitchen" });
  expect(
    reduceActivity(state, { type: "prepare", id: "preserve-kitchen", recipe: "pear-juice" }),
  ).toBe(state);
  expect(
    reduceActivity(state, { type: "sell", id: "farm-shop", item: "pear", source: "available" }),
  ).toBe(state);
  expect(
    decodeActivityProgress({
      ...state.progress,
      pantry: {
        ...state.progress.pantry,
        shop: { ...state.progress.pantry!.shop, soldProduce: [2, 0, 0, 0, 0, 0, 0, 0, 0] },
      },
    }),
  ).toBeNull();
});
test("egg sale uses only validated cumulative real egg count; old pantry saves compatible", () => {
  const empty = emptyPantry();
  expect(decodePantry(empty, undefined)).toEqual(empty);
  expect(sellFarmStock(empty, undefined, "egg", "available", 0)).toBe(empty);
  expect(sellFarmStock(empty, undefined, "egg", "cellar", 2)).toBe(empty);
  const a = sellFarmStock(empty, undefined, "egg", "available", 2);
  const b = sellFarmStock(a, undefined, "egg", "available", 2);
  expect(farmShopBalance(b.shop)).toBe(4);
  expect(farmShopEggsAvailable(b.shop, 2)).toBe(0);
  expect(sellFarmStock(b, undefined, "egg", "available", 2)).toBe(b);
  expect(decodePantry(b, undefined, 2)).toEqual(b);
  expect(decodePantry(b, undefined, 1)).toBeNull();
});

test("real daily animal care supplies eggs to the shop and each sold egg remains consumed across reload", () => {
  let state = createActivityState();
  const doAction = (action: ActivityAction) => {
    state = reduceActivity(state, action);
  };
  doAction({ type: "enter", id: "animal-care", phase: "morning" });
  doAction({ type: "care", id: "animal-care", task: "eggs" });
  doAction({ type: "care", id: "animal-care", task: "eggs" });
  expect(state.progress.care?.totals.eggs).toBe(2);
  doAction({ type: "leave", id: "animal-care" });
  doAction({ type: "enter", id: "farm-shop" });
  doAction({ type: "sell", id: "farm-shop", item: "egg", source: "available" });
  doAction({ type: "sell", id: "farm-shop", item: "egg", source: "available" });
  expect(farmShopBalance(state.progress.pantry?.shop)).toBe(4);
  expect(farmShopEggsAvailable(state.progress.pantry?.shop, state.progress.care!.totals.eggs)).toBe(
    0,
  );
  expect(
    reduceActivity(state, { type: "sell", id: "farm-shop", item: "egg", source: "available" }),
  ).toBe(state);
  expect(saveActivityProgress("egg-shop-world", state.progress)).toBe(true);
  state = createActivityState(loadActivityProgress("egg-shop-world"));
  expect(farmShopBalance(state.progress.pantry?.shop)).toBe(4);
  expect(state.progress.care?.totals.eggs).toBe(2);
  doAction({ type: "next-care-day", day: 2 });
  doAction({ type: "enter", id: "animal-care", phase: "morning" });
  doAction({ type: "care", id: "animal-care", task: "eggs" });
  expect(state.progress.care?.totals.eggs).toBe(4);
  expect(farmShopEggsAvailable(state.progress.pantry?.shop, state.progress.care!.totals.eggs)).toBe(
    2,
  );
});
