import { render, screen, fireEvent } from "@testing-library/react";
import { TouchMovement } from "./TouchMovement";

test("slides between directions without leaving the first direction held", () => {
  const move = vi.fn();
  render(<TouchMovement onDirection={move} onInteract={vi.fn()} />);
  const up = screen.getByRole("button", { name: "Gå upp" });
  const right = screen.getByRole("button", { name: "Gå höger" });
  const hit = vi.fn(() => right);
  const original = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: hit });
  try {
    fireEvent.pointerDown(up, { pointerId: 1, button: 0 });
    fireEvent.pointerMove(up, { pointerId: 1 });
    fireEvent.pointerUp(up, { pointerId: 1 });
    expect(move.mock.calls).toEqual([
      ["up", true],
      ["up", false],
      ["right", true],
      ["right", false],
    ]);
  } finally {
    if (original) Object.defineProperty(document, "elementFromPoint", original);
    else Reflect.deleteProperty(document, "elementFromPoint");
  }
});

test("multiple fingers on one button preserve movement until the last release, and blur clears it", () => {
  const move = vi.fn();
  const { unmount } = render(<TouchMovement onDirection={move} onInteract={vi.fn()} />);
  const down = screen.getByRole("button", { name: "Gå ned" });
  vi.spyOn(down, "setPointerCapture").mockImplementation(() => {});
  fireEvent.pointerDown(down, { pointerId: 1, button: 0 });
  fireEvent.pointerDown(down, { pointerId: 2, button: 0 });
  fireEvent.pointerCancel(down, { pointerId: 1 });
  expect(move.mock.calls).toEqual([["down", true]]);
  fireEvent.blur(window);
  unmount();
  expect(move.mock.calls).toEqual([
    ["down", true],
    ["down", false],
  ]);
});
