import {
  decodeFarmShop,
  emptyFarmShop,
  farmShopBalance,
  farmShopEggsAvailable,
  type FarmShopProgress,
  type FarmShopSource,
} from "./farmShop";
import { gardenCropIds, type GardenCrop, type GardenSession } from "./garden";
export const kitchenId = "preserve-kitchen" as const;
export const cellarId = "root-cellar" as const;
export type PantryId = typeof kitchenId | typeof cellarId;
export const recipes = [
  { id: "apple-juice", crop: "apple" },
  { id: "pear-juice", crop: "pear" },
  { id: "cherry-syrup", crop: "cherry" },
  { id: "strawberry-jam", crop: "strawberry" },
  { id: "wild-strawberry-jam", crop: "wild-strawberry" },
  { id: "tomato-preserve", crop: "tomato" },
  { id: "cucumber-pickle", crop: "cucumber" },
  { id: "carrot-pickle", crop: "carrot" },
  { id: "pea-preserve", crop: "pea" },
] as const satisfies readonly { id: string; crop: GardenCrop }[];
export type RecipeId = (typeof recipes)[number]["id"];
export type PantryItem = GardenCrop | RecipeId;
export type FarmShopItem = PantryItem | "egg";
/** Cumulative harvest remains intact for garden milestones; allocated baskets
 * are counted separately so a recipe or cellar deposit cannot create stock. */
export interface PantryProgress {
  readonly consumed: readonly number[];
  readonly storedProduce: readonly number[];
  readonly produced: readonly number[];
  readonly storedPreserves: readonly number[];
  readonly shop?: FarmShopProgress;
}
export interface PantrySession {
  readonly id: PantryId;
}
export function emptyPantry(): PantryProgress {
  return {
    consumed: gardenCropIds.map(() => 0),
    storedProduce: gardenCropIds.map(() => 0),
    produced: recipes.map(() => 0),
    storedPreserves: recipes.map(() => 0),
  };
}
export function produceAvailable(
  pantry: PantryProgress,
  garden: GardenSession | undefined,
  crop: GardenCrop,
) {
  const i = gardenCropIds.indexOf(crop);
  return i < 0
    ? 0
    : Math.max(
        0,
        (garden?.harvest[i] ?? 0) -
          pantry.consumed[i]! -
          pantry.storedProduce[i]! -
          (pantry.shop?.soldProduce[i] ?? 0),
      );
}
export function preserveAvailable(pantry: PantryProgress, recipe: RecipeId) {
  const i = recipes.findIndex((r) => r.id === recipe);
  return i < 0
    ? 0
    : Math.max(
        0,
        pantry.produced[i]! - pantry.storedPreserves[i]! - (pantry.shop?.soldPreserves[i] ?? 0),
      );
}
const count = (value: readonly number[], index: number, delta: number) =>
  value.map((n, i) => (i === index ? n + delta : n));
export function preparePreserve(
  pantry: PantryProgress,
  garden: GardenSession | undefined,
  id: RecipeId,
): PantryProgress {
  const r = recipes.findIndex((recipe) => recipe.id === id);
  if (r < 0) return pantry;
  const crop = recipes[r]!.crop,
    i = gardenCropIds.indexOf(crop);
  if (produceAvailable(pantry, garden, crop) < 1 || pantry.produced[r] === Number.MAX_SAFE_INTEGER)
    return pantry;
  return {
    ...pantry,
    consumed: count(pantry.consumed, i, 1),
    produced: count(pantry.produced, r, 1),
  };
}
export function moveCellar(
  pantry: PantryProgress,
  garden: GardenSession | undefined,
  item: PantryItem,
  deposit: boolean,
): PantryProgress {
  const i = gardenCropIds.findIndex((crop) => crop === item);
  if (i >= 0) {
    if (
      deposit
        ? produceAvailable(pantry, garden, gardenCropIds[i]!) < 1
        : pantry.storedProduce[i]! < 1
    )
      return pantry;
    return { ...pantry, storedProduce: count(pantry.storedProduce, i, deposit ? 1 : -1) };
  }
  const r = recipes.findIndex((recipe) => recipe.id === item);
  if (
    r < 0 ||
    (deposit ? preserveAvailable(pantry, recipes[r]!.id) < 1 : pantry.storedPreserves[r]! < 1)
  )
    return pantry;
  return { ...pantry, storedPreserves: count(pantry.storedPreserves, r, deposit ? 1 : -1) };
}
/** One explicitly confirmed sale consumes one real unit. The raw harvest
 * and original production totals remain historical, while the sale ledger
 * makes the unit unavailable to recipes/store/re-sale. */
