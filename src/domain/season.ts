export type Season = "spring" | "summer" | "autumn" | "winter";
export const SEASON_SECONDS = 220;
const seasons: readonly Season[] = ["spring", "summer", "autumn", "winter"];
export function seasonAt(seconds: number): Season {
  const valid = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return seasons[Math.floor(valid / SEASON_SECONDS) % seasons.length];
}

export type DayPhase = "morning" | "day" | "evening" | "night";
/** Classifies the normalized sky phase; shares the world atmosphere clock. */
export function dayPhaseAt(phase: number): DayPhase {
  const normalized = Number.isFinite(phase) ? ((phase % 1) + 1) % 1 : 0;
  if (normalized < 0.2 || normalized >= 0.8) return "night";
  if (normalized < 0.35) return "morning";
  if (normalized < 0.67) return "day";
  return "evening";
}
