import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { combinedPlaygroundInput, usePlaygroundKeyboard } from "./activityInput";
const zero = { x: 0, z: 0 };
function key(type: "keydown" | "keyup", value: string, extra: KeyboardEventInit = {}) {
  const event = new KeyboardEvent(type, { key: value, bubbles: true, cancelable: true, ...extra });
  act(() => window.dispatchEvent(event));
  return event;
}

describe("nearby playground captures the synchronous input lease", () => {
  it("captures one eager keydown after lease acquisition but before Canvas active commit, with no repeat required", () => {
    let lease = false;
    const onExit = vi.fn(),
      onReset = vi.fn(),
      owns = () => lease;
    const { result, rerender, unmount } = renderHook(
      ({ active }) => usePlaygroundKeyboard(active, onExit, onReset, owns),
      { initialProps: { active: false } },
    );
    expect(key("keydown", "a").defaultPrevented).toBe(false);
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual(zero);
    lease = true; // App start synchronously grants ownership, R3F still inactive.
    expect(key("keydown", "a").defaultPrevented).toBe(true);
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual({ x: -1, z: 0 });
    rerender({ active: true });
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual({ x: -1, z: 0 });
    expect(key("keyup", "a").defaultPrevented).toBe(true);
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual(zero);
    unmount();
    expect(key("keydown", "a").defaultPrevented).toBe(false);
  });
  it("keeps held keys across callback identity change, clears on reset/exit and ignores stale active props after lease revoked", () => {
    let lease = true;
    const oldExit = vi.fn(),
      oldReset = vi.fn(),
      newExit = vi.fn(),
      newReset = vi.fn();
    const { result, rerender } = renderHook(
      ({ active, onExit, onReset, owns }) => usePlaygroundKeyboard(active, onExit, onReset, owns),
      {
        initialProps: { active: true, onExit: oldExit, onReset: oldReset, owns: () => lease },
      },
    );
    key("keydown", "w");
    rerender({ active: true, onExit: newExit, onReset: newReset, owns: () => lease });
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual({ x: 0, z: -1 });
    key("keydown", "r");
    expect(newReset).toHaveBeenCalledTimes(1);
    expect(oldReset).not.toHaveBeenCalled();
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual(zero);
    key("keydown", "d");
    key("keydown", "Escape");
    expect(newExit).toHaveBeenCalledTimes(1);
    expect(oldExit).not.toHaveBeenCalled();
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual(zero);
    lease = false; // App exited but Canvas still displays old active=true.
    expect(key("keydown", "d").defaultPrevented).toBe(false);
    expect(combinedPlaygroundInput(result.current.current, zero)).toEqual(zero);
    rerender({ active: false, onExit: newExit, onReset: newReset, owns: () => lease });
    expect(result.current.current.size).toBe(0);
  });
  it("clears on lost focus, visibility change and release while updates are pending; modifier keys never capture", () => {
    const { result } = renderHook(() => usePlaygroundKeyboard(false, vi.fn(), vi.fn(), () => true));
    expect(key("keydown", "a", { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(result.current.current.size).toBe(0);
    key("keydown", "ArrowLeft");
    expect(result.current.current.has("arrowleft")).toBe(true);
    act(() => window.dispatchEvent(new Event("blur")));
    expect(result.current.current.size).toBe(0);
    key("keydown", "ArrowUp");
    act(() => document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current.current.size).toBe(0);
    key("keydown", "s");
    key("keyup", "s");
    expect(result.current.current.size).toBe(0);
  });
});
