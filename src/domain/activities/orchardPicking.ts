import { gardenTasks, type GardenSession } from "./garden";
/** Only the actual current apple-harvest step is eligible, never a repeated
 * climb or an orchard visit during a different season. */
export function appleHarvestReady(garden: GardenSession | undefined | null) {
  return !!garden && gardenTasks(garden.season, 0)[garden.plots[0]!] === "harvest";
}

export type OrchardPickMode = "low" | "high" | "johan-help";
export type OrchardRemovedFruit = false | "low" | "high";
export function orchardPickMode(
  characterId: string | undefined,
  asksJohan = false,
): OrchardPickMode {
  return asksJohan && characterId === "jennie"
    ? "johan-help"
    : characterId === "johan"
      ? "high"
      : "low";
}
