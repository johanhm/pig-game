/** A read-only view over the adventure's real activity progress. It contains
 * no invented event timestamps, durable counters, or independent save state. */
export interface FarmDiaryCropRow {
  readonly name: string;
  readonly icon: string;
  readonly done: readonly string[];
  readonly next: string | null;
  readonly remaining: number;
}
export interface FarmDiaryStockRow {
  readonly name: string;
  readonly icon: string;
  /** A localized quantity including singular/plural unit. */
  readonly quantity: string;
}
export interface FarmDiaryCareRow {
  readonly label: string;
  readonly done: boolean;
  readonly waitForEvening?: boolean;
}
export interface FarmDiaryView {
  readonly farmName: string;
  readonly season: string;
  readonly day: number;
  readonly crops: readonly FarmDiaryCropRow[];
  readonly completedCrops: number;
  readonly harvest: readonly FarmDiaryStockRow[];
  readonly prepared: readonly FarmDiaryStockRow[];
  readonly pantry: readonly FarmDiaryStockRow[];
  readonly cellar: readonly FarmDiaryStockRow[];
  readonly recipesAvailable: readonly FarmDiaryStockRow[];
  readonly coins: number;
  readonly sales: readonly FarmDiaryStockRow[];
  readonly careTasks: readonly FarmDiaryCareRow[];
  readonly careTotals: readonly FarmDiaryStockRow[];
}
