import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { playerCharacters } from "../../content/gameContent";
import { ExplorationHud } from "./ExplorationHud";

const base = {
  character: playerCharacters[0],
  location: "Solgläntan",
  objective: "Undersök spår och vittnen. Välj ett gömställe och bevisa varför.",
  onPause: vi.fn(),
};

test("keeps essential controls direct, collapses optional activities and restores the trigger", async () => {
  const user = userEvent.setup();
  const jump = vi.fn(),
    bag = vi.fn(),
    notebook = vi.fn(),
    phone = vi.fn(),
    diary = vi.fn();
  render(
    <ExplorationHud
      {...base}
      onNotebook={notebook}
      extraActions={[
        { label: "Hoppa", icon: "touch.jump", onAction: jump },
        { label: "Väska", icon: "inventory.pouch", onAction: bag },
        { label: "Gårdsdagbok", icon: "detective.notebook", onAction: diary },
        { label: "Ring mamma och pappa", onAction: phone },
      ]}
    />,
  );
  const quick = within(screen.getByRole("group", { name: "Snabbval" }));
  expect(quick.getAllByRole("button")).toHaveLength(4);
  expect(screen.queryByRole("button", { name: "Gårdsdagbok" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Ring mamma och pappa" })).toBeNull();
  await user.click(quick.getByRole("button", { name: "Hoppa" }));
  await user.click(quick.getByRole("button", { name: "Väska" }));
  await user.click(quick.getByRole("button", { name: "Anteckningsbok" }));
  expect(jump).toHaveBeenCalledOnce();
  expect(bag).toHaveBeenCalledOnce();
  expect(notebook).toHaveBeenCalledOnce();
  const more = quick.getByRole("button", { name: "Fler aktiviteter" });
  expect(more).toHaveAttribute("aria-expanded", "false");
  await user.click(more);
  expect(more).toHaveAttribute("aria-expanded", "true");
  const diaryButton = screen.getByRole("button", { name: "Gårdsdagbok" });
  expect(diaryButton).toBeVisible();
  await user.click(diaryButton);
  expect(diary).toHaveBeenCalledOnce();
  expect(phone).not.toHaveBeenCalled();
  expect(more).toHaveFocus();
  expect(more).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("button", { name: "Gårdsdagbok" })).toBeNull();
  await user.click(more);
  expect(more).toHaveAttribute("aria-expanded", "true");
  await user.click(quick.getByRole("button", { name: "Hoppa" }));
  expect(more).toHaveAttribute("aria-expanded", "false");
  expect(jump).toHaveBeenCalledTimes(2);
});

test("replaces redundant touch interaction with the actual contextual action and retains target cycling", async () => {
  const user = userEvent.setup(),
    interact = vi.fn(),
    useBed = vi.fn(),
    cycle = vi.fn();
  const { rerender } = render(<ExplorationHud {...base} onTouchInteract={interact} />);
  await user.click(screen.getByRole("button", { name: "Interagera" }));
  expect(interact).toHaveBeenCalledOnce();
  rerender(
    <ExplorationHud
      {...base}
      onTouchInteract={interact}
      context={{ label: "Sov", onAction: useBed }}
      nextContext={cycle}
    />,
  );
  expect(screen.queryByRole("button", { name: "Interagera" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Sov" }));
  await user.click(screen.getByRole("button", { name: "Nästa mål (Q)" }));
  expect(useBed).toHaveBeenCalledOnce();
  expect(cycle).toHaveBeenCalledOnce();
  expect(interact).toHaveBeenCalledOnce();
  const objective = screen.getByRole("button", { name: /Uppdrag/ });
  expect(objective).toHaveAttribute("aria-expanded", "false");
  await user.click(objective);
  expect(objective).toHaveAttribute("aria-expanded", "true");
  expect(objective).toHaveTextContent(base.objective);
});
