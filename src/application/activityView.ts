import { activityText, gardenText, gardenCards, pantryCards } from "../content/activities";
import type { ActivityState } from "../domain/activities";

export function getActivityView(state: ActivityState) {
  if (state.active === null) return null;
  if (state.active.id === "seasonal-garden")
    return {
      session: state.active,
      ...activityText[state.active.id],
      ...gardenText[state.active.season],
      gardenCards: gardenCards(state.active),
    };
  if (state.active.id === "preserve-kitchen" || state.active.id === "root-cellar")
    return {
      session: state.active,
      ...activityText[state.active.id],
      pantryCards: pantryCards(state.progress.garden, state.progress.pantry),
    };
  return { session: state.active, ...activityText[state.active.id] };
}
