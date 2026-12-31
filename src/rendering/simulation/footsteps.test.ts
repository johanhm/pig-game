import { describe, expect, it } from "vitest";
import { advanceFootsteps, initialFootstepState } from "./footsteps";
describe("distance-driven footsteps", () => {
  it("gives equivalent counts at 30 and 120 fps and does not sound during idle/vehicle/teleport", () => {
    const simulate = (fps: number) => {
      let state = initialFootstepState;
      let count = 0;
      for (let frame = 0; frame < fps * 5; frame++) {
        const result = advanceFootsteps(state, 3.5 / fps, frame / fps, true);
        state = result.state;
        count += Number(result.emit);
      }
      return count;
    };
    expect(simulate(30)).toBe(simulate(120));
    expect(simulate(60)).toBe(22);
    expect(advanceFootsteps(initialFootstepState, 0, 0, true).emit).toBe(false);
    expect(advanceFootsteps(initialFootstepState, 1, 0, false).emit).toBe(false);
    expect(advanceFootsteps(initialFootstepState, 15, 0, true).emit).toBe(false);
  });
});
