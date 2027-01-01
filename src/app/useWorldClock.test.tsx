import { act, renderHook } from "@testing-library/react";
import { loadWorldClock, saveWorldClock } from "../platform/worldClockPersistence";
import { useWorldClock } from "./useWorldClock";
it("loads a world's clock, saves dawn after sleep, and never leaks days into a different world", () => {
  const a = "sleep-world-a",
    b = "sleep-world-b";
  expect(saveWorldClock(a, 450)).toBe(true);
  expect(saveWorldClock(b, 10)).toBe(true);
  const { result, rerender, unmount } = renderHook(
    ({ identity }: { identity: string }) => useWorldClock(identity),
    { initialProps: { identity: a } },
  );
  expect(result.current.gameDay).toBe(3);
  expect(result.current.dayPhase).toBe("night");
  act(() => {
    expect(result.current.sleep()).toBe(true);
  });
  expect(result.current.clock.current).toBe(540);
  expect(result.current.gameDay).toBe(4);
  expect(result.current.dayPhase).toBe("morning");
  expect(loadWorldClock(a)).toBe(540);
  act(() => {
    expect(result.current.sleep()).toBe(false);
  });
  expect(result.current.clock.current).toBe(540);
  rerender({ identity: b });
  expect(result.current.gameDay).toBe(1);
  expect(result.current.clock.current).toBe(10);
  expect(result.current.identity).toBe(b);
  unmount();
  expect(loadWorldClock(a)).toBe(540);
  expect(loadWorldClock(b)).toBe(10);
});
