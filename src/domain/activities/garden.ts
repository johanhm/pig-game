import type { Season } from "../season";
export const gardenId = "seasonal-garden" as const;
export type GardenPlotIndex = 0 | 1 | 2 | 3;
export const gardenPlots = [0, 1, 2, 3] as const;
export interface GardenSession {
  readonly id: typeof gardenId;
  readonly season: Season;
  readonly plots: readonly number[];
}
export function openGarden(season: Season): GardenSession {
  return { id: gardenId, season, plots: [0, 0, 0, 0] };
}
export function gardenSteps(season: Season): number {
  return season === "summer" || season === "autumn" ? 2 : 1;
}
export function gardenComplete(session: GardenSession): boolean {
  return session.plots.every((stage) => stage === gardenSteps(session.season));
}
export function tendGarden(session: GardenSession, plot: GardenPlotIndex): GardenSession {
  if (!gardenPlots.includes(plot) || session.plots[plot]! >= gardenSteps(session.season))
    return session;
  return {
    ...session,
    plots: session.plots.map((stage, index) => (index === plot ? stage + 1 : stage)),
  };
}
