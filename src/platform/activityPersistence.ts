import { decodeActivityProgress, type ActivityProgress } from "../domain/activities";
export const ACTIVITY_STORAGE_KEY = "find-the-onki-optional-activities-v1";
type ActivityStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** Exact opaque game identity is part of the key; never import unscoped prototype progress. */
export function activityStorageKey(gameIdentity: string | null): string | null {
  return typeof gameIdentity === "string" &&
    gameIdentity.length > 0 &&
    gameIdentity.length <= 160 &&
    /^[a-zA-Z0-9._:-]+$/.test(gameIdentity)
    ? `${ACTIVITY_STORAGE_KEY}:${encodeURIComponent(gameIdentity)}`
    : null;
}
export function loadActivityProgress(
  gameIdentity: string | null,
  storage?: ActivityStorage,
): ActivityProgress {
  try {
    const key = activityStorageKey(gameIdentity);
    if (!key) return { schemaVersion: 1, completed: [] };
    const source = storage ?? window.localStorage;
    const raw = source.getItem(key);
    return raw === null
      ? { schemaVersion: 1, completed: [] }
      : (decodeActivityProgress(JSON.parse(raw)) ?? { schemaVersion: 1, completed: [] });
  } catch {
    return { schemaVersion: 1, completed: [] };
  }
}
export function saveActivityProgress(
  gameIdentity: string | null,
  progress: ActivityProgress,
  storage?: ActivityStorage,
): boolean {
  try {
    const key = activityStorageKey(gameIdentity),
      valid = decodeActivityProgress(progress);
    if (!key || !valid) return false;
    const source = storage ?? window.localStorage;
    source.setItem(key, JSON.stringify(valid));
    return true;
  } catch {
    return false;
  }
}
export function clearActivityProgress(
  gameIdentity: string | null,
  storage?: ActivityStorage,
): boolean {
  try {
    const key = activityStorageKey(gameIdentity);
    if (!key) return false;
    (storage ?? window.localStorage).removeItem(key);
    return true;
  } catch {
    return false;
  }
}
