import { isProposalLocation, type ProposalLocation } from "./proposal";

/** Separate, optional Jennie quest. The food is a quest-only picnic basket,
 * never an inventory credit or a saleable recipe. */
export const picnicId = "home-picnic" as const;
export type PicnicAnswer = "join" | "later";
export interface PicnicProgress {
  readonly location: ProposalLocation | null;
  readonly juice: boolean;
  readonly pie: boolean;
  readonly invited: boolean;
  readonly answer: PicnicAnswer | null;
}
export interface PicnicSession {
  readonly id: typeof picnicId;
  readonly here: ProposalLocation;
  readonly atKitchen: boolean;
  readonly atOrchard: boolean;
}
export type PicnicAction =
  | { readonly kind: "choose-location"; readonly location: ProposalLocation }
  | { readonly kind: "prepare"; readonly item: "juice" | "pie" }
  | { readonly kind: "invite" }
  | { readonly kind: "answer"; readonly answer: PicnicAnswer };
export const emptyPicnic = (): PicnicProgress => ({
  location: null,
  juice: false,
  pie: false,
  invited: false,
  answer: null,
});
export function picnicReady(progress: PicnicProgress, session: PicnicSession) {
  return (
    progress.location === session.here &&
    (session.here === "tulip" || session.atOrchard) &&
    progress.juice &&
    progress.pie
  );
}
export function reducePicnic(
  progress: PicnicProgress,
  session: PicnicSession,
  action: PicnicAction,
): PicnicProgress {
  if (progress.answer !== null) return progress;
  if (action.kind === "answer")
    return progress.invited &&
      progress.location === session.here &&
      (session.here === "tulip" || session.atOrchard) &&
      (action.answer === "join" || action.answer === "later")
      ? { ...progress, answer: action.answer }
      : progress;
  if (progress.invited) return progress;
  switch (action.kind) {
    case "choose-location":
      return isProposalLocation(action.location) && progress.location !== action.location
        ? { ...progress, location: action.location }
        : progress;
    case "prepare":
      return session.here === "home" &&
        session.atKitchen &&
        (action.item === "juice" || action.item === "pie") &&
        !progress[action.item]
        ? { ...progress, [action.item]: true }
        : progress;
    case "invite":
      return picnicReady(progress, session) ? { ...progress, invited: true } : progress;
  }
}
export function decodePicnic(value: unknown): PicnicProgress | null {
  if (!value || typeof value !== "object") return null;
  const { location, juice, pie, invited, answer } = value as Partial<PicnicProgress>;
  if (
    (location !== null && !isProposalLocation(location)) ||
    typeof juice !== "boolean" ||
    typeof pie !== "boolean" ||
    typeof invited !== "boolean" ||
    (answer !== null && answer !== "join" && answer !== "later") ||
    (invited && (!location || !juice || !pie)) ||
    (!invited && answer !== null)
  )
    return null;
  return { location, juice, pie, invited, answer };
}
