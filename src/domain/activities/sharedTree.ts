import type { ProposalLocation } from "./proposal";
/** Optional commemorative tree activity, not a terrain mutation or a real-world promise. */
export const sharedTreeId = "shared-apple-tree" as const;
export type SharedTreeStage = 0 | 1 | 2 | 3;
export interface SharedTreeProgress {
  readonly stage: SharedTreeStage;
}
export interface SharedTreeSession {
  readonly id: typeof sharedTreeId;
  readonly here: ProposalLocation;
  readonly atOrchard: boolean;
}
export type SharedTreeAction = "dig" | "plant" | "water";
const steps = ["dig", "plant", "water"] as const;
export const emptySharedTree = (): SharedTreeProgress => ({ stage: 0 });
export function advanceSharedTree(
  progress: SharedTreeProgress,
  session: SharedTreeSession,
  action: SharedTreeAction,
): SharedTreeProgress {
  if (
    session.here !== "home" ||
    !session.atOrchard ||
    progress.stage === 3 ||
    steps[progress.stage] !== action
  )
    return progress;
  const stage = progress.stage === 0 ? 1 : progress.stage === 1 ? 2 : 3;
  return { stage };
}
export function decodeSharedTree(value: unknown): SharedTreeProgress | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("stage" in value) ||
    (value.stage !== 0 && value.stage !== 1 && value.stage !== 2 && value.stage !== 3)
  )
    return null;
  return { stage: value.stage };
}
