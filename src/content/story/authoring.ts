import type {
  DetectiveStageId,
  DeductionQuestion,
  EvidenceCard,
  EvidenceKind,
  StoryInterview,
} from "../../domain/detective";
import type { SceneId } from "../../domain/model";

export function inspect(
  stageId: DetectiveStageId,
  id: string,
  sceneId: SceneId,
  location: string,
  sourceGroup: string,
  title: string,
  text: string,
  kind: EvidenceKind = "physical",
  time?: string,
  targetId = id,
): EvidenceCard {
  return {
    stageId,
    id,
    kind,
    sourceGroup,
    title,
    text,
    time,
    discovery: { kind: "inspect", sceneId, targetId, location },
  };
}
export function witness(
  stageId: DetectiveStageId,
  id: string,
  sceneId: SceneId,
  npcId: string,
  location: string,
  title: string,
  text: string,
  time?: string,
  requires?: readonly string[],
): EvidenceCard {
  return {
    stageId,
    id,
    kind: "witness",
    title,
    text,
    time,
    sourceGroup: `npc:${npcId}`,
    discovery: { kind: "interview", sceneId, npcId, location },
    requires,
  };
}
export function reveal(
  stageId: DetectiveStageId,
  id: string,
  location: string,
  title: string,
  text: string,
  time?: string,
): EvidenceCard {
  return {
    stageId,
    id,
    kind: "observation",
    sourceGroup: `reveal:${stageId}`,
    title,
    text,
    time,
    discovery: { kind: "reveal", stageId, location },
  };
}
export function interview(
  card: EvidenceCard,
  speaker: string,
  prompt: string,
  text = card.text,
): StoryInterview {
  if (card.discovery.kind !== "interview") throw new Error(`Not an interview: ${card.id}`);
  return {
    id: `ask-${card.id}`,
    stageId: card.stageId,
    sceneId: card.discovery.sceneId,
    npcId: card.discovery.npcId,
    speaker,
    prompt,
    text,
    evidenceIds: [card.id],
    requires: card.requires,
  };
}
export function question(
  id: string,
  prompt: string,
  options: readonly (readonly [string, string])[],
  answerId: string,
  proofSets: readonly (readonly string[])[],
  hint: readonly [string, string, string],
  wrongFeedback: string,
  missingFeedback: string,
): DeductionQuestion {
  return {
    id,
    prompt,
    options: options.map(([optionId, label]) => ({ id: optionId, label })),
    answerId,
    proofSets,
    hint,
    wrongFeedback,
    missingFeedback,
  };
}
