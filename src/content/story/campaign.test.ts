import { describe, expect, it } from "vitest";
import {
  createDetectiveProgress,
  getActiveStage,
  getAvailableEvidence,
  getAvailableInterviews,
  getDeductionHint,
  getNotebook,
  inspectEvidence,
  interviewEvidence,
  migrateLegacyDetectiveProgress,
  submitDeduction,
  validateCampaign,
} from "../../domain/detective";
import type { CampaignDefinition, DetectiveProgress, DetectiveStage } from "../../domain/detective";
import { campaign } from "./campaign";

function discoverStage(progress: DetectiveProgress, reverse = false): DetectiveProgress {
  const stage = getActiveStage(campaign, progress);
  if (!stage) return progress;
  const scenes = reverse ? [...stage.sceneIds].reverse() : stage.sceneIds;
  for (let pass = 0; pass < 3; pass++) {
    for (const scene of scenes) {
      const cards = getAvailableEvidence(campaign, progress, scene);
      for (const card of reverse ? cards.reverse() : cards) {
        if (card.discovery.kind === "inspect")
          progress = inspectEvidence(campaign, progress, scene, card.discovery.targetId);
        if (card.discovery.kind === "interview") {
          const npcId = card.discovery.npcId;
          const entry = getAvailableInterviews(campaign, progress, scene, npcId).find((item) =>
            item.evidenceIds.includes(card.id),
          );
          if (entry) progress = interviewEvidence(campaign, progress, scene, npcId, entry.id);
        }
      }
    }
  }
  return progress;
}
function correctAnswers(stage: DetectiveStage, alternative = 0) {
  return stage.questions.map((q) => ({
    questionId: q.id,
    optionId: q.answerId,
    evidenceIds: q.proofSets[alternative % q.proofSets.length],
  }));
}

