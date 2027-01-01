import { orchardAppleId } from "../domain/activities/orchard";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { authoredActivityLayout } from "../application/activityWorldView";
import { careId } from "../domain/activities/animalCare";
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
  characterId: "johan" as unknown,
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

test("real activity controller persists care and only a newer game day resets it", () => {
  const layout = {
    ...authoredActivityLayout,
    targets: [
      ...authoredActivityLayout.targets,
      {
        id: careId,
        label: "Djurens skötsel",
        position: { x: 2, y: 0, z: 9 },
        approach: { x: 2, y: 0, z: 9 },
        nodeId: "activity-nav.animal-care",
        anchorId: "ow-start",
        radius: 1.2,
        reserved: null,
        existingProp: true,
      },
    ],
  };
  saveActivityProgress(identity, { schemaVersion: 1, completed: ["toy-gate"] });
  localStorage.setItem(STORAGE_KEY, "story data stays intact");
  const today = { ...args, layout, day: 1, dayPhase: "evening" as const };
  const { result, unmount } = renderHook(() => useWorldActivities(today));
  expect(result.current.runtime!.onStart(careId, { x: 0, y: 0, z: 9 }, false)).toBe(false);
  act(() =>
    expect(result.current.runtime!.onStart(careId, { x: 2, y: 0, z: 9 }, false)).toBe(true),
  );
  for (const task of ["feed", "eggs", "shelter"] as const)
    act(() => result.current.onBoardAction({ type: "care", id: careId, task }));
  expect(loadActivityProgress(identity).care?.totals).toEqual({
    feedingDays: 1,
    eggs: 2,
    eveningDays: 1,
  });
  expect(result.current.progress.completed).toEqual(["toy-gate"]);
  unmount();
  const restored = renderHook((props) => useWorldActivities(props), {
    initialProps: { ...today, dayPhase: "evening" as import("../domain/season").DayPhase },
  });
  expect(restored.result.current.runtime?.care?.sheltered).toBe(true);
  expect(restored.result.current.controlsPaused).toBe(false);
  restored.rerender({ ...today, day: 2, dayPhase: "morning" });
  expect(restored.result.current.runtime?.care).toMatchObject({
    day: 2,
    fed: false,
    eggsCollected: false,
    sheltered: false,
    totals: { eggs: 2 },
  });
  restored.rerender({ ...today, day: 1 });
  expect(restored.result.current.runtime?.care?.day).toBe(2);
  expect(loadActivityProgress("test-game-beta").care).toBeUndefined();
  expect(localStorage.getItem(STORAGE_KEY)).toBe("story data stays intact");
});

test("the near carpenter's workshop opens the build tool directly without persisting or opening a second activity", () => {
  let starts = 0;
  const onWorkshop = () => {
    starts++;
    return true;
  };
  const { result } = renderHook(() => useWorldActivities({ ...args, onWorkshop }));
  const station = result.current.runtime!.world.targets.find((t) => t.id === "woodshop")!;
  expect(station).toBeDefined();
  act(() => {
    expect(result.current.runtime!.onStart(station.id, { x: 0, y: 0, z: 0 }, false)).toBe(false);
  });
  act(() => {
    expect(result.current.runtime!.onStart(station.id, station.approach, true)).toBe(false);
  });
  expect(starts).toBe(0);
  act(() => expect(result.current.tryStartNearest(station.approach, false)).toBe(true));
  expect(starts).toBe(1);
  expect(result.current.board).toBeNull();
  expect(result.current.controlsPaused).toBe(false);
  expect(loadActivityProgress(identity).completed).toEqual([]);
});

