import { validWorldClock, MAX_WORLD_CLOCK_SECONDS } from "../domain/season";
type ClockStorage = Pick<Storage, "getItem" | "setItem">;
export const worldClockStorageKey = (identity: string | null): string | null =>
  identity && identity.length <= 160 && /^[a-zA-Z0-9._:-]+$/.test(identity)
    ? `find-the-onki-world-clock-v1:${encodeURIComponent(identity)}`
    : null;
export function loadWorldClock(identity: string | null, storage?: ClockStorage): number {
  try {
    const key = worldClockStorageKey(identity);
    return key
      ? validWorldClock(JSON.parse((storage ?? window.localStorage).getItem(key) ?? "0"))
      : 0;
  } catch {
    return 0;
  }
}
export function saveWorldClock(
  identity: string | null,
  seconds: number,
  storage?: ClockStorage,
): boolean {
  try {
    const key = worldClockStorageKey(identity);
    if (!key || !Number.isFinite(seconds) || seconds < 0 || seconds > MAX_WORLD_CLOCK_SECONDS)
      return false;
    (storage ?? window.localStorage).setItem(key, JSON.stringify(seconds));
    return true;
  } catch {
    return false;
  }
}
