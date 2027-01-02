import { act, render } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { RocketOrbitalClock } from "./RocketFlightView";

const frames = vi.hoisted(() => new Set<(state: unknown, delta: number) => void>());
vi.mock("@react-three/fiber", async () => {
  const { useEffect } = await import("react");
  return {
    Canvas: () => null,
    useFrame(callback: (state: unknown, delta: number) => void) {
      useEffect(() => {
        frames.add(callback);
        return () => {
          frames.delete(callback);
        };
      }, [callback]);
    },
  };
});
vi.mock("../actors/rocket/RocketFlightScene", () => ({ RocketFlightScene: () => null }));

it("advances and checkpoints the same world clock only while the orbital owner is mounted", () => {
  const clock = { current: 219.8 };
  const season = vi.fn();
  const checkpoint = vi.fn();
  const tick = (delta: number, count = 1) =>
    act(() => {
      for (let i = 0; i < count; i++) frames.forEach((frame) => frame({}, delta));
    });
  const scene = render(
    <RocketOrbitalClock
      clock={clock}
      paused={false}
      onSeasonChange={season}
      onClockCheckpoint={checkpoint}
    />,
  );
  expect(frames.size).toBe(1);
  tick(0.25);
  expect(clock.current).toBeCloseTo(220.05);
  expect(season).toHaveBeenCalledExactlyOnceWith("summer");
  expect(checkpoint).toHaveBeenCalledTimes(1);
  tick(0.25, 20);
  expect(clock.current).toBeCloseTo(225.05);
  expect(checkpoint).toHaveBeenCalledTimes(2);
  scene.rerender(<RocketOrbitalClock clock={clock} paused onClockCheckpoint={checkpoint} />);
  expect(frames.size).toBe(1);
  tick(0.25);
  expect(clock.current).toBeCloseTo(225.05);
  scene.unmount();
  expect(frames.size).toBe(0);
  tick(0.25);
  expect(clock.current).toBeCloseTo(225.05);
});