test("autumn-only mushroom marker persists actual picked and cooked portions without duplicating after reload", () => {
  const layout = {
    ...authoredActivityLayout,
    targets: [
      ...authoredActivityLayout.targets,
      {
        id: "mushroom-forage" as const,
        label: "Svamputflykten",
        position: { x: 2, y: 0, z: 9 },
        approach: { x: 2, y: 0, z: 9 },
        nodeId: "activity-nav.mushroom-forage",
        anchorId: "ow-start",
        radius: 1,
        reserved: null,
        existingProp: false,
      },
    ],
  };
  const autumn = { ...args, layout, season: "autumn" as import("../domain/season").Season, day: 1 };
  const { result, rerender, unmount } = renderHook((props) => useWorldActivities(props), {
    initialProps: { ...autumn, season: "summer" as import("../domain/season").Season },
  });
  expect(result.current.runtime!.onStart("mushroom-forage", { x: 2, y: 0, z: 9 }, false)).toBe(
    false,
  );
  rerender(autumn);
  act(() =>
    expect(result.current.runtime!.onStart("mushroom-forage", { x: 2, y: 0, z: 9 }, false)).toBe(
      true,
    ),
  );
  act(() =>
    result.current.onBoardAction({ type: "pick-mushroom", id: "mushroom-forage", slot: 1 }),
  );
  expect(loadActivityProgress(identity).mushrooms?.picked).toBe(1);
  unmount();
  const restored = renderHook(() => useWorldActivities(autumn));
  act(() =>
    expect(
      restored.result.current.runtime!.onStart("mushroom-forage", { x: 2, y: 0, z: 9 }, false),
    ).toBe(true),
  );
  act(() =>
    restored.result.current.onBoardAction({
      type: "pick-mushroom",
      id: "mushroom-forage",
      slot: 1,
    }),
  );
  expect(loadActivityProgress(identity).mushrooms?.picked).toBe(1);
  act(() => restored.result.current.exit());
  const kitchen = restored.result.current.runtime!.world.targets.find(
    (t) => t.id === "preserve-kitchen",
  )!;
  act(() =>
    expect(restored.result.current.runtime!.onStart(kitchen.id, kitchen.approach, false)).toBe(
      true,
    ),
  );
  act(() =>
    restored.result.current.onBoardAction({ type: "prepare-mushroom", id: "preserve-kitchen" }),
  );
  expect(loadActivityProgress(identity).mushrooms).toMatchObject({
    picked: 1,
    processed: 1,
    stored: 0,
  });
  act(() => restored.result.current.exit());
  const cellar = restored.result.current.runtime!.world.targets.find(
    (t) => t.id === "root-cellar",
  )!;
  act(() =>
    expect(restored.result.current.runtime!.onStart(cellar.id, cellar.approach, false)).toBe(true),
  );
  act(() =>
    restored.result.current.onBoardAction({
      type: "store-mushroom",
      id: "root-cellar",
      deposit: true,
    }),
  );
  expect(loadActivityProgress(identity).mushrooms).toMatchObject({
    picked: 1,
    processed: 1,
    stored: 1,
  });
  expect(loadActivityProgress("test-game-beta").mushrooms).toBeUndefined();
});

it("physical apple picking begins without a harvest, cancellation grants nothing, completion grants once and preserves the same garden save", () => {
  const { result } = renderHook(() =>
    useWorldActivities({ ...args, season: "autumn", animateOrchard: true }),
  );
  const orchard = result.current.runtime!.world.targets.find((t) => t.id === orchardAppleId)!;
  expect(orchard).toBeTruthy();
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, true)).toBe(false),
  );
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false)).toBe(true),
  );
  expect(result.current.runtime!.activeId).toBe(orchardAppleId);
  expect(result.current.board).toBeNull();
  expect(loadActivityProgress(identity).garden?.harvest[0] ?? 0).toBe(0);
  const staleCompletion = result.current.runtime!.onOrchardComplete!;
  const staleRun = result.current.runtime!.resetVersion;
  act(() => result.current.exit());
  act(() => staleCompletion(staleRun));
  expect(loadActivityProgress(identity).garden?.harvest[0] ?? 0).toBe(0);
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false)).toBe(true),
  );
  act(() => {
    staleCompletion(staleRun);
    expect(result.current.runtime!.isInputOwner(orchardAppleId)).toBe(true);
    const run = result.current.runtime!.resetVersion;
    result.current.runtime!.onOrchardComplete!(run);
    result.current.runtime!.onOrchardComplete!(run);
  });
  expect(result.current.runtime!.activeId).toBeNull();
  expect(loadActivityProgress(identity).garden?.harvest[0]).toBe(1);
  expect(loadActivityProgress(identity).garden?.plots[0]).toBe(1);
  // The already harvested tree opens the accessible chores panel instead of
  // creating a second physical recipe or another basket.
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false)).toBe(true),
  );
  expect(result.current.runtime!.activeId).toBe("seasonal-garden");
  expect(result.current.board?.session.id).toBe("seasonal-garden");
  expect(loadActivityProgress(identity).garden?.harvest[0]).toBe(1);
});