describe("authored detective campaign", () => {
  it("has valid independent, reachable proof alternatives with no dangling sources", () => {
    expect(validateCampaign(campaign)).toEqual([]);
    const broken: CampaignDefinition = {
      ...campaign,
      stages: campaign.stages.map((stage) =>
        stage.id === "solglantan"
          ? {
              ...stage,
              questions: stage.questions.map((q) => ({
                ...q,
                proofSets: [["sol-voluntary"], ["missing"]],
              })),
            }
          : stage,
      ),
    };
    expect(validateCampaign(broken)).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Unreachable proof"),
        expect.stringContaining("Non-independent proof"),
      ]),
    );
  });
  it("supports two distinct discovery orders and every alternative in each case", () => {
    for (const order of [false, true]) {
      let progress = createDetectiveProgress();
      for (const stage of campaign.stages) {
        expect(getActiveStage(campaign, progress)?.id).toBe(stage.id);
        progress = discoverStage(progress, order);
        for (const question of stage.questions) {
          for (const proof of question.proofSets) {
            const answers = correctAnswers(stage).map((ans) =>
              ans.questionId === question.id ? { ...ans, evidenceIds: proof } : ans,
            );
            expect(
              submitDeduction(campaign, progress, { stageId: stage.id, answers }).accepted,
            ).toBe(true);
          }
        }
        const result = submitDeduction(campaign, progress, {
          stageId: stage.id,
          answers: correctAnswers(stage, order ? 1 : 0),
        });
        expect(result.accepted).toBe(true);
        progress = result.progress;
      }
      expect(getActiveStage(campaign, progress)).toBeNull();
      expect(progress.completedStageIds).toHaveLength(6);
      expect(progress.evidenceIds).toContain("tulp-festival");
      expect(new Set(progress.evidenceIds).size).toBe(progress.evidenceIds.length);
    }
  });
  it("rejects right guesses without proof, uncollected clues, premature stages, and same-source pseudo-proof", () => {
    const progress = createDetectiveProgress();
    const stage = campaign.stages[0];
    const correct = correctAnswers(stage);
    expect(submitDeduction(campaign, progress, { stageId: "gold", answers: [] }).accepted).toBe(
      false,
    );
    const uncollected = submitDeduction(campaign, progress, {
      stageId: stage.id,
      answers: correct,
    });
    expect(uncollected.accepted).toBe(false);
    if (!uncollected.accepted) expect(uncollected.issues[0].kind).toBe("uncollected");
    const observed = discoverStage(progress);
    const unsupported = submitDeduction(campaign, observed, {
      stageId: stage.id,
      answers: [
        {
          questionId: "where",
          optionId: "sol-cellar",
          evidenceIds: ["sol-hoofprints", "sol-snout-mark"],
        },
      ],
    });
    expect(unsupported.accepted).toBe(false);
    if (!unsupported.accepted) expect(unsupported.issues[0].kind).toBe("missing-proof");
    expect(unsupported.progress.evidenceIds).toEqual(observed.evidenceIds);
    expect(unsupported.progress.completedStageIds).toEqual([]);
    expect(unsupported.progress.attempts).toBe(1);
  });
  it("rejects wrong suspects or motive even with convincing positive evidence", () => {
    let progress = createDetectiveProgress();
    for (const stage of campaign.stages.slice(0, 4)) {
      progress = discoverStage(progress);
      progress = submitDeduction(campaign, progress, {
        stageId: stage.id,
        answers: correctAnswers(stage),
      }).progress;
    }
    progress = discoverStage(progress);
    const stage = campaign.stages[4];
    for (const wrong of ["kim", "berta", "signe"]) {
      const answers = correctAnswers(stage).map((a) =>
        a.questionId === "who" ? { ...a, optionId: wrong } : a,
      );
      expect(submitDeduction(campaign, progress, { stageId: "gold", answers }).accepted).toBe(
        false,
      );
    }
    const answers = correctAnswers(stage).map((a) =>
      a.questionId === "why" ? { ...a, optionId: "profit" } : a,
    );
    expect(submitDeduction(campaign, progress, { stageId: "gold", answers }).accepted).toBe(false);
    const cartOnly = correctAnswers(stage).map((a) =>
      a.questionId === "why" ? { ...a, evidenceIds: ["gold-rune-cart", "gold-cart-trace"] } : a,
    );
    expect(
      submitDeduction(campaign, progress, { stageId: "gold", answers: cartOnly }).accepted,
    ).toBe(false);
  });
  it("binds clue discovery to active stage, exact scene and source; no duplicate cards", () => {
    let progress = createDetectiveProgress();
    expect(inspectEvidence(campaign, progress, "kvallsviken-farm", "sol-apple")).toBe(progress);
    expect(inspectEvidence(campaign, progress, "solglantan-farm", "gold-crate")).toBe(progress);
    expect(interviewEvidence(campaign, progress, "solglantan-farm", "kim", "ask-sol-echo")).toBe(
      progress,
    );
    progress = inspectEvidence(campaign, progress, "solglantan-farm", "sol-apple");
    progress = inspectEvidence(campaign, progress, "solglantan-farm", "sol-apple");
    progress = interviewEvidence(campaign, progress, "solglantan-farm", "marta", "ask-sol-echo");
    expect(progress.evidenceIds).toEqual(["sol-apple", "sol-echo"]);
  });
  it("keeps secrets off the public notebook and hints do not change state", () => {
    const progress = createDetectiveProgress();
    const view = getNotebook(campaign, progress);
    expect(view.evidence).toEqual([]);
    expect(view.stage?.questions[0]).not.toHaveProperty("answerId");
    expect(view.stage?.questions[0]).not.toHaveProperty("proofSets");
    expect(view.stage).not.toHaveProperty("timeline");
    expect(getDeductionHint(campaign, progress, "where", 0)).not.toContain("Äppelkällaren");
    expect(getDeductionHint(campaign, progress, "where", 2)).toContain("källaren");
    expect(progress).toEqual(createDetectiveProgress());
  });
  it("preserves old solved farms but does not award new deductions and removes unknown clues", () => {
    const progress = migrateLegacyDetectiveProgress(
      campaign,
      ["solglantan", "kvallsviken", "granbacka"],
      { solglantan: ["sol-apple", "unknown"], granbacka: ["gra-feed"] },
    );
    expect(progress.completedStageIds).toEqual(["solglantan", "kvallsviken", "granbacka"]);
    expect(getActiveStage(campaign, progress)?.id).toBe("pig-why");
    expect(progress.evidenceIds).toContain("sol-apple");
    expect(progress.evidenceIds).not.toContain("unknown");
    expect(progress.evidenceIds).not.toContain("gold-recovered");
    expect(progress.evidenceIds).toContain("tulip-tag-3");
    expect(JSON.parse(JSON.stringify(progress))).toEqual(progress);
  });
  it("retains legitimate out-of-order legacy completions and scopes old clue IDs to their case", () => {
    const progress = migrateLegacyDetectiveProgress(campaign, ["granbacka"], {
      solglantan: ["sol-apple", "gra-feed"],
      granbacka: ["gra-birch"],
    });
    expect(progress.completedStageIds).toEqual(["granbacka"]);
    expect(getActiveStage(campaign, progress)?.id).toBe("solglantan");
    expect(progress.evidenceIds).toEqual(
      expect.arrayContaining(["sol-apple", "gra-birch", "tulip-tag-3"]),
    );
    expect(progress.evidenceIds).not.toContain("gra-feed");
  });
});
