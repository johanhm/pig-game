/** Farm-only fictional currency. Fixed prices make the conserved lifetime
 * sale ledger independently verifiable on every old/new save load. */
export const farmShopId = "farm-shop" as const;
export const farmShopPrices = { produce: 3, preserve: 6, egg: 2 } as const;
export type FarmShopSource = "available" | "cellar";
export interface FarmShopProgress {
  readonly schemaVersion: 1;
  readonly soldProduce: readonly number[];
  readonly soldPreserves: readonly number[];
  readonly soldEggs: number;
}
export function emptyFarmShop(crops: number, recipes: number): FarmShopProgress {
  return {
    schemaVersion: 1,
    soldProduce: Array(crops).fill(0),
    soldPreserves: Array(recipes).fill(0),
    soldEggs: 0,
  };
}
export function farmShopBalance(shop?: FarmShopProgress): number {
  return shop
    ? shop.soldProduce.reduce((n, count) => n + count * farmShopPrices.produce, 0) +
        shop.soldPreserves.reduce((n, count) => n + count * farmShopPrices.preserve, 0) +
        shop.soldEggs * farmShopPrices.egg
    : 0;
}
export function farmShopEggsAvailable(shop: FarmShopProgress | undefined, eggTotal: number) {
  return Number.isSafeInteger(eggTotal) && eggTotal >= 0
    ? Math.max(0, eggTotal - (shop?.soldEggs ?? 0))
    : 0;
}
export function decodeFarmShop(
  value: unknown,
  crops: number,
  recipes: number,
  eggTotal: number,
): FarmShopProgress | null {
  if (!value || typeof value !== "object") return null;
  const s = value as Partial<FarmShopProgress>;
  const counts = (v: unknown, n: number): v is number[] =>
    Array.isArray(v) && v.length === n && v.every((x) => Number.isSafeInteger(x) && x >= 0);
  if (
    s.schemaVersion !== 1 ||
    !counts(s.soldProduce, crops) ||
    !counts(s.soldPreserves, recipes) ||
    !Number.isSafeInteger(s.soldEggs) ||
    s.soldEggs! < 0 ||
    !Number.isSafeInteger(eggTotal) ||
    s.soldEggs! > eggTotal
  )
    return null;
  const result: FarmShopProgress = {
    schemaVersion: 1,
    soldProduce: [...s.soldProduce],
    soldPreserves: [...s.soldPreserves],
    soldEggs: s.soldEggs!,
  };
  return Number.isSafeInteger(farmShopBalance(result)) ? result : null;
}
