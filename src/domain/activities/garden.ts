import type { Season } from "../season";
export const gardenId = "seasonal-garden" as const;
export const gardenCropIds = [
  "apple",
  "pear",
  "cherry",
  "strawberry",
  "wild-strawberry",
  "tomato",
  "cucumber",
  "carrot",
  "pea",
] as const;
export type GardenCrop = (typeof gardenCropIds)[number];
export const gardenPlots = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
export type GardenPlotIndex = (typeof gardenPlots)[number];
export type GardenTask =
  "plant" | "mulch" | "water" | "prune" | "stake" | "harvest" | "clear" | "snow";
export interface GardenSession {
  readonly id: typeof gardenId;
  readonly season: Season;
  readonly plots: readonly number[];
  /** Lifetime harvest per crop, in baskets. */
  readonly harvest: readonly number[];
}
const orchard: readonly GardenPlotIndex[] = [0, 1, 2];
const berries: readonly GardenPlotIndex[] = [3, 4];
export function gardenTasks(season: Season, plot: GardenPlotIndex): readonly GardenTask[] {
  switch (season) {
    case "spring":
      return orchard.includes(plot)
        ? ["prune", "mulch"]
        : berries.includes(plot)
          ? ["mulch", "water"]
          : ["plant", "water"];
    case "summer":
      return plot === 0 || plot === 1 || plot === 7
        ? ["water", "mulch"]
        : plot === 5 || plot === 6 || plot === 8
          ? ["stake", "water", "harvest"]
          : ["water", "harvest"];
    case "autumn":
      return plot === 0 || plot === 1 || plot === 7 ? ["harvest", "clear"] : ["clear"];
    case "winter":
      return orchard.includes(plot) ? ["mulch"] : ["snow"];
  }
}
export function openGarden(season: Season, previous?: GardenSession | null): GardenSession {
  if (previous?.season === season) return previous;
  return {
    id: gardenId,
    season,
    plots: gardenPlots.map(() => 0),
    harvest: previous?.harvest ?? gardenPlots.map(() => 0),
  };
}
export function gardenPlotDone(session: GardenSession, plot: GardenPlotIndex): boolean {
  return session.plots[plot] === gardenTasks(session.season, plot).length;
}
export function gardenHarvested(session: GardenSession, plot: GardenPlotIndex): boolean {
  const index = gardenTasks(session.season, plot).indexOf("harvest");
  return index !== -1 && session.plots[plot]! > index;
}
export function gardenComplete(session: GardenSession): boolean {
  return gardenPlots.every((plot) => gardenPlotDone(session, plot));
}
export function tendGarden(session: GardenSession, plot: GardenPlotIndex): GardenSession {
  if (!gardenPlots.includes(plot) || gardenPlotDone(session, plot)) return session;
  const harvesting = gardenTasks(session.season, plot)[session.plots[plot]!] === "harvest";
  return {
    ...session,
    plots: session.plots.map((stage, index) => (index === plot ? stage + 1 : stage)),
    harvest: harvesting
      ? session.harvest.map((count, index) =>
          index === plot ? Math.min(Number.MAX_SAFE_INTEGER, count + 1) : count,
        )
      : session.harvest,
  };
}
export function decodeGarden(value: unknown): GardenSession | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("id" in value) ||
    value.id !== gardenId ||
    !("season" in value) ||
    !("plots" in value) ||
    !("harvest" in value)
  )
    return null;
  const season = value.season;
  if (season !== "spring" && season !== "summer" && season !== "autumn" && season !== "winter")
    return null;
  const { plots, harvest } = value;
  if (
    !Array.isArray(plots) ||
    !Array.isArray(harvest) ||
    plots.length !== gardenPlots.length ||
    harvest.length !== gardenPlots.length
  )
    return null;
  if (
    !gardenPlots.every(
      (plot) =>
        Number.isInteger(plots[plot]) &&
        plots[plot] >= 0 &&
        plots[plot] <= gardenTasks(season, plot).length &&
        Number.isSafeInteger(harvest[plot]) &&
        harvest[plot] >= 0,
    )
  )
    return null;
  return { id: gardenId, season, plots: [...plots], harvest: [...harvest] };
}
