import { describe, expect, it } from "vitest";
import { miningDriveInput } from "./miningDriveInput";

const neutral = { up: false, down: false, left: false, right: false };

describe("machine-relative mining input", () => {
  it("steers in place rather than accelerating unexpectedly", () => {
    const right = miningDriveInput({ ...neutral, right: true }, [0, 0, 1], 0);
    const left = miningDriveInput({ ...neutral, left: true }, [0, 0, 1], 0);
    expect(right.input.throttle).toBe(0);
    expect(left.input.throttle).toBe(0);
    expect(right.input.direction[0]).toBeLessThan(0);
    expect(left.input.direction[0]).toBeGreaterThan(0);
  });
  it("reverses steering as a car does when backing up", () => {
    const forwardLeft = miningDriveInput({ ...neutral, up: true, left: true }, [0, 0, 1], 0);
    const reverseLeft = miningDriveInput({ ...neutral, down: true, left: true }, [0, 0, 1], 0);
    const reverseRight = miningDriveInput({ ...neutral, down: true, right: true }, [0, 0, 1], 0);
    expect(forwardLeft.input.direction[0]).toBeGreaterThan(0);
    expect(reverseLeft.input.direction[0]).toBeCloseTo(-forwardLeft.input.direction[0]);
    expect(reverseRight.input.direction[0]).toBeCloseTo(forwardLeft.input.direction[0]);
    expect(reverseLeft.input.throttle).toBe(-1);
  });
  it("moves only while throttle is held and remembers yaw when vertical", () => {
    const forward = miningDriveInput({ ...neutral, up: true }, [0, -1, 0], Math.PI / 2);
    expect(forward.input.throttle).toBe(1);
    expect(forward.input.direction[0]).toBeCloseTo(1);
    expect(miningDriveInput({ ...neutral, down: true }, [1, 0, 0], 0).input.throttle).toBe(-1);
    expect(
      miningDriveInput({ ...neutral, up: true, down: true }, [1, 0, 0], 0).input.throttle,
    ).toBe(0);
  });
});
