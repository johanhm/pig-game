import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MiningDriveHud, type MiningDriveHudProps } from "./MiningDriveHud";
function callbacks(): MiningDriveHudProps {
  return {
    mode: "drill",
    aim: "horizontal",
    dig: false,
    onAim: vi.fn(),
    onToggleDig: vi.fn(),
    onScanner: vi.fn(),
    onRecall: vi.fn(),
    onExit: vi.fn(),
    onDirection: vi.fn(),
  };
}
it("reads actual aim/dig state and emits only authorized game actions", () => {
  const props = callbacks();
  const { rerender } = render(<MiningDriveHud {...props} />);
  expect(screen.getByText("Borr av")).toBeVisible();
  expect(screen.getByRole("button", { name: "Horisontellt" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  fireEvent.click(screen.getByRole("button", { name: "Nedåt" }));
  expect(props.onAim).toHaveBeenCalledWith("down");
  fireEvent.click(screen.getByRole("button", { name: "Gräv på" }));
  expect(props.onToggleDig).toHaveBeenCalledTimes(1);
  rerender(<MiningDriveHud {...props} dig aim="down" />);
  expect(screen.getByText("Borr aktiv")).toBeVisible();
  expect(screen.getByRole("button", { name: "Gräv av" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Skanner" }));
  expect(props.onScanner).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Hämta tillbaka borren" }));
  expect(props.onRecall).toHaveBeenCalledTimes(1);
});
it("independent held native sources release on cancellation, scanner, pause, unmount and never stick", () => {
  const props = callbacks();
  const { rerender, unmount } = render(<MiningDriveHud {...props} />);
  const forward = screen.getByRole("button", { name: "Kör framåt" });
  forward.setPointerCapture = vi.fn();
  fireEvent.pointerDown(forward, { pointerId: 1 });
  expect(props.onDirection).toHaveBeenLastCalledWith("up", true);
  fireEvent.keyDown(forward, { key: "Enter" });
  fireEvent.pointerCancel(forward, { pointerId: 1 });
  expect(props.onDirection).toHaveBeenLastCalledWith("up", true);
  fireEvent.keyUp(forward, { key: "Enter" });
  expect(props.onDirection).toHaveBeenLastCalledWith("up", false);
  fireEvent.pointerDown(forward, { pointerId: 2 });
  fireEvent.click(screen.getByRole("button", { name: "Skanner" }));
  expect(props.onDirection).toHaveBeenLastCalledWith("up", false);
  fireEvent.pointerDown(forward, { pointerId: 3 });
  rerender(<MiningDriveHud {...props} paused />);
  expect(props.onDirection).toHaveBeenLastCalledWith("up", false);
  expect(screen.queryByRole("button", { name: "Kör framåt" })).not.toBeInTheDocument();
  rerender(<MiningDriveHud {...props} />);
  const steer = screen.getByRole("button", { name: "Sväng vänster" });
  fireEvent.keyDown(steer, { key: " " });
  expect(props.onDirection).toHaveBeenLastCalledWith("left", true);
  unmount();
  expect(props.onDirection).toHaveBeenLastCalledWith("left", false);
});
it("supports dedicated keyboard shortcuts and ignores repeated or paused input", () => {
  const props = callbacks();
  const { rerender } = render(<MiningDriveHud {...props} />);
  fireEvent.keyDown(window, { key: "2" });
  expect(props.onAim).toHaveBeenLastCalledWith("down");
  fireEvent.keyDown(window, { key: "3" });
  expect(props.onAim).toHaveBeenLastCalledWith("up");
  fireEvent.keyDown(window, { key: "b" });
  fireEvent.keyDown(window, { key: "b", repeat: true });
  expect(props.onToggleDig).toHaveBeenCalledTimes(1);
  rerender(<MiningDriveHud {...props} paused />);
  fireEvent.keyDown(window, { key: "1" });
  expect(props.onAim).toHaveBeenCalledTimes(2);
});
