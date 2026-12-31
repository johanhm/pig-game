import { useLayoutEffect, useRef } from "react";
import type { PlaygroundInput } from "../../domain/playground/types";
/** Only active playground owns these keys. Parent pauses ordinary world controls. */
export function usePlaygroundKeyboard(
  active: boolean,
  onExit: () => void,
  onReset: () => void,
  ownsInput: () => boolean,
) {
  const held = useRef(new Set<string>());
  const latest = useRef({ onExit, onReset, ownsInput });
  useLayoutEffect(() => {
    latest.current = { onExit, onReset, ownsInput };
  });
  // The decor (and its marker) is already mounted nearby before a player
  // enters. DOM and Canvas commit separately: the synchronous lease can be
  // acquired before the active prop arrives. Do NOT discard an early key when
  // active turns true, or wait for that prop to start listening.
  useLayoutEffect(() => {
    if (!active && !latest.current.ownsInput()) held.current.clear();
  }, [active]);
  useLayoutEffect(() => {
    const keys = held.current;
    const moving = ["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"];
    function down(event: KeyboardEvent) {
      if (!latest.current.ownsInput()) {
        keys.clear();
        return;
      }
      const key = event.key.toLowerCase();
      if (
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)))
      )
        return;
      if (moving.includes(key)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        keys.add(key);
      } else if (["escape", "e", "r"].includes(key) && !event.repeat) {
        event.preventDefault();
        event.stopImmediatePropagation();
        keys.clear();
        if (key === "r") latest.current.onReset();
        else latest.current.onExit();
      }
    }
    function up(event: KeyboardEvent) {
      if (!latest.current.ownsInput()) {
        keys.clear();
        return;
      }
      const key = event.key.toLowerCase();
      if (moving.includes(key)) {
        keys.delete(key);
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    function clear() {
      keys.clear();
    }
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      keys.clear();
    };
  }, []);
  return held;
}
export function combinedPlaygroundInput(
  keys: ReadonlySet<string>,
  touch: PlaygroundInput,
): PlaygroundInput {
  const x =
    Number(keys.has("d") || keys.has("arrowright")) -
    Number(keys.has("a") || keys.has("arrowleft"));
  const z =
    Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
  return { x: Math.max(-1, Math.min(1, x + touch.x)), z: Math.max(-1, Math.min(1, z + touch.z)) };
}
