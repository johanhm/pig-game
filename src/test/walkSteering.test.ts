import { chooseWalkAxis, observeWalkAxis } from "./walkSteering";

describe("real walking test steering", () => {
  it("routes around the traffic blocker observed in root physical-walk trace", () => {
    // CI 53302891754: the player remained at x=-75.533, z=-127.364 with
    // two failed 'a' presses. A traffic car visibly occupied the desired lane.
    const target = { x: -76.5, z: -127.5 };
    const residual = { x: target.x - -75.533, z: target.z - -127.364 };
    let stalls = { x: 0, z: 0 };
    for (let i = 0; i < 2; i++) {
      expect(chooseWalkAxis(residual, stalls)).toEqual({ kind: "move", axis: "x" });
      stalls = observeWalkAxis(stalls, "x", residual.x, residual.x);
    }
    // z residual 0.136m was already inside 0.22m clearance. Previously the
    // fallback tried 'w', overshot to z=-127.764, then 's' back, endlessly
    // resetting the real x stall. Preserve the existing WalkingBlocked path.
    expect(chooseWalkAxis(residual, stalls)).toEqual({ kind: "blocked", axis: "x" });
  });
  it("does not erase a blocked axis through oscillating orthogonal motion", () => {
    const targetZ = -127.5;
    const first = targetZ - -127.364,
      second = targetZ - -127.764;
    const overshot = observeWalkAxis({ x: 2, z: 0 }, "z", first, second);
    expect(overshot).toEqual({ x: 2, z: 1 });
    expect(chooseWalkAxis({ x: -0.967, z: second }, overshot)).toEqual({ kind: "move", axis: "z" });
    const recentered = observeWalkAxis(overshot, "z", second, first);
    expect(recentered).toEqual({ x: 2, z: 0 });
    expect(chooseWalkAxis({ x: -0.967, z: first }, recentered)).toEqual({
      kind: "blocked",
      axis: "x",
    });
  });
  it("still recentres a genuine off-axis residual and resets only meaningful progress", () => {
    expect(chooseWalkAxis({ x: 8, z: 0.28 }, { x: 0, z: 1 })).toEqual({ kind: "move", axis: "z" });
    const straight = observeWalkAxis({ x: 0, z: 1 }, "z", 0.28, 0.21);
    expect(straight).toEqual({ x: 0, z: 0 });
    expect(chooseWalkAxis({ x: 8, z: 0.21 }, straight)).toEqual({ kind: "move", axis: "x" });
    expect(observeWalkAxis({ x: 1, z: 1 }, "x", 8, 7.6)).toEqual({ x: 0, z: 1 });
  });
  it("still tries the other genuine cardinal residual when a correction is blocked", () => {
    expect(chooseWalkAxis({ x: -5, z: 0.4 }, { x: 0, z: 2 })).toEqual({ kind: "move", axis: "x" });
    expect(chooseWalkAxis({ x: -5, z: 0.4 }, { x: 2, z: 2 })).toEqual({
      kind: "blocked",
      axis: "z",
    });
  });
});
