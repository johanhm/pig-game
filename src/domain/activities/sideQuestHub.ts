import { proposalId, type ProposalLocation, type ProposalRole } from "./proposal";
import { picnicId } from "./picnic";
import { sharedTreeId } from "./sharedTree";

export const sideQuestHubId = "home-side-quests" as const;
export type HomeQuestId = typeof proposalId | typeof picnicId | typeof sharedTreeId;
export interface HomeQuestContext {
  readonly here: ProposalLocation;
  readonly atKitchen: boolean;
  readonly atOrchard: boolean;
}
export interface SideQuestHubSession extends HomeQuestContext {
  readonly id: typeof sideQuestHubId;
  readonly role: ProposalRole;
}
export function isHomeSideQuest(id: unknown): id is HomeQuestId | typeof sideQuestHubId {
  return id === sideQuestHubId || id === proposalId || id === picnicId || id === sharedTreeId;
}
