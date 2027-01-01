/** Only the two residents own the optional farm-life activities. Every
 * playable character remains eligible for the main detective campaign. */
export function canDoFarmChores(characterId: unknown): characterId is "johan" | "jennie" {
  return characterId === "johan" || characterId === "jennie";
}
