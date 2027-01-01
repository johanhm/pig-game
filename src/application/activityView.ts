import { activityText, gardenText } from "../content/activities";
import type { ActivityState } from "../domain/activities";

export function getActivityView(state: ActivityState) {
  if (state.active === null) return null;
  if (state.active.id === "seasonal-garden")
    return {
      session: state.active,
      ...activityText[state.active.id],
      ...gardenText[state.active.season],
    };
  return { session: state.active, ...activityText[state.active.id] };
}
