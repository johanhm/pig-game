import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { GameShell, GameModal, type OverlayOwner } from "./GameShell";
import {
  NewAdventureMenu,
  TitleMenu,
  WardrobeMenu,
  PauseMenu,
  parseWorldSeed,
} from "../menus/GameMenus";
import { playerCharacters } from "../../content/gameContent";

test("seed parser accepts exact nonzero uint32 and rejects ambiguous inputs", () => {
  expect(parseWorldSeed("1")).toBe(1);
  expect(parseWorldSeed("4294967295")).toBe(4294967295);
  for (const value of ["0", "01", "-1", "0x10", "1e3", "1.0", " 2", "4294967296", ""])
    expect(parseWorldSeed(value)).toBeNull();
});
test("new adventure selects real character and validates seed before start", async () => {
  const user = userEvent.setup(),
    start = vi.fn();
  render(
    <NewAdventureMenu
      characters={playerCharacters}
      initialSeed={1}
      onRandomize={() => 555}
      onStart={start}
      onBack={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: "Nästa" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: /Johan/ }));
  await user.click(screen.getByRole("button", { name: "Nästa" }));
  const input = screen.getByLabelText("Världsfrö");
  await user.clear(input);
  await user.type(input, "0");
  expect(screen.getByRole("button", { name: "Börja" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Slumpa frö" }));
  await user.click(screen.getByRole("button", { name: "Börja" }));
  expect(start).toHaveBeenCalledWith("johan", 555);
});
test("continue only appears with real saved-world summary", () => {
  const actions = { onContinue: vi.fn(), onNew: vi.fn(), onSettings: vi.fn(), onControls: vi.fn() };
  const { rerender } = render(<TitleMenu saved={null} {...actions} />);
  expect(screen.queryByRole("button", { name: /Fortsätt/ })).not.toBeInTheDocument();
  rerender(<TitleMenu saved={{ character: "Jennie", seed: 123 }} {...actions} />);
  fireEvent.click(screen.getByRole("button", { name: /Fortsätt/ }));
  expect(actions.onContinue).toHaveBeenCalledOnce();
});
test("Escape opens and closes App-supplied overlay, while critical owner refuses dismiss", () => {
  function Harness() {
    const [owner, setOwner] = useState<OverlayOwner>("none");
    return (
      <GameShell
        screen="world"
        owner={owner}
        onIntent={(i) => setOwner(i === "pause" ? "pause" : "none")}
        hud={<button onClick={() => setOwner("reveal")}>Visa</button>}
        overlay={<GameModal title={owner === "reveal" ? "Hittad" : "Paus"}>{owner}</GameModal>}
      />
    );
  }
  render(<Harness />);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: "Paus" })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Visa" }));
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getByRole("dialog", { name: "Hittad" })).toBeInTheDocument();
});

test("touch browser context menus are suppressed except for editable fields", () => {
  const media = vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        ...window.matchMedia.prototype,
        matches: true,
        media: query,
      }) as MediaQueryList,
  );
  try {
    render(
      <GameShell screen="world" owner="none" onIntent={vi.fn()} hud={<button>Hoppa</button>}>
        <input aria-label="Frö" />
      </GameShell>,
    );
    // fireEvent returns false when the event is canceled.
    expect(fireEvent.contextMenu(screen.getByRole("button", { name: "Hoppa" }))).toBe(false);
    expect(fireEvent.contextMenu(screen.getByRole("textbox", { name: "Frö" }))).toBe(true);
  } finally {
    media.mockRestore();
  }
});

test("wardrobe is reachable from pause and supports keyboard and touch selection", async () => {
  const user = userEvent.setup(),
    open = vi.fn(),
    change = vi.fn();
  const actions = {
    onResume: vi.fn(),
    onSettings: vi.fn(),
    onControls: vi.fn(),
    onSaveStatus: vi.fn(),
    onReturn: vi.fn(),
    saveStatus: "saved" as const,
  };
  const { rerender } = render(<PauseMenu {...actions} />);
  expect(screen.queryByRole("button", { name: "Garderob" })).not.toBeInTheDocument();
  rerender(<PauseMenu {...actions} onWardrobe={open} />);
  await user.click(screen.getByRole("button", { name: "Garderob" }));
  expect(open).toHaveBeenCalledOnce();
  rerender(
    <WardrobeMenu
      characterId="jennie"
      mode="auto"
      outfit="work"
      onChange={change}
      onBack={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: /Automatiskt/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const pajamas = screen.getByRole("button", { name: /Pyjamas/ });
  pajamas.focus();
  await user.keyboard("{Enter}");
  expect(change).toHaveBeenCalledWith("pajamas");
  await user.click(screen.getByRole("button", { name: /Kökskläder/ }));
  expect(change).toHaveBeenCalledWith("kitchen");
  await user.click(screen.getByRole("button", { name: /Spakläder/ }));
  expect(change).toHaveBeenCalledWith("spa");
  rerender(
    <WardrobeMenu
      characterId="jennie"
      mode="spa"
      outfit="spa"
      onChange={change}
      onBack={vi.fn()}
    />,
  );
  expect(screen.getByRole("button", { name: /Spakläder/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText(/Just nu: Spakläder/)).toBeInTheDocument();
  rerender(
    <WardrobeMenu
      characterId="johan"
      mode="auto"
      outfit="work"
      onChange={change}
      onBack={vi.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: /Spakläder/ })).not.toBeInTheDocument();
});

test("farm diary is available from the pause menu when an adventure has one", async () => {
  const open = vi.fn();
  const actions = {
    onResume: vi.fn(),
    onSettings: vi.fn(),
    onControls: vi.fn(),
    onReturn: vi.fn(),
    onSaveStatus: vi.fn(),
    saveStatus: "saved" as const,
  };
  const { rerender } = render(<PauseMenu {...actions} />);
  expect(screen.queryByRole("button", { name: "Gårdsdagbok" })).not.toBeInTheDocument();
  rerender(<PauseMenu {...actions} onFarmDiary={open} />);
  await userEvent.click(screen.getByRole("button", { name: "Gårdsdagbok" }));
  expect(open).toHaveBeenCalledOnce();
});
