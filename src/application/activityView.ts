import { mushroomId, mushroomPatch } from "../domain/activities/mushrooms";
import { sideQuestHubId } from "../domain/activities/sideQuestHub";
import { proposalId, emptyProposal } from "../domain/activities/proposal";
import { picnicId, emptyPicnic } from "../domain/activities/picnic";
import { sharedTreeId, emptySharedTree } from "../domain/activities/sharedTree";
import {
  activityText,
  gardenText,
  gardenCards,
  pantryCards,
  shopCards,
} from "../content/activities";
import { careId, emptyAnimalCare } from "../domain/activities/animalCare";
import type { ActivityState } from "../domain/activities";

export function getActivityView(state: ActivityState) {
  if (state.active === null) return null;
  const mushrooms = mushroomPatch(state.progress.care?.day ?? 1, state.progress.mushrooms);
  if (state.active.id === mushroomId)
    return { session: state.active, ...activityText[mushroomId], mushrooms };
  if (state.active.id === sideQuestHubId)
    return {
      session: state.active,
      ...activityText[sideQuestHubId],
      proposal: state.progress.proposal,
      picnic: state.progress.picnic,
      sharedTree: state.progress.sharedTree,
    };
  if (state.active.id === proposalId)
    return {
      session: state.active,
      ...activityText[proposalId],
      proposal: state.progress.proposal ?? emptyProposal(state.active.role),
    };
  if (state.active.id === picnicId)
    return {
      session: state.active,
      ...activityText[picnicId],
      picnic: state.progress.picnic ?? emptyPicnic(),
    };
  if (state.active.id === sharedTreeId)
    return {
      session: state.active,
      ...activityText[sharedTreeId],
      sharedTree: state.progress.sharedTree ?? emptySharedTree(),
    };
  if (state.active.id === careId)
    return {
      session: state.active,
      ...activityText[careId],
      care: state.progress.care ?? emptyAnimalCare(),
    };
  if (state.active.id === "seasonal-garden")
    return {
      session: state.active,
      ...activityText[state.active.id],
      ...gardenText[state.active.season],
      gardenCards: gardenCards(state.active),
    };
  if (state.active.id === "farm-shop")
    return {
      session: state.active,
      ...activityText[state.active.id],
      shopCards: shopCards(
        state.progress.garden,
        state.progress.pantry,
        state.progress.care?.totals.eggs ?? 0,
      ),
    };
  if (state.active.id === "preserve-kitchen" || state.active.id === "root-cellar")
    return {
      session: state.active,
      ...activityText[state.active.id],
      pantryCards: pantryCards(state.progress.garden, state.progress.pantry),
      mushrooms,
    };
  return { session: state.active, ...activityText[state.active.id] };
}
