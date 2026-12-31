import { activityText } from "../content/activities";
import type { ActivityState } from "../domain/activities";

export function getActivityView(state: ActivityState) {
  if (state.active === null) return null;
  return { session: state.active, ...activityText[state.active.id] };
}
