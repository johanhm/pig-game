import { canDoFarmChores } from "./farmRoles";
import type { FarmhouseZone } from "./world/farmhouse";
import type { PlayerOutfit, Screen, WardrobeMode } from "./model";

export function canChangeOutfit(characterId: unknown): characterId is "johan" | "jennie" {
  return canDoFarmChores(characterId);
}
export function normalizeWardrobeMode(value: unknown, characterId?: unknown): WardrobeMode {
  if (value === "spa" && characterId === "jennie") return "spa";
  return value === "work" || value === "indoor" || value === "kitchen" || value === "pajamas"
    ? value
    : "auto";
}
/** Canonical indoor scene, actual farmhouse floor zones and household drawer
 * activity determine context. Farm and exterior world remain work clothes.
 * Explicit manual mode stays selected. */
export function resolvePlayerOutfit(
  character: unknown,
  mode: unknown,
  screen: Screen,
  activityId?: string | null,
  eveningOrNight = false,
  room?: FarmhouseZone,
): PlayerOutfit | undefined {
  if (!canChangeOutfit(character)) return undefined;
  const selection = normalizeWardrobeMode(mode, character);
  if (selection !== "auto") return selection;
  if (activityId === "squeaky-drawer" || room === "kitchen") return "kitchen";
  if (screen === "toilet" || room === "indoor") return eveningOrNight ? "pajamas" : "indoor";
  return "work";
}
