import type { PlayerCharacterId } from "../domain/model";
import { publicAsset } from "./publicAsset";

/** A single base-aware art source for character selection, HUD and conversation. */
export function playerPortrait(characterId: PlayerCharacterId): string {
  return publicAsset(`/portraits/${characterId}-player.webp`);
}
