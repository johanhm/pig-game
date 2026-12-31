import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { campaign } from "../../content/story/campaign";
import {
  createDetectiveProgress,
  getDeductionHint,
  getNotebook,
  inspectEvidence,
  interviewEvidence,
  migrateLegacyDetectiveProgress,
} from "../../domain/detective";
import { DetectiveInterviews } from "./DetectiveInterviews";
import { DetectiveNotebook } from "./DetectiveNotebook";

function firstProgress() {
  let progress = createDetectiveProgress();
  progress = inspectEvidence(campaign, progress, "solglantan-farm", "sol-apple");
  progress = inspectEvidence(campaign, progress, "solglantan-farm", "sol-hoofprints");
  return interviewEvidence(campaign, progress, "solglantan-farm", "marta", "ask-sol-echo");
}
function renderNotebook() {
  const progress = firstProgress();
  const onSubmit = vi.fn();
  const getHint = vi.fn((id: string, level: 0 | 1 | 2) =>
    getDeductionHint(campaign, progress, id, level),
  );
  const onClose = vi.fn();
  const result = render(
    <DetectiveNotebook
      notebook={getNotebook(campaign, progress)}
      issues={[]}
      onSubmit={onSubmit}
      getHint={getHint}
      onClose={onClose}
    />,
  );
  return { ...result, onSubmit, getHint, onClose, progress };
}

describe("detective notebook", () => {
  it("shows only discovered evidence, searches it, and lists public timeline facts and witnesses", async () => {
    const user = userEvent.setup();
    const { onClose } = renderNotebook();
    const facts = screen.getByRole("region", { name: "Insamlade fynd" });
    expect(within(facts).getByRole("heading", { name: "Äppelbit" })).toBeVisible();
    expect(within(facts).queryByRole("heading", { name: "Tulpanmärke 1" })).not.toBeInTheDocument();
    await user.type(within(facts).getByRole("searchbox"), "eko");
    expect(within(facts).getByText("1 av 3 fynd")).toBeVisible();
    expect(within(facts).queryByRole("heading", { name: "Äppelbit" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Tidslinje" }));
    const timeline = screen.getByRole("region", { name: "Tidslinje över kända händelser" });
    expect(within(timeline).getByRole("heading", { name: "Ett kort eko" })).toBeVisible();
    expect(within(timeline).queryByText(/14:25/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Misstänkta" }));
    expect(screen.getByRole("region", { name: "Misstänkta och vittnen" })).toHaveTextContent(
      "Ett kort eko",
    );
    await user.click(screen.getByRole("button", { name: /Stäng/ }));
    expect(onClose).toHaveBeenCalledOnce();
  });
  it("does not reveal answer or proof, sends only selected evidence and preserves drafts while switching tabs", async () => {
    const user = userEvent.setup();
    const { onSubmit, getHint } = renderNotebook();
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    expect(getHint).not.toHaveBeenCalled();
    const cellar = screen.getByRole("radio", { name: "Äppelkällaren" });
    expect(cellar).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Röda lagården" })).not.toBeChecked();
    await user.click(cellar);
    await user.click(screen.getByRole("checkbox", { name: /Äppelbit/ }));
    const hoof = screen.getByRole("checkbox", { name: /Färska hovspår/ });
    hoof.focus();
    await user.keyboard(" ");
    expect(hoof).toBeChecked();
    await user.type(screen.getByRole("searchbox", { name: "Hitta belägg" }), "eko");
    expect(screen.getByText("2 belägg valda")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Fynd" }));
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    expect(screen.getByRole("radio", { name: "Äppelkällaren" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Pröva hela hypotesen" }));
    expect(onSubmit).toHaveBeenCalledWith({
      stageId: "solglantan",
      answers: [
        {
          questionId: "where",
          optionId: "sol-cellar",
          evidenceIds: ["sol-apple", "sol-hoofprints"],
        },
      ],
    });
    await user.click(screen.getByRole("button", { name: "Ta bort Äppelbit" }));
    expect(screen.getByText("1 belägg valda")).toBeVisible();
  });
  it("reveals hints only on explicit request and displays typed feedback without clearing selections", async () => {
    const user = userEvent.setup();
    const { rerender, progress, onSubmit, getHint } = renderNotebook();
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    await user.click(screen.getByRole("radio", { name: "Röda lagården" }));
    await user.click(screen.getByRole("button", { name: "Ge mig en ledtråd" }));
    await user.click(screen.getByRole("button", { name: "Ge mig en ledtråd" }));
    expect(getHint.mock.calls).toEqual([
      ["where", 0],
      ["where", 1],
    ]);
    expect(screen.getByRole("button", { name: "Visa tydlig förklaring" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Visa tydlig förklaring" }));
    expect(screen.getByRole("button", { name: "Alla ledtrådar visade" })).toBeDisabled();
    rerender(
      <DetectiveNotebook
        notebook={getNotebook(campaign, progress)}
        issues={[{ questionId: "where", kind: "wrong-answer", feedback: "Kontrollera spåren." }]}
        onSubmit={onSubmit}
        getHint={getHint}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Pröva en annan slutsats: Kontrollera spåren.",
    );
    expect(screen.getByRole("radio", { name: "Röda lagården" })).toBeChecked();
    rerender(
      <DetectiveNotebook
        notebook={getNotebook(campaign, progress)}
        issues={[{ questionId: "where", kind: "missing-proof", feedback: "Hitta oberoende fynd." }]}
        onSubmit={onSubmit}
        getHint={getHint}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Fler belägg behövs: Hitta oberoende fynd.",
    );
  });
  it("resets drafts when the active investigation changes", async () => {
    const user = userEvent.setup();
    const { rerender, onSubmit, getHint } = renderNotebook();
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    await user.click(screen.getByRole("radio", { name: "Äppelkällaren" }));
    const next = migrateLegacyDetectiveProgress(campaign, ["solglantan"], {});
    rerender(
      <DetectiveNotebook
        notebook={getNotebook(campaign, next)}
        issues={[]}
        onSubmit={onSubmit}
        getHint={getHint}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    expect(screen.getByRole("radio", { name: "Båthallen" })).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: "Äppelkällaren" })).not.toBeInTheDocument();
  });
  it("interview options emit only their selected public ID", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DetectiveInterviews
        options={[
          { id: "ask-sol-echo", speaker: "Märta Mjölk", prompt: "Vad hörde du vid fikat?" },
        ]}
        onSelect={onSelect}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Vad hörde du vid fikat/ }));
    expect(onSelect).toHaveBeenCalledWith("ask-sol-echo");
    rerender(<DetectiveInterviews options={[]} onSelect={onSelect} />);
    expect(screen.queryByRole("region", { name: "Ställ frågor" })).not.toBeInTheDocument();
  });
});
