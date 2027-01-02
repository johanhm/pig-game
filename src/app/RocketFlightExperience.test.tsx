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
  expect(screen.getByRole("heading", { name: "Ovanför gården" })).toBeVisible();
  fireEvent.keyDown(window, { key: "ArrowRight" });
  act(() => vi.advanceTimersByTime(500));
  fireEvent.keyUp(window, { key: "ArrowRight" });
  expect(
    Number(screen.getByLabelText("Flygvärden").getAttribute("data-flight-turn")),
  ).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "Till rymden" }));
  act(() => vi.advanceTimersByTime(8300));
  expect(screen.getByRole("heading", { name: "I omloppsbana" })).toBeVisible();
  expect(screen.getByText("Höjd: 120 km")).toBeVisible();
  expect(screen.getByLabelText("Flygvärden")).toHaveAttribute("data-flight-phase", "orbit");
  fireEvent.click(screen.getByRole("button", { name: "Åk hem" }));
  act(() => vi.advanceTimersByTime(12300));
  expect(screen.getByRole("heading", { name: "Tryggt tillbaka" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Stig ur" }));
  expect(exit).toHaveBeenCalledOnce();
  expect(exit).toHaveBeenCalledWith(dock.exitPosition);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});
