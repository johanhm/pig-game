import { useState } from "react";
import { createRoot } from "react-dom/client";
import { playerCharacters } from "../../../src/content/gameContent";
import { campaign } from "../../../src/content/story/campaign";
import {
  createDetectiveProgress,
  getNotebook,
  getDeductionHint,
  getAvailableInterviews,
  inspectEvidence,
  interviewEvidence,
  submitDeduction,
  type DeductionIssue,
} from "../../../src/domain/detective";
import type { DialogueLine } from "../../../src/domain/model";
import { GameShell, ExplorationHud, type OverlayOwner } from "../../../src/ui/shell";
import {
  InvestigationOverlay,
  ConversationOverlay,
  ConversationPreview,
} from "../../../src/ui/detective";
import "../../../src/ui/styles.css";

function initialProgress() {
  let p = createDetectiveProgress();
  p = inspectEvidence(campaign, p, "solglantan-farm", "sol-apple");
  return inspectEvidence(campaign, p, "solglantan-farm", "sol-hoofprints");
}
function Proof() {
  const [progress, setProgress] = useState(initialProgress),
    [issues, setIssues] = useState<readonly DeductionIssue[]>([]),
    [owner, setOwner] = useState<OverlayOwner>("none"),
    [lines, setLines] = useState<DialogueLine[]>([]);
  const notebook = getNotebook(campaign, progress),
    options = getAvailableInterviews(campaign, progress, "solglantan-farm", "marta");
  const overlay =
    owner === "notebook" ? (
      <InvestigationOverlay
        notebook={notebook}
        issues={issues}
        getHint={(id, level) => getDeductionHint(campaign, progress, id, level)}
        onClose={() => setOwner("none")}
        onSubmit={(submission) => {
          const result = submitDeduction(campaign, progress, submission);
          setProgress(result.progress);
          setIssues(result.accepted ? [] : result.issues);
          if (result.accepted) setOwner("none");
        }}
      />
    ) : owner === "conversation" ? (
      <ConversationOverlay
        conversation={{ speaker: "Märta Mjölk", role: "Vittne", lines, options }}
        onClose={() => setOwner("none")}
        onSelect={(id) => {
          const available = options.find((q) => q.id === id);
          if (!available) return;
          const next = interviewEvidence(campaign, progress, "solglantan-farm", "marta", id);
          setProgress(next);
          setLines((previous) => [
            ...previous,
            { speaker: playerCharacters[0].name, tone: "player", text: available.prompt },
            { speaker: available.speaker, tone: "npc", text: available.text },
          ]);
        }}
      />
    ) : null;
  return (
    <GameShell
      screen="world"
      owner={owner}
      onIntent={() => setOwner("none")}
      overlay={overlay}
      world={
        <div
          style={{
            background: "linear-gradient(160deg,#92b8c2,#568a61)",
            width: "100%",
            height: "100%",
          }}
          aria-label="Isolerad verifieringsvy"
        />
      }
      hud={
        <>
          <ExplorationHud
            character={playerCharacters[0]}
            location="Solgläntan"
            objective={notebook.stage?.objective ?? "Fallen är lösta"}
            onPause={() => setOwner("notebook")}
            onNotebook={() => setOwner("notebook")}
            extraActions={[
              {
                label: "Prata med Märta",
                icon: "detective.interview.question",
                onAction: () => setOwner("conversation"),
              },
            ]}
          />
          <ConversationPreview
            line={lines[lines.length - 1] ?? null}
            onOpen={() => setOwner("conversation")}
          />
          <output
            style={{ position: "absolute", left: 12, bottom: 12 }}
            data-testid="real-progress"
          >
            {notebook.completedStageIds.length}|{notebook.evidence.length}
          </output>
        </>
      }
    />
  );
}
createRoot(document.getElementById("root")!).render(<Proof />);
