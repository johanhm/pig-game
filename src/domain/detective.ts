import type {
  DetectiveStageId,
  DetectiveProgress,
  DeductionSubmission,
  DeductionIssue,
} from "./detectiveState";
export type {
  DetectiveStageId,
  DetectiveProgress,
  DeductionAnswer,
  DeductionSubmission,
  DeductionFailure,
  DeductionIssue,
} from "./detectiveState";
import type { SceneId } from "./model";

export type EvidenceKind = "physical" | "witness" | "document" | "observation";
export type CampaignCaseId = "missing-onki" | "golden-snout" | "tulip-secret";

/** Discovery law: only the correct source, in the active investigation, can reveal a card. */
export type EvidenceDiscovery =
  | { kind: "inspect"; sceneId: SceneId; targetId: string; location: string }
  | { kind: "interview"; sceneId: SceneId; npcId: string; location: string }
  | { kind: "reveal"; stageId: DetectiveStageId; location: string };

export interface EvidenceCard {
  id: string;
  stageId: DetectiveStageId;
  kind: EvidenceKind;
  title: string;
  text: string;
  /** Separate observations from the same origin do not make independent witnesses. */
  sourceGroup: string;
  time?: string;
  discovery: EvidenceDiscovery;
  /** Optional explanatory follow-up, only if the player already found every named card. */
  requires?: readonly string[];
}

export interface DeductionOption {
  id: string;
  label: string;
}
export interface DeductionQuestion {
  id: string;
  prompt: string;
  options: readonly DeductionOption[];
  answerId: string;
  /** Each alternative is a complete minimal proof. All listed cards are required. */
  proofSets: readonly (readonly string[])[];
  hint: readonly [string, string, string];
  wrongFeedback: string;
  missingFeedback: string;
}

export interface StoryInterview {
  id: string;
  stageId: DetectiveStageId;
  sceneId: SceneId;
  npcId: string;
  speaker: string;
  prompt: string;
  text: string;
  evidenceIds: readonly string[];
  requires?: readonly string[];
}

export interface DetectiveStage {
  id: DetectiveStageId;
  caseId: CampaignCaseId;
  name: string;
  intro: string;
  objective: string;
  sceneIds: readonly SceneId[];
  questions: readonly DeductionQuestion[];
  reveal: string;
  timeline: readonly { time: string; text: string }[];
}

export interface CampaignDefinition {
  stages: readonly DetectiveStage[];
  evidence: readonly EvidenceCard[];
  interviews: readonly StoryInterview[];
}

export type DeductionResult =
  | {
      accepted: true;
      progress: DetectiveProgress;
      reveal: string;
      completedStageId: DetectiveStageId;
    }
  | { accepted: false; progress: DetectiveProgress; issues: readonly DeductionIssue[] };

export const createDetectiveProgress = (): DetectiveProgress => ({
  completedStageIds: [],
  evidenceIds: [],
  attempts: 0,
});

export function getActiveStage(
  def: CampaignDefinition,
  progress: DetectiveProgress,
): DetectiveStage | null {
  return def.stages.find((stage) => !progress.completedStageIds.includes(stage.id)) ?? null;
}

function containsAll(found: readonly string[], needed: readonly string[]): boolean {
  return needed.every((id) => found.includes(id));
}

export function getAvailableEvidence(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  sceneId: SceneId,
): EvidenceCard[] {
  const activeStage = getActiveStage(def, progress);
  return def.evidence.filter(
    (card) =>
      card.stageId === activeStage?.id &&
      card.discovery.kind !== "reveal" &&
      card.discovery.sceneId === sceneId &&
      containsAll(progress.evidenceIds, card.requires ?? []),
  );
}

export function getAvailableInterviews(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  sceneId: SceneId,
  npcId: string,
): StoryInterview[] {
  const activeStage = getActiveStage(def, progress);
  return def.interviews.filter(
    (interview) =>
      interview.stageId === activeStage?.id &&
      interview.sceneId === sceneId &&
      interview.npcId === npcId &&
      containsAll(progress.evidenceIds, interview.requires ?? []),
  );
}

function grant(progress: DetectiveProgress, ids: readonly string[]): DetectiveProgress {
  return { ...progress, evidenceIds: [...new Set([...progress.evidenceIds, ...ids])] };
}

/** Inspecting a clue in the correct scene. Derived actions must also be authorized by the world interaction adapter. */
export function inspectEvidence(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  sceneId: SceneId,
  targetId: string,
): DetectiveProgress {
  const found = getAvailableEvidence(def, progress, sceneId).filter(
    (card) => card.discovery.kind === "inspect" && card.discovery.targetId === targetId,
  );
  return found.length === 0
    ? progress
    : grant(
        progress,
        found.map((card) => card.id),
      );
}