export function sellFarmStock(
  pantry: PantryProgress,
  garden: GardenSession | undefined,
  item: FarmShopItem,
  source: FarmShopSource,
  eggTotal = 0,
): PantryProgress {
  if (source !== "available" && source !== "cellar") return pantry;
  const shop = pantry.shop ?? emptyFarmShop(gardenCropIds.length, recipes.length);
  let result: PantryProgress;
  if (item === "egg") {
    if (source !== "available" || farmShopEggsAvailable(shop, eggTotal) < 1) return pantry;
    result = { ...pantry, shop: { ...shop, soldEggs: shop.soldEggs + 1 } };
  } else {
    const crop = gardenCropIds.findIndex((c) => c === item);
    const recipe = recipes.findIndex((r) => r.id === item);
    if (crop >= 0) {
      if (source !== "available" || produceAvailable(pantry, garden, gardenCropIds[crop]!) < 1)
        return pantry;
      result = { ...pantry, shop: { ...shop, soldProduce: count(shop.soldProduce, crop, 1) } };
    } else if (recipe >= 0) {
      if (
        source === "cellar"
          ? pantry.storedPreserves[recipe]! < 1
          : preserveAvailable(pantry, recipes[recipe]!.id) < 1
      )
        return pantry;
      result = {
        ...pantry,
        storedPreserves:
          source === "cellar" ? count(pantry.storedPreserves, recipe, -1) : pantry.storedPreserves,
        shop: { ...shop, soldPreserves: count(shop.soldPreserves, recipe, 1) },
      };
    } else return pantry;
  }
  return Number.isSafeInteger(farmShopBalance(result.shop)) ? result : pantry;
}
const validCounts = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((n) => Number.isSafeInteger(n) && n >= 0);
export function decodePantry(
  value: unknown,
  garden: GardenSession | undefined,
  eggTotal = 0,
): PantryProgress | null {
  if (!value || typeof value !== "object") return null;
  const {
    consumed,
    storedProduce,
    produced,
    storedPreserves,
    shop: rawShop,
  } = value as Partial<PantryProgress>;
  const shop =
    rawShop === undefined
      ? undefined
      : decodeFarmShop(rawShop, gardenCropIds.length, recipes.length, eggTotal);
  if (rawShop !== undefined && !shop) return null;
  if (
    !validCounts(consumed, gardenCropIds.length) ||
    !validCounts(storedProduce, gardenCropIds.length) ||
    !validCounts(produced, recipes.length) ||
    !validCounts(storedPreserves, recipes.length)
  )
    return null;
  // Each recipe consumes one basket of its unique crop. Both the deposited
  // and crafted stock must be backed by validated lifetime harvest.
  if (
    !gardenCropIds.every(
      (crop, i) =>
        consumed[i] === produced[recipes.findIndex((r) => r.crop === crop)] &&
        consumed[i]! <= (garden?.harvest[i] ?? 0) &&
        storedProduce[i]! + (shop?.soldProduce[i] ?? 0) <= (garden?.harvest[i] ?? 0) - consumed[i]!,
    ) ||
    !produced.every((n, i) => storedPreserves[i]! + (shop?.soldPreserves[i] ?? 0) <= n)
  )
    return null;
  return {
    consumed: [...consumed],
    storedProduce: [...storedProduce],
    produced: [...produced],
    storedPreserves: [...storedPreserves],
    ...(shop ? { shop } : {}),
  };
}
