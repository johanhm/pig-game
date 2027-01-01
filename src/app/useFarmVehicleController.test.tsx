import { act, renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { useFarmVehicleController } from "./useFarmVehicleController";
import { farmBoardStandoff, type FarmFrameSnapshot } from "../domain/farmActivity/worldSession";
import { FARM_STOP_SPEED } from "../domain/farmActivity/tow";

test("publishes accepted tractor stop even inside the HUD throttle and flushes a final unchanged frame", () => {
  let now = 1000;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
  const onSnapshot = vi.fn();
  try {
    const { result } = renderHook(() =>
      useFarmVehicleController({ characterId: "johan", onExit: vi.fn(), onSnapshot }),
    );
    const site = result.current.site;
    const pose = farmBoardStandoff(site, result.current.session)!;
    act(() => {
      expect(result.current.board(pose, true)).toBe(true);
    });
    const frame = (speed: number): FarmFrameSnapshot => {
      const live = result.current.readSession();
      return {
        observation: { id: site.vehicleId, occupied: true, speed, pose: live.tractor },
        activity: { delivery: live.delivery, race: live.race },
        engine: null,
      };
    };
    now += 130;
    act(() => result.current.commitFrame(frame(0.22768000000015093)));
    expect(result.current.session.speed).toBeGreaterThan(FARM_STOP_SPEED);
    // Brake reaches the valid interaction stop before the 120ms throttle.
    now += 10;
    act(() => result.current.commitFrame(frame(0.1)));
    expect(result.current.session.speed).toBe(0.1);
    expect(onSnapshot.mock.lastCall?.[0].speed).toBe(0.1);
    // Actual physics then reaches zero inside the throttle. A later unchanged
    // accepted frame must flush the final exact stationary snapshot.
    now += 10;
    act(() => result.current.commitFrame(frame(0)));
    expect(result.current.readSession().speed).toBe(0);
    expect(result.current.session.speed).toBe(0.1);
    now += 130;
    const final = frame(0);
    act(() => result.current.commitFrame(final));
    expect(result.current.session.speed).toBe(0);
    expect(onSnapshot.mock.lastCall?.[0].speed).toBe(0);
    const calls = onSnapshot.mock.calls.length;
    now += 130;
    act(() => result.current.commitFrame(final));
    expect(onSnapshot).toHaveBeenCalledTimes(calls);
  } finally {
    clock.mockRestore();
  }
});

test("a detective character cannot board or mutate the farm tractor, even with a stale resident callback", () => {
  const snapshot = vi.fn();
  const { result, rerender } = renderHook(
    ({ characterId }) =>
      useFarmVehicleController({ characterId, onExit: vi.fn(), onSnapshot: snapshot }),
    { initialProps: { characterId: "johan" } },
  );
  const stale = result.current.board;
  const before = result.current.readSession();
  const pose = farmBoardStandoff(result.current.site, before)!;
  for (const characterId of ["hamna", "henny", "stella", "ture"]) {
    rerender({ characterId });
    expect(result.current.worldData.interactions).toEqual([]);
    act(() => {
      expect(result.current.board(pose, true)).toBe(false);
      expect(stale(pose, true)).toBe(false);
      result.current.intent("start-race");
      result.current.reset();
    });
    expect(result.current.readSession()).toEqual(before);
    expect(snapshot).not.toHaveBeenCalled();
  }
  rerender({ characterId: "jennie" });
  act(() => expect(result.current.board(pose, true)).toBe(true));
});
