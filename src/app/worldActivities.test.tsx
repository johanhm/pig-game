import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useWorldActivities } from "./worldActivities";
import { selectOpenWorldView } from "../application/openWorldView";
import { defaultGameState } from "../application/progression";
import {
  ACTIVITY_STORAGE_KEY,
  activityStorageKey,
  loadActivityProgress,
  saveActivityProgress,
} from "../platform/activityPersistence";
import { STORAGE_KEY } from "../platform/storage";
import { giantPlaygroundId } from "../domain/activities/world";
const world = selectOpenWorldView(defaultGameState, { x: 0, y: 0, z: 9 });
const identity = "test-game-alpha";
const scope = activityStorageKey(identity)!;
const args = {
  gameIdentity: identity,
  worldView: world,
  scene: world.worldScene,
  vehicle: null,
  playable: true,
  blocked: false,
};
beforeEach(() => {
  localStorage.removeItem(scope);
  localStorage.removeItem(ACTIVITY_STORAGE_KEY);
  localStorage.removeItem(activityStorageKey("test-game-beta")!);
  localStorage.removeItem(STORAGE_KEY);
});
describe("independent optional activity controller", () => {
  it("rejects remote requests and occupied starts, pauses only a valid local session, closes on higher priority block without altering story storage", () => {
    localStorage.setItem(STORAGE_KEY, "main story checkpoint");
    const { result, rerender } = renderHook((props) => useWorldActivities(props), {
      initialProps: args,
    });
    const giant = result.current.runtime!.world.targets.find((t) => t.id === giantPlaygroundId)!;
    act(() => {
      expect(result.current.runtime!.onStart(giantPlaygroundId, { x: 0, y: 0, z: 9 }, false)).toBe(
        false,
      );
      expect(result.current.runtime!.onStart(giantPlaygroundId, giant.approach, true)).toBe(false);
    });
    expect(result.current.controlsPaused).toBe(false);
    act(() => {
      expect(result.current.tryStartNearest(giant.approach, false)).toBe(true);
    });
    expect(result.current.controlsPaused).toBe(true);
    expect(result.current.runtime!.activeId).toBe(giantPlaygroundId);
    rerender({ ...args, blocked: true });
    expect(result.current.controlsPaused).toBe(false);
    expect(result.current.runtime!.activeId).toBeNull();
    rerender(args);
    expect(result.current.runtime!.activeId).toBeNull();
    expect(localStorage.getItem(STORAGE_KEY)).toBe("main story checkpoint");
  });
  it("releases the input lease synchronously even while a Canvas holds its previous rendered props", () => {
    const { result } = renderHook(() => useWorldActivities(args));
    const target = result.current.runtime!.world.targets.find((t) => t.id === giantPlaygroundId)!;
    act(() => {
      expect(result.current.runtime!.onStart(giantPlaygroundId, target.approach, false)).toBe(true);
      expect(result.current.ownsInput()).toBe(true);
    });
    const staleCanvasProps = result.current.runtime!;
    expect(staleCanvasProps.activeId).toBe(giantPlaygroundId);
    act(() => {
      staleCanvasProps.onExit();
      // Its rendered activeId has not changed yet. The lease nevertheless
      // releases before any new ordinary key can be intercepted.
      expect(staleCanvasProps.activeId).toBe(giantPlaygroundId);
      expect(staleCanvasProps.isInputOwner(giantPlaygroundId)).toBe(false);
      expect(result.current.ownsInput()).toBe(false);
    });
    expect(result.current.controlsPaused).toBe(false);
  });
  it("hydrates only completed IDs, does not persist active occupancy, and resets optional progress independently", () => {
    saveActivityProgress(identity, { schemaVersion: 1, completed: ["toy-gate"] });
    const { result, unmount } = renderHook(() => useWorldActivities(args));
    const target = result.current.runtime!.world.targets.find((t) => t.id === "rest")!;
    act(() => result.current.runtime!.onStart("rest", target.approach, false));
    expect(result.current.controlsPaused).toBe(true);
    unmount();
    const after = renderHook(() => useWorldActivities(args));
    expect(after.result.current.controlsPaused).toBe(false);
    expect(loadActivityProgress(identity)).toEqual({ schemaVersion: 1, completed: ["toy-gate"] });
    act(() => after.result.current.resetOptionalProgress());
    expect(loadActivityProgress(identity)).toEqual({ schemaVersion: 1, completed: [] });
  });
  it("invalid stored activity schema fails closed without touching other storage", () => {
    localStorage.setItem(
      scope,
      JSON.stringify({ schemaVersion: 1, completed: ["fake-evidence"], active: { id: "rest" } }),
    );
    localStorage.setItem(STORAGE_KEY, "intact");
    const before = localStorage.getItem(scope);
    const { result } = renderHook(() => useWorldActivities(args));
    expect(result.current.runtime!.activeId).toBeNull();
    expect(localStorage.getItem(scope)).toBe(before);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("intact");
  });
  it("switches exact game identities without leaking old completed IDs or active sessions", () => {
    saveActivityProgress(identity, { schemaVersion: 1, completed: ["toy-gate"] });
    saveActivityProgress("test-game-beta", { schemaVersion: 1, completed: ["balance-scale"] });
    localStorage.setItem(
      ACTIVITY_STORAGE_KEY,
      JSON.stringify({ schemaVersion: 1, completed: ["toy-ball-target"] }),
    );
    const { result, rerender } = renderHook((props) => useWorldActivities(props), {
      initialProps: args,
    });
    const rest = result.current.runtime!.world.targets.find((t) => t.id === "rest")!;
    act(() => {
      result.current.runtime!.onStart("rest", rest.approach, false);
    });
    expect(result.current.controlsPaused).toBe(true);
    rerender({ ...args, gameIdentity: "test-game-beta" });
    expect(result.current.controlsPaused).toBe(false);
    expect(loadActivityProgress(identity).completed).toEqual(["toy-gate"]);
    expect(loadActivityProgress("test-game-beta").completed).toEqual(["balance-scale"]);
    act(() => result.current.resetOptionalProgress());
    expect(loadActivityProgress("test-game-beta").completed).toEqual([]);
    expect(loadActivityProgress(identity).completed).toEqual(["toy-gate"]);
    expect(loadActivityProgress("test-game-new").completed).toEqual([]);
  });
  it("null landing identity never opens or persists a placeholder scope", () => {
    const { result } = renderHook(() => useWorldActivities({ ...args, gameIdentity: null }));
    const target = result.current.runtime!.world.targets.find((t) => t.id === "fika")!;
    act(() => {
      expect(result.current.runtime!.onStart("fika", target.approach, false)).toBe(false);
    });
    expect(result.current.controlsPaused).toBe(false);
    expect(localStorage.getItem(ACTIVITY_STORAGE_KEY)).toBeNull();
    expect(activityStorageKey(null)).toBeNull();
  });
});

