import { describe, expect, it, vi } from "vitest";
import {
  attachWalkingCameraInput,
  followCameraPosition,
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

  it("carries a walking or driving camera with its target even on a slow rendering frame", () => {
    const offset = { x: 0, y: 6.8, z: 12.5 };
    const position = { x: 10, y: 2, z: 20 };
    for (const mode of ["walking", "vehicle:ow-volvo", "farm", "drill", "rocket"]) {
      const initial = { mode, position };
      const camera = followCameraPosition(position, null, initial, offset, 0.1, 1 / 60);
      const moved = { mode, position: { x: 12, y: 2.5, z: 17 } };
      expect(followCameraPosition(camera, initial, moved, offset, 0.1, 1 / 8)).toEqual({
        x: 12,
        y: 9.3,
        z: 29.5,
      });
    }
  });

  it("smooths changed orbit framing equally over real time at different frame rates", () => {
    const anchor = { mode: "walking", position: { x: 0, y: 0, z: 0 } };
    const camera = { x: 0, y: 6.8, z: 12.5 };
    const changed = { x: 12.5, y: 6.8, z: 0 };
    const fast = Array.from({ length: 10 }).reduce<typeof camera>(
      (pos) => followCameraPosition(pos, anchor, anchor, changed, 0.1, 1 / 60),
      camera,
    );
    const slow = followCameraPosition(camera, anchor, anchor, changed, 0.1, 10 / 60);
    expect(fast.x).toBeCloseTo(slow.x);
    expect(fast.z).toBeCloseTo(slow.z);
    expect(slow.x).toBeGreaterThan(0);
    expect(slow.x).toBeLessThan(changed.x);
  });

  it("snaps to a distant recovery teleport and smoothly transitions to a different local subject", () => {
    const old = { mode: "walking", position: { x: 0, y: 0, z: 0 } };
    const offset = { x: 0, y: 6.8, z: 12.5 };
    const recovered = { mode: "walking", position: { x: 120, y: 3, z: -100 } };
    const next = followCameraPosition(offset, old, recovered, offset, 0.1, 1 / 60);
    expect(next).toEqual({ x: 120, y: 9.8, z: -87.5 });
    const closeVehicle = { mode: "vehicle:ow-volvo", position: { x: 122, y: 3, z: -100 } };
    const transition = followCameraPosition(next, recovered, closeVehicle, offset, 0.1, 1 / 60);
    expect(transition.x).toBeGreaterThan(next.x);
    expect(transition.x).toBeLessThan(closeVehicle.position.x);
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
