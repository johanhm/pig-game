import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { ToolHotbar, type ToolHudAction } from "./ToolHotbar";

function ToolbarProbe({ keyboardEnabled = true }: { keyboardEnabled?: boolean }) {
  const [selected, select] = useState("1");
  const tools: ToolHudAction[] = [
    { label: "Gå", icon: "tool.hand" },
    { label: "Spade", icon: "tool.shovel" },
    { label: "Hacka", icon: "tool.pickaxe" },
    { label: "Bygg", icon: "tool.build" },
  ].map((tool, i) => ({
    ...tool,
    icon: tool.icon as ToolHudAction["icon"],
    keyHint: String(i + 1),
    active: selected === String(i + 1),
    onAction: () => select(String(i + 1)),
  }));
  tools.push({
    label: "Vissla på bilen",
    active: selected === "car",
    onAction: () => select("car"),
  });
  return (
    <>
      <input aria-label="Namn" />
      <ToolHotbar tools={tools} keyboardEnabled={keyboardEnabled} />
    </>
  );
}
describe("Numbered tool belt", () => {
  it("keeps all four slots in compact view, uses the same actions for keyboard and buttons", () => {
    render(<ToolbarProbe />);
    const group = screen.getByRole("group", { name: "Verktyg" });
    for (const [i, label] of ["Gå", "Spade", "Hacka", "Bygg"].entries()) {
      const button = within(group).getByRole("button", { name: label });
      expect(button).toHaveAttribute("aria-keyshortcuts", String(i + 1));
      expect(button).toHaveClass("game-tool-slot--compact");
      fireEvent.keyDown(window, { key: String(i + 1) });
      expect(button).toHaveAttribute("aria-pressed", "true");
      expect(group.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    }
    fireEvent.click(screen.getByRole("button", { name: "Spade" }));
    expect(screen.getByRole("button", { name: "Spade" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Vissla på bilen" })).toBeNull();
    const more = screen.getByRole("button", { name: "Fler verktyg" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(more);
    expect(more).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(screen.getByRole("button", { name: "Vissla på bilen" }));
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Vissla på bilen" })).toBeNull();
  });
  it("does not capture text fields, modal-disabled keys, repeats, modifiers or disabled tools", () => {
    const { rerender } = render(<ToolbarProbe />);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "2" });
    fireEvent.keyDown(window, { key: "2", repeat: true });
    fireEvent.keyDown(window, { key: "2", ctrlKey: true });
    expect(screen.getByRole("button", { name: "Gå" })).toHaveAttribute("aria-pressed", "true");
    rerender(<ToolbarProbe keyboardEnabled={false} />);
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.getByRole("button", { name: "Gå" })).toHaveAttribute("aria-pressed", "true");
    const onAction = vi.fn();
    rerender(<ToolHotbar tools={[{ label: "Bygg", keyHint: "4", disabled: true, onAction }]} />);
    fireEvent.keyDown(window, { key: "4" });
    expect(onAction).not.toHaveBeenCalled();
  });
});
