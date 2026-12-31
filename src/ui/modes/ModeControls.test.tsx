import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VehicleModeHud, ToolHotbar, ResourcePouch, type ToolHudAction } from "./index";
import { useFarmDrivingInput } from "../farmActivity/FarmActivityControls";
import { useRocketInput } from "../RocketControls";

function FarmProbe({ active }: { active: boolean }) {
  const input = useFarmDrivingInput(active);
  return (
    <>
      <button
        onKeyDown={(e) => input.buttonKeys.press("up", e)}
        onKeyUp={(e) => input.buttonKeys.release("up", e)}
        onBlur={() => input.buttonKeys.blur("up")}
      >
        Håll framåt
      </button>
      <button
        onClick={() => {
          const node = document.querySelector("[data-farm-axes]");
          node?.setAttribute("data-farm-axes", JSON.stringify(input.read()));
        }}
      >
        Läs
      </button>
      <output data-farm-axes="" />
    </>
  );
}
function RocketProbe({ active }: { active: boolean }) {
  const input = useRocketInput(active ? "orbit" : null);
  return (
    <>
      <button
        onKeyDown={(e) => input.buttonKeys.press("right", e)}
        onKeyUp={(e) => input.buttonKeys.release("right", e)}
        onBlur={() => input.buttonKeys.blur("right")}
      >
        Håll höger
      </button>
      <button
        onClick={() => {
          const node = document.querySelector("[data-rocket-axes]");
          node?.setAttribute("data-rocket-axes", JSON.stringify(input.read()));
        }}
      >
        Läs
      </button>
      <output data-rocket-axes="" />
    </>
  );
}
function axes(attr: string) {
  fireEvent.click(screen.getByRole("button", { name: "Läs" }));
  return JSON.parse(document.querySelector(`[${attr}]`)?.getAttribute(attr) ?? "{}");
}
describe("actual native mode controls", () => {
  it("relays Volvo pointer and keyboard hold, clears on cancellation and exit, and does not invent a speedometer", () => {
    const setControl = vi.fn(),
      onExit = vi.fn(),
      onHorn = vi.fn();
    const { unmount } = render(
      <VehicleModeHud label="Volvon" setControl={setControl} onExit={onExit} onHorn={onHorn} />,
    );
    expect(screen.queryByLabelText("Bilens fart")).not.toBeInTheDocument();
    const throttle = screen.getByRole("button", { name: "Gasa" });
    throttle.setPointerCapture = vi.fn();
    fireEvent.pointerDown(throttle, { pointerId: 1 });
    expect(setControl).toHaveBeenLastCalledWith("up", true);
    fireEvent.pointerCancel(throttle, { pointerId: 1 });
    expect(setControl).toHaveBeenLastCalledWith("up", false);
    const steer = screen.getByRole("button", { name: "Höger" });
    fireEvent.keyDown(steer, { key: "Enter" });
    expect(setControl).toHaveBeenLastCalledWith("right", true);
    fireEvent.keyUp(steer, { key: "Enter" });
    expect(setControl).toHaveBeenLastCalledWith("right", false);
    setControl.mockClear();
    fireEvent.pointerDown(throttle, { pointerId: 2 });
    fireEvent.click(screen.getByRole("button", { name: "Hoppa ur Volvon" }));
    expect(setControl).toHaveBeenCalledWith("up", false);
    expect(onExit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Tuta" }));
    expect(onHorn).toHaveBeenCalledTimes(1);
    steer.setPointerCapture = vi.fn();
    fireEvent.pointerDown(steer, { pointerId: 3 });
    unmount();
    expect(setControl).toHaveBeenLastCalledWith("right", false);
  });
  it("keeps farm focused button keys independent of global WASD, and releases on deactivation", () => {
    const { rerender } = render(<FarmProbe active />);
    const b = screen.getByRole("button", { name: "Håll framåt" });
    fireEvent.keyDown(window, { key: "w" });
    fireEvent.keyDown(b, { key: "Enter" });
    fireEvent.keyUp(window, { key: "w" });
    expect(axes("data-farm-axes").up).toBe(true);
    fireEvent.keyUp(b, { key: "Enter" });
    expect(axes("data-farm-axes").up).toBe(false);
    fireEvent.keyDown(b, { key: "Enter" });
    rerender(<FarmProbe active={false} />);
    expect(axes("data-farm-axes").up).toBe(false);
  });
  it("clears rocket focused-button source when the mode releases its lease", () => {
    const { rerender } = render(<RocketProbe active />);
    const b = screen.getByRole("button", { name: "Håll höger" });
    fireEvent.keyDown(b, { key: " " });
    expect(axes("data-rocket-axes").horizontal).toBe(1);
    fireEvent.keyUp(b, { key: " " });
    expect(axes("data-rocket-axes").horizontal).toBe(0);
    fireEvent.keyDown(b, { key: "Enter" });
    rerender(<RocketProbe active={false} />);
    expect(axes("data-rocket-axes").horizontal).toBe(0);
  });
  it("displays only supplied tools, preserves actual selection and emits exactly one action", () => {
    const onAction = vi.fn(),
      tools: readonly ToolHudAction[] = [
        { label: "Hand", icon: "tool.hand", active: true, onAction },
        { label: "Lupp", icon: "tool.magnifier", onAction },
        { label: "Spade", icon: "tool.shovel", disabled: true, onAction },
      ];
    render(<ToolHotbar tools={tools} />);
    expect(screen.getByRole("button", { name: "Hand" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Hacka" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Spade" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Lupp" }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });
  it("pouch shows committed supplied counts, available/reserved and pending state without inventing inventory", () => {
    const onClose = vi.fn();
    const { rerender } = render(<ResourcePouch resources={null} onClose={onClose} />);
    expect(screen.getByRole("status")).toHaveTextContent("Läser sparade material");
    rerender(
      <ResourcePouch
        resources={[{ kind: "wood", count: 3, available: 1, used: 2 }]}
        pending
        onClose={onClose}
      />,
    );
    expect(screen.getByLabelText("Trä, samlat antal")).toHaveTextContent("3");
    expect(screen.getByText("1 tillgängliga · 2 använda")).toBeVisible();
    expect(screen.queryByLabelText("Sten, samlat antal")).not.toBeInTheDocument();
    expect(screen.getByText("Sparar ändringen…")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Stäng väskan" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
