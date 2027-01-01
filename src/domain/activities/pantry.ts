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
/** Cumulative harvest remains intact for garden milestones; allocated baskets
 * are counted separately so a recipe or cellar deposit cannot create stock. */
export interface PantryProgress {
  readonly consumed: readonly number[];
  readonly storedProduce: readonly number[];
  readonly produced: readonly number[];
  readonly storedPreserves: readonly number[];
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
    : Math.max(0, (garden?.harvest[i] ?? 0) - pantry.consumed[i]! - pantry.storedProduce[i]!);
}
export function preserveAvailable(pantry: PantryProgress, recipe: RecipeId) {
  const i = recipes.findIndex((r) => r.id === recipe);
  return i < 0 ? 0 : pantry.produced[i]! - pantry.storedPreserves[i]!;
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
const validCounts = (value: unknown, length: number): value is number[] =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((n) => Number.isSafeInteger(n) && n >= 0);
export function decodePantry(
  value: unknown,
  garden: GardenSession | undefined,
): PantryProgress | null {
  if (!value || typeof value !== "object") return null;
  const { consumed, storedProduce, produced, storedPreserves } = value as Partial<PantryProgress>;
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
        storedProduce[i]! <= (garden?.harvest[i] ?? 0) - consumed[i]!,
    ) ||
    !produced.every((n, i) => storedPreserves[i]! <= n)
  )
    return null;
  return {
    consumed: [...consumed],
    storedProduce: [...storedProduce],
    produced: [...produced],
    storedPreserves: [...storedPreserves],
  };
}
