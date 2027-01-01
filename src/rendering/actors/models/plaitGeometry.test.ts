import { expect, it } from "vitest";
import { PLAIT_CROSSINGS, threeStrandPlait } from "./plaitGeometry";

it("alternates real over/under adjacent strand swaps down the braid rather than spiraling", () => {
  const strands = threeStrandPlait(
    [
      [0, 0, 0],
      [0, -0.4, 0],
      [0, -0.8, 0],
    ],
    1,
  );
  const order = [0, 1, 2];
  for (let step = 0; step < PLAIT_CROSSINGS; step++) {
    const outer = step % 2 ? 2 : 0;
    const over = order[outer],
      under = order[1],
      stationary = order[2 - outer];
    const a = step * 2,
      b = a + 1,
      c = a + 2;
    expect(strands[over].points[b][0]).toBeCloseTo(strands[under].points[b][0], 5);
    expect(strands[over].points[b][2]).toBeGreaterThan(0.01);
    expect(strands[under].points[b][2]).toBeLessThan(-0.009);
    expect(strands[stationary].points[b][2]).toBeCloseTo(0);
    expect(Math.sign(strands[over].points[a][0] - strands[under].points[a][0])).toBe(
      -Math.sign(strands[over].points[c][0] - strands[under].points[c][0]),
    );
    [order[outer], order[1]] = [order[1], order[outer]];
  }
});
