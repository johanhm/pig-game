export type DetectiveStageId =
  "solglantan" | "kvallsviken" | "granbacka" | "pig-why" | "gold" | "tulip";
export interface DetectiveProgress {
  completedStageIds: DetectiveStageId[];
  evidenceIds: string[];
  attempts: number;
}
export interface DeductionAnswer {
  questionId: string;
  optionId: string;
  evidenceIds: readonly string[];
}
export interface DeductionSubmission {
  stageId: DetectiveStageId;
  answers: readonly DeductionAnswer[];
}
export type DeductionFailure =
  "inactive" | "incomplete" | "wrong-answer" | "missing-proof" | "uncollected";
export interface DeductionIssue {
  questionId: string;
  kind: DeductionFailure;
  feedback: string;
}
