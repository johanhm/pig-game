import type { Vector3Like } from "../../../domain/model";
import type { AnimalRenderView, AnimalSpecies } from "../../../domain/world/animals";
/** Keep animal cues local to the visible world and avoid constant chatter. */
const audibleSpecies = new Set([
  "cow",
  "highland-cow",
  "sheep",
  "goat",
  "dog",
  "cat",
  "hen",
  "rooster",
  "horse",
  "duck",
  "goose",
  "magpie",
  "pig",
  "wild-boar",
]);
export function speciesHasCall(species: string): boolean {
  return audibleSpecies.has(species);
}
export function nearbyAnimalCall(
  views: readonly AnimalRenderView[],
  focus: Vector3Like,
  previous: AnimalSpecies | null,
): AnimalSpecies | null {
  const nearby = views
    .filter(
      (view) =>
        speciesHasCall(view.species) &&
        Math.hypot(
          view.position.x - focus.x,
          view.position.y - focus.y,
          view.position.z - focus.z,
        ) <= 11,
    )
    .sort(
      (a, b) =>
        Math.hypot(a.position.x - focus.x, a.position.y - focus.y, a.position.z - focus.z) -
        Math.hypot(b.position.x - focus.x, b.position.y - focus.y, b.position.z - focus.z),
    );
  return (nearby.find((item) => item.species !== previous) ?? nearby[0])?.species ?? null;
}