it("Jennie defaults to ground picking, can explicitly ask Johan, and both share the same one-basket harvest", () => {
  const { result } = renderHook(() =>
    useWorldActivities({
      ...args,
      season: "autumn",
      animateOrchard: true,
      characterId: "jennie",
    }),
  );
  const orchard = result.current.runtime!.world.targets.find((t) => t.id === orchardAppleId)!;
  expect(result.current.runtime!.orchardCanHelp).toBe(true);
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false)).toBe(true),
  );
  expect(result.current.runtime!.orchardMode).toBe("low");
  act(() => result.current.exit());
  expect(loadActivityProgress(identity).garden?.harvest[0] ?? 0).toBe(0);
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false, true)).toBe(
      true,
    ),
  );
  expect(result.current.runtime!.orchardMode).toBe("johan-help");
  const run = result.current.runtime!.resetVersion;
  act(() => result.current.runtime!.onOrchardComplete!(run));
  expect(loadActivityProgress(identity).garden?.harvest[0]).toBe(1);
  act(() =>
    expect(result.current.runtime!.onStart(orchardAppleId, orchard.approach, false, true)).toBe(
      true,
    ),
  );
  expect(result.current.runtime!.activeId).toBe("seasonal-garden");
  expect(loadActivityProgress(identity).garden?.harvest[0]).toBe(1);
});

it("non-residents cannot enter, perform or reset any farm interaction even through stale Canvas callbacks", () => {
  saveActivityProgress(identity, { schemaVersion: 1, completed: ["toy-gate"] });
  const { result, rerender } = renderHook((props) => useWorldActivities(props), {
    initialProps: { ...args, season: "autumn" as import("../domain/season").Season },
  });
  const stale = result.current.runtime!;
  const garden = stale.world.targets.find((t) => t.id === "seasonal-garden")!;
  expect(stale.discoveryEnabled).toBe(true);
  for (const id of ["hamna", "henny", "stella", "ture", null]) {
    rerender({ ...args, characterId: id, season: "autumn" });
    expect(result.current.runtime!.discoveryEnabled).toBe(false);
    for (const target of result.current.runtime!.world.targets)
      act(() =>
        expect(result.current.runtime!.onStart(target.id, target.approach, false)).toBe(false),
      );
    act(() => expect(stale.onStart(garden.id, garden.approach, false)).toBe(false));
    act(() => expect(result.current.tryStartNearest(garden.approach, false)).toBe(false));
    act(() => expect(result.current.openSideQuests()).toBe(false));
    act(() =>
      result.current.onBoardAction({ type: "enter", id: "seasonal-garden", season: "autumn" }),
    );
    act(() => result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 0 }));
    act(() => result.current.resetOptionalProgress());
    expect(result.current.board).toBeNull();
    expect(loadActivityProgress(identity)).toEqual({ schemaVersion: 1, completed: ["toy-gate"] });
  }
  rerender({ ...args, characterId: "jennie", season: "autumn" });
  act(() => expect(result.current.runtime!.onStart(garden.id, garden.approach, false)).toBe(true));
  act(() => result.current.onBoardAction({ type: "tend", id: "seasonal-garden", plot: 0 }));
  expect(loadActivityProgress(identity).garden?.harvest[0]).toBe(1);
});
