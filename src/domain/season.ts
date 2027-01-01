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
  const wrapped = Number.isFinite(phase) ? phase % 1 : 0;
  const normalized = wrapped < 0 ? wrapped + 1 : wrapped;
  if (normalized < 0.2 || normalized >= 0.8) return "night";
  if (normalized < 0.35) return "morning";
  if (normalized < 0.67) return "day";
  return "evening";
}

export const GAME_DAY_SECONDS = 180;
export const WORLD_CLOCK_START_PHASE = 0.3;
export const MAX_WORLD_CLOCK_SECONDS = 1_000_000_000;
export function validWorldClock(seconds: unknown): number {
  return typeof seconds === "number" &&
    Number.isFinite(seconds) &&
    seconds >= 0 &&
    seconds <= MAX_WORLD_CLOCK_SECONDS
    ? seconds
    : 0;
}
export function worldClockPhase(seconds: number): number {
  const phase = validWorldClock(seconds) / GAME_DAY_SECONDS + WORLD_CLOCK_START_PHASE;
  return (Math.round((phase - Math.floor(phase)) * 1e9) / 1e9) % 1;
}
export function clockDayPhase(seconds: number): DayPhase {
  return dayPhaseAt(worldClockPhase(seconds));
}
/** The farm day changes at dawn (phase 0.2), not at midnight. */
export function gameDayAt(seconds: number): number {
  return (
    1 +
    Math.floor(
      (validWorldClock(seconds) + GAME_DAY_SECONDS * (WORLD_CLOCK_START_PHASE - 0.2)) /
        GAME_DAY_SECONDS +
        1e-10,
    )
  );
}
export function nextMorning(seconds: number): number | null {
  const valid = validWorldClock(seconds),
    dayPhase = clockDayPhase(valid);
  if (dayPhase !== "evening" && dayPhase !== "night") return null;
  const next = (Math.floor(valid / GAME_DAY_SECONDS) + 1) * GAME_DAY_SECONDS;
  return next <= MAX_WORLD_CLOCK_SECONDS ? next : null;
}
