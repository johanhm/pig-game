/** A voluntary fictional side quest, scoped to the current adventure only. */
export const proposalId = "home-proposal" as const;
export type ProposalRole = "johan" | "jennie";
export type ProposalLocation = "home" | "tulip";
export type ProposalAnswer = "yes" | "not-now" | "no";
export interface ProposalProgress {
  readonly role: ProposalRole;
  readonly location: ProposalLocation | null;
  readonly flowers: boolean;
  readonly ring: boolean;
  readonly walk: boolean;
  readonly asked: boolean;
  readonly answer: ProposalAnswer | null;
}
export interface ProposalSession {
  readonly id: typeof proposalId;
  readonly role: ProposalRole;
  readonly here: ProposalLocation;
  readonly atOrchard: boolean;
}
export type ProposalAction =
  | { readonly kind: "choose-location"; readonly location: ProposalLocation }
  | { readonly kind: "prepare"; readonly item: "flowers" | "ring" }
  | { readonly kind: "walk" }
  | { readonly kind: "ask" }
  | { readonly kind: "answer"; readonly answer: ProposalAnswer };
export function isProposalRole(role: unknown): role is ProposalRole {
  return role === "johan" || role === "jennie";
}
export function isProposalLocation(value: unknown): value is ProposalLocation {
  return value === "home" || value === "tulip";
}
function isProposalAnswer(value: unknown): value is ProposalAnswer {
  return value === "yes" || value === "not-now" || value === "no";
}
export function emptyProposal(role: ProposalRole): ProposalProgress {
  return {
    role,
    location: null,
    flowers: false,
    ring: false,
    walk: false,
    asked: false,
    answer: null,
  };
}
export function proposalReady(progress: ProposalProgress, session: ProposalSession) {
  return (
    !!progress.location &&
    progress.location === session.here &&
    (session.here === "tulip" || session.atOrchard) &&
    (progress.role === "johan" ? progress.flowers && progress.ring : progress.walk)
  );
}
export function reduceProposal(
  progress: ProposalProgress,
  session: ProposalSession,
  action: ProposalAction,
): ProposalProgress {
  if (progress.role !== session.role || progress.answer !== null) return progress;
  if (action.kind === "answer")
    return progress.asked &&
      progress.location === session.here &&
      (session.here === "tulip" || session.atOrchard) &&
      isProposalAnswer(action.answer)
      ? { ...progress, answer: action.answer }
      : progress;
  if (progress.asked) return progress;
  switch (action.kind) {
    case "choose-location":
      return isProposalLocation(action.location) && progress.location !== action.location
        ? { ...progress, location: action.location }
        : progress;
    case "prepare":
      return progress.role === "johan" &&
        (action.item === "flowers" || action.item === "ring") &&
        !progress[action.item]
        ? { ...progress, [action.item]: true }
        : progress;
    case "walk":
      return progress.role === "jennie" && !progress.walk ? { ...progress, walk: true } : progress;
    case "ask":
      return proposalReady(progress, session) ? { ...progress, asked: true } : progress;
  }
}
export function decodeProposal(value: unknown): ProposalProgress | null {
  if (!value || typeof value !== "object") return null;
  const { role, location, flowers, ring, walk, asked, answer } = value as Partial<ProposalProgress>;
  if (
    !isProposalRole(role) ||
    (location !== null && !isProposalLocation(location)) ||
    typeof flowers !== "boolean" ||
    typeof ring !== "boolean" ||
    typeof walk !== "boolean" ||
    typeof asked !== "boolean" ||
    (answer !== null && !isProposalAnswer(answer)) ||
    (role === "johan" && walk) ||
    (role === "jennie" && (flowers || ring)) ||
    (asked && (!location || (role === "johan" ? !flowers || !ring : !walk))) ||
    (!asked && answer !== null)
  )
    return null;
  return { role, location, flowers, ring, walk, asked, answer };
}