/** Interviews reveal only the authored observations for that selected conversation. */
export function interviewEvidence(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  sceneId: SceneId,
  npcId: string,
  interviewId: string,
): DetectiveProgress {
  const interview = getAvailableInterviews(def, progress, sceneId, npcId).find(
    (entry) => entry.id === interviewId,
  );
  if (!interview) return progress;
  const ids = getAvailableEvidence(def, progress, sceneId)
    .filter(
      (card) =>
        interview.evidenceIds.includes(card.id) &&
        card.discovery.kind === "interview" &&
        card.discovery.npcId === npcId,
    )
    .map((card) => card.id);
  return ids.length === 0 ? progress : grant(progress, ids);
}

/** Public notebook projection deliberately excludes secret answers, proof sets, and unrevealed events. */
export function getNotebook(def: CampaignDefinition, progress: DetectiveProgress) {
  const stage = getActiveStage(def, progress);
  return {
    stage: stage
      ? {
          id: stage.id,
          caseId: stage.caseId,
          name: stage.name,
          intro: stage.intro,
          objective: stage.objective,
          questions: stage.questions.map(({ id, prompt, options }) => ({ id, prompt, options })),
        }
      : null,
    evidence: def.evidence
      .filter((card) => progress.evidenceIds.includes(card.id))
      .map(({ id, title, text, kind, time, discovery }) => ({
        id,
        title,
        text,
        kind,
        time,
        location: discovery.location,
      })),
    completedStageIds: [...progress.completedStageIds],
    attempts: progress.attempts,
  };
}

/** Hints are explicit, progressively stronger and never alter progress. */
export function getDeductionHint(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  questionId: string,
  level: 0 | 1 | 2,
): string | null {
  return (
    getActiveStage(def, progress)?.questions.find((question) => question.id === questionId)?.hint[
      level
    ] ?? null
  );
}

function advance(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  stage: DetectiveStage,
): DetectiveProgress {
  return grant(
    { ...progress, completedStageIds: [...progress.completedStageIds, stage.id] },
    def.evidence
      .filter((card) => card.discovery.kind === "reveal" && card.discovery.stageId === stage.id)
      .map((card) => card.id),
  );
}

export function submitDeduction(
  def: CampaignDefinition,
  progress: DetectiveProgress,
  submission: DeductionSubmission,
): DeductionResult {
  const stage = getActiveStage(def, progress);
  if (!stage || stage.id !== submission.stageId)
    return {
      accepted: false,
      progress,
      issues: [
        { questionId: "", kind: "inactive", feedback: "Det här är inte den pågående utredningen." },
      ],
    };
  const issues: DeductionIssue[] = [];
  if (
    submission.answers.length !== stage.questions.length ||
    new Set(submission.answers.map((answer) => answer.questionId)).size !== stage.questions.length
  ) {
    issues.push({
      questionId: "",
      kind: "incomplete",
      feedback: "Besvara varje fråga en gång och välj dina belägg.",
    });
  }
  for (const question of stage.questions) {
    const answer = submission.answers.find((entry) => entry.questionId === question.id);
    if (!answer) {
      issues.push({
        questionId: question.id,
        kind: "incomplete",
        feedback: "Du har inte svarat på frågan ännu.",
      });
      continue;
    }
    if (answer.optionId !== question.answerId) {
      issues.push({
        questionId: question.id,
        kind: "wrong-answer",
        feedback: question.wrongFeedback,
      });
      continue;
    }
    if (!containsAll(progress.evidenceIds, answer.evidenceIds)) {
      issues.push({
        questionId: question.id,
        kind: "uncollected",
        feedback: "Använd bara ledtrådar du själv har hittat.",
      });
      continue;
    }
    if (!question.proofSets.some((proof) => containsAll(answer.evidenceIds, proof))) {
      issues.push({
        questionId: question.id,
        kind: "missing-proof",
        feedback: question.missingFeedback,
      });
    }
  }
  const attempted = { ...progress, attempts: progress.attempts + 1 };
  if (issues.length > 0) return { accepted: false, progress: attempted, issues };
  return {
    accepted: true,
    progress: advance(def, attempted, stage),
    reveal: stage.reveal,
    completedStageId: stage.id,
  };
}

/** Old farm completions are legitimate prior progress, not invented new answers. */
export function migrateLegacyDetectiveProgress(
  def: CampaignDefinition,
  solvedFarmIds: readonly string[],
  cluesByCase: Readonly<Record<string, readonly string[]>>,
): DetectiveProgress {
  let progress = createDetectiveProgress();
  for (const stage of def.stages.slice(0, 3)) {
    if (solvedFarmIds.includes(stage.id)) progress = advance(def, progress, stage);
  }
  const known = new Set(def.evidence.map((card) => card.id));
  // Original v2 allowed farm visits out of order. Retain all previously earned farm clues,
  // including later unsolved farms, without credit for any newly authored deduction.
  const allowedStages = new Set(def.stages.slice(0, 3).map((stage) => stage.id));
  const legacyIds = Object.entries(cluesByCase)
    .flatMap(([caseId, ids]) =>
      ids.filter((id) => def.evidence.some((card) => card.id === id && card.stageId === caseId)),
    )
    .filter(
      (id) =>
        known.has(id) &&
        def.evidence.some(
          (card) =>
            card.id === id && allowedStages.has(card.stageId) && card.discovery.kind !== "reveal",
        ),
    );
  return grant(progress, legacyIds);
}

