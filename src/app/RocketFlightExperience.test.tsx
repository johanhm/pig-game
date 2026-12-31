import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { boardRocket } from "../domain/rocket/flight";
import { RocketFlightExperience } from "./RocketFlightExperience";
afterEach(() => vi.useRealTimers());
it("offers safe playable text fallback, keyboard steering and exact return", () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
  const dock = {
    entityId: "rocket.playground",
    position: { x: 4, y: 0, z: 9 },
    exitPosition: { x: 8, y: 0, z: 9 },
  };
  const initialFlight = boardRocket(dock, dock.position)!;
  const exit = vi.fn();
  const view = render(
    <RocketFlightExperience initialFlight={initialFlight} onExit={exit} forceFallback />,
  );
  expect(screen.getByLabelText("Textläge för rymdflygning")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Starta!" }));
  expect(screen.queryByRole("button", { name: "Stig ur" })).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(4300));
  expect(screen.getByRole("heading", { name: "Runt vår lilla planet" })).toBeVisible();
  fireEvent.keyDown(window, { key: "ArrowRight" });
  act(() => vi.advanceTimersByTime(500));
  fireEvent.keyUp(window, { key: "ArrowRight" });
  expect(screen.getByText(/^Riktning: [1-9]/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Åk hem" }));
  act(() => vi.advanceTimersByTime(4300));
  expect(screen.getByRole("heading", { name: "Tryggt tillbaka" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Stig ur" }));
  expect(exit).toHaveBeenCalledOnce();
  expect(exit).toHaveBeenCalledWith(dock.exitPosition);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
