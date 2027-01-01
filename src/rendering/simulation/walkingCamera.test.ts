import { describe, expect, it, vi } from "vitest";
import {
  attachWalkingCameraInput,
  initialWalkingCameraOrbit,
  rotateWalkingCamera,
  rotateWalkingVector,
  walkingCameraOffset,
} from "./walkingCamera";

describe("walking camera", () => {
  it("preserves the original camera at zero yaw and makes input camera-relative after a turn", () => {
    const start = walkingCameraOffset(6.8, 12.5, initialWalkingCameraOrbit);
    expect(start.y).toBeCloseTo(6.8);
    expect(start.z).toBeCloseTo(12.5);
    const orbit = rotateWalkingCamera(initialWalkingCameraOrbit, Math.PI / 2, 0);
    const offset = walkingCameraOffset(6.8, 12.5, orbit);
    expect(offset.x).toBeCloseTo(12.5);
    expect(offset.z).toBeCloseTo(0);
    const forward = rotateWalkingVector({ x: 0, y: 0, z: -1 }, orbit.yaw);
    expect(forward.x).toBeCloseTo(-1);
    expect(forward.z).toBeCloseTo(0);
    const right = rotateWalkingVector({ x: 1, y: 0, z: 0 }, orbit.yaw);
    expect(right.z).toBeCloseTo(-1);
    expect(orbit.revision).toBe(1);
  });

  it("supports unlimited rotation and bounds vertical tilt above the avatar", () => {
    const orbit = rotateWalkingCamera(initialWalkingCameraOrbit, 100 * Math.PI + 0.4, -99);
    expect(orbit.yaw).toBeCloseTo(0.4);
    expect(walkingCameraOffset(6.8, 12.5, orbit).y).toBeGreaterThan(0);
    const upper = rotateWalkingCamera(orbit, 0, 100);
    expect(walkingCameraOffset(6.8, 12.5, upper).y).toBeLessThan(Math.hypot(6.8, 12.5));
    expect(upper.revision).toBe(1);
  });

  it("distinguishes tap from drag, ignores additional pointers, and suppresses only the drag click", () => {
    const canvas = document.createElement("canvas");
    document.body.append(canvas);
    const clicked = vi.fn();
    document.body.addEventListener("click", clicked);
    const rotate = vi.fn();
    let enabled = true;
    const cleanup = attachWalkingCameraInput(canvas, () => enabled, rotate);
    const pointer = (kind: string, id: number, x: number, y: number) => {
      const event = new MouseEvent(kind, {
        bubbles: true,
        cancelable: true,
        clientX: x,
        clientY: y,
      });
      Object.defineProperty(event, "pointerId", { value: id });
      canvas.dispatchEvent(event);
    };
    const click = () =>
      canvas.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    try {
      pointer("pointerdown", 1, 100, 100);
      pointer("pointermove", 1, 103, 100);
      pointer("pointerup", 1, 103, 100);
      click();
      expect(rotate).not.toHaveBeenCalled();
      expect(clicked).toHaveBeenCalledTimes(1);

      pointer("pointerdown", 1, 100, 100);
      pointer("pointermove", 2, 300, 100);
      expect(rotate).not.toHaveBeenCalled();
      pointer("pointermove", 1, 120, 110);
      expect(rotate).toHaveBeenCalledWith(-0.16, 0.06);
      pointer("pointerup", 1, 120, 110);
      click();
      expect(clicked).toHaveBeenCalledTimes(1);
      click();
      expect(clicked).toHaveBeenCalledTimes(2);

      enabled = false;
      pointer("pointerdown", 3, 100, 100);
      pointer("pointermove", 3, 200, 200);
      expect(rotate).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
      document.body.removeEventListener("click", clicked);
      canvas.remove();
    }
  });
});
