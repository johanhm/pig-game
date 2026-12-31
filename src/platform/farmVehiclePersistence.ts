import type { Vector3Like } from "../domain/model";
import {
  decodeFarmVehicleSession,
  exitFarmVehicle,
  type FarmVehicleSession,
  type FarmVehicleSite,
} from "../domain/farmActivity/worldSession";
export const FARM_VEHICLE_SAVE_KEY = "find-the-onki-farm-vehicle-v1";
export interface FarmVehicleStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}
export interface FarmVehicleRecovery {
  readonly session: FarmVehicleSession;
  readonly wasOccupied: boolean;
  readonly playerRecoveryPosition: Vector3Like | null;
}
function browserStorage(): FarmVehicleStorage | undefined {
  try {
    return typeof window !== "undefined" ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
const identityValid = (identity: string) =>
  typeof identity === "string" && identity.length > 0 && identity.length <= 128;
const record = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
/** The optional activity has its own versioned storage key. The integrating App
 * must supply a matching active-game identity and clear it on new game/restart. */
export function loadFarmVehicleSession(
  site: FarmVehicleSite,
  gameIdentity: string,
  storage: FarmVehicleStorage | undefined = browserStorage(),
): FarmVehicleRecovery | null {
  if (!storage || !identityValid(gameIdentity)) return null;
  try {
    const text = storage.getItem(FARM_VEHICLE_SAVE_KEY);
    if (!text) return null;
    const parsed = record(JSON.parse(text));
    if (!parsed || parsed.version !== 1 || parsed.gameIdentity !== gameIdentity) return null;
    const raw = record(parsed.session);
    if (
      !raw ||
      typeof raw.occupied !== "boolean" ||
      typeof raw.speed !== "number" ||
      !Number.isFinite(raw.speed)
    )
      return null;
    const session = decodeFarmVehicleSession(raw, site);
    if (!session) return null;
    const wasOccupied = raw.occupied;
    const safe = wasOccupied
      ? (exitFarmVehicle(site, { ...session, occupied: true, speed: 0 })?.position ?? null)
      : null;
    return { session, wasOccupied, playerRecoveryPosition: safe };
  } catch {
    return null;
  }
}
export function saveFarmVehicleSession(
  site: FarmVehicleSite,
  gameIdentity: string,
  snapshot: FarmVehicleSession,
  storage: FarmVehicleStorage | undefined = browserStorage(),
): boolean {
  if (
    !storage ||
    !identityValid(gameIdentity) ||
    typeof snapshot.occupied !== "boolean" ||
    !Number.isFinite(snapshot.speed)
  )
    return false;
  const session = decodeFarmVehicleSession(snapshot, site);
  if (!session) return false;
  try {
    // Retain only validated canonical data, with an explicit occupancy witness.
    // Never restore actual speed or continue an in-progress race across reload.
    storage.setItem(
      FARM_VEHICLE_SAVE_KEY,
      JSON.stringify({
        version: 1,
        gameIdentity,
        session: { ...session, occupied: snapshot.occupied, speed: 0 },
      }),
    );
    return true;
  } catch {
    return false;
  }
}
export function clearFarmVehicleSession(
  storage: FarmVehicleStorage | undefined = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.removeItem(FARM_VEHICLE_SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
