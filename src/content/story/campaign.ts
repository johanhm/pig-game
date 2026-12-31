import type { CampaignDefinition } from "../../domain/detective";
import { missingOnkiEvidence, missingOnkiInterviews, missingOnkiStages } from "./missingOnki";
import { goldenSnoutEvidence, goldenSnoutInterviews, goldenSnoutStage } from "./goldenSnout";
import { tulipSecretEvidence, tulipSecretInterviews, tulipSecretStage } from "./tulipSecret";

/** Canonical immutable authored campaign; the domain only consumes the injected definition. */
export const campaign: CampaignDefinition = {
  stages: [...missingOnkiStages, goldenSnoutStage, tulipSecretStage],
  evidence: [...missingOnkiEvidence, ...goldenSnoutEvidence, ...tulipSecretEvidence],
  interviews: [...missingOnkiInterviews, ...goldenSnoutInterviews, ...tulipSecretInterviews],
};
