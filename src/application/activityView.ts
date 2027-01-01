import { activityText, gardenText, gardenCards } from "../content/activities";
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
  return { session: state.active, ...activityText[state.active.id] };
}