/** Validate authoring invariants independent of browser, UI or concrete content. */
export function validateCampaign(def: CampaignDefinition): string[] {
  const errors: string[] = [];
  const stageIds = new Set(def.stages.map((stage) => stage.id));
  const evidenceIds = new Set(def.evidence.map((card) => card.id));
  const interviewIds = new Set(def.interviews.map((entry) => entry.id));
  if (stageIds.size !== def.stages.length) errors.push("Duplicate stage ID");
  if (evidenceIds.size !== def.evidence.length) errors.push("Duplicate evidence ID");
  if (interviewIds.size !== def.interviews.length) errors.push("Duplicate interview ID");
  const available = new Set<string>();
  for (const stage of def.stages) {
    const cards = def.evidence.filter((card) => card.stageId === stage.id);
    // Fixed-point accessibility: prerequisites must be discoverable without any deduction in this stage.
    let changed = true;
    while (changed) {
      changed = false;
      for (const card of cards) {
        if (available.has(card.id) || card.discovery.kind === "reveal") continue;
        if (!stage.sceneIds.includes(card.discovery.sceneId)) continue;
        if (!(card.requires ?? []).every((id) => available.has(id))) continue;
        if (card.discovery.kind === "interview") {
          const discovery = card.discovery;
          if (
            !def.interviews.some(
              (entry) =>
                entry.stageId === stage.id &&
                entry.sceneId === discovery.sceneId &&
                entry.npcId === discovery.npcId &&
                entry.evidenceIds.includes(card.id) &&
                (entry.requires ?? []).every((id) => available.has(id)),
            )
          )
            continue;
        }
        available.add(card.id);
        changed = true;
      }
    }
    for (const card of cards) {
      if (card.discovery.kind !== "reveal" && !available.has(card.id))
        errors.push(`Unreachable evidence: ${card.id}`);
      if (card.discovery.kind === "reveal" && card.discovery.stageId !== stage.id)
        errors.push(`Reveal stage mismatch: ${card.id}`);
    }
    if (
      new Set(stage.questions.map((question) => question.id)).size !== stage.questions.length ||
      stage.questions.length === 0
    )
      errors.push(`Invalid questions: ${stage.id}`);
    for (const question of stage.questions) {
      if (
        !question.options.some((option) => option.id === question.answerId) ||
        new Set(question.options.map((option) => option.id)).size !== question.options.length
      )
        errors.push(`Invalid answer options: ${stage.id}/${question.id}`);
      if (question.proofSets.length < 2)
        errors.push(`Insufficient proof alternatives: ${stage.id}/${question.id}`);
      const signatures = new Set<string>();
      for (const proof of question.proofSets) {
        const signature = [...proof].sort().join("|");
        if (signatures.has(signature)) errors.push(`Duplicate proof: ${stage.id}/${question.id}`);
        signatures.add(signature);
        const origins = new Set(
          proof.map((id) => def.evidence.find((card) => card.id === id)?.sourceGroup),
        );
        if (new Set(proof).size !== proof.length || proof.length < 2 || origins.size < 2)
          errors.push(`Non-independent proof: ${stage.id}/${question.id}`);
        if (proof.some((id) => !available.has(id)))
          errors.push(`Unreachable proof: ${stage.id}/${question.id}: ${proof.join(", ")}`);
      }
    }
    for (const card of cards) if (card.discovery.kind === "reveal") available.add(card.id);
  }
  for (const card of def.evidence) {
    if (
      !stageIds.has(card.stageId) ||
      !card.sourceGroup ||
      !card.text ||
      (card.requires ?? []).some((id) => !evidenceIds.has(id))
    )
      errors.push(`Invalid evidence: ${card.id}`);
  }
  for (const entry of def.interviews) {
    if (!stageIds.has(entry.stageId) || (entry.requires ?? []).some((id) => !evidenceIds.has(id)))
      errors.push(`Invalid interview: ${entry.id}`);
    if (
      entry.evidenceIds.some((id) => {
        const card = def.evidence.find((item) => item.id === id);
        return (
          !card ||
          card.stageId !== entry.stageId ||
          card.discovery.kind !== "interview" ||
          card.discovery.npcId !== entry.npcId ||
          card.discovery.sceneId !== entry.sceneId
        );
      })
    )
      errors.push(`Interview source mismatch: ${entry.id}`);
  }
  return errors;
}