test("garden task starts only nearby, preserves progress when leaving and resets with season without changing puzzle saves", () => {
  const { result, rerender } = renderHook((props) => useWorldActivities(props), {
    initialProps: { ...args, season: "summer" as import("../domain/season").Season },
  });
  const garden = result.current.runtime!.world.targets.find((t) => t.id === "seasonal-garden")!;
  expect(garden.label).toBe("Sommarens grönsaker");
  act(() =>
    expect(result.current.runtime!.onStart(garden.id, { x: 0, y: 0, z: 0 }, false)).toBe(false),
  );
  act(() => expect(result.current.tryStartNearest(garden.approach, false)).toBe(true));
  expect(result.current.board?.session.id).toBe("seasonal-garden");
  act(() => result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 0 }));
  expect(result.current.runtime?.garden?.plots[0]).toBe(1);
  act(() => result.current.exit());
  expect(result.current.runtime?.garden?.plots[0]).toBe(1);
  act(() => expect(result.current.tryStartNearest(garden.approach, false)).toBe(true));
  expect(result.current.board?.session).toEqual(result.current.runtime?.garden);
  act(() => result.current.exit());
  rerender({ ...args, season: "winter" });
  expect(result.current.runtime?.garden?.plots).toEqual(Array(9).fill(0));
  expect(result.current.runtime?.world.targets.find((t) => t.id === garden.id)?.label).toBe(
    "Vinterstädning",
  );
  rerender({ ...args, season: "summer" });
  expect(result.current.runtime?.garden?.plots).toEqual(Array(9).fill(0));
  expect(loadActivityProgress(identity).completed).toEqual([]);
});

test("harvest baskets survive reload without reopening the garden or touching story and another world's save", () => {
  saveActivityProgress(identity, { schemaVersion: 1, completed: ["toy-gate"] });
  localStorage.setItem(STORAGE_KEY, "existing story snapshot");
  const summer = { ...args, season: "summer" as const };
  const { result, unmount } = renderHook(() => useWorldActivities(summer));
  const target = result.current.runtime!.world.targets.find((t) => t.id === "seasonal-garden")!;
  act(() => expect(result.current.tryStartNearest(target.approach, false)).toBe(true));
  act(() => result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 2 }));
  act(() => result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 2 }));
  expect(loadActivityProgress(identity).garden?.harvest[2]).toBe(1);
  expect(loadActivityProgress(identity).completed).toEqual(["toy-gate"]);
  unmount();
  const restored = renderHook(() => useWorldActivities(summer));
  expect(restored.result.current.runtime?.garden?.plots[2]).toBe(2);
  expect(restored.result.current.controlsPaused).toBe(false);
  act(() => expect(restored.result.current.tryStartNearest(target.approach, false)).toBe(true));
  act(() =>
    restored.result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 2 }),
  );
  expect(loadActivityProgress(identity).garden?.harvest[2]).toBe(1);
  expect(loadActivityProgress("test-game-beta").garden).toBeUndefined();
  expect(localStorage.getItem(STORAGE_KEY)).toBe("existing story snapshot");
});
