import { boardRocket, advanceRocket } from "./flight";
import { rocketSound } from "./flightSound";

it("gives the fictional flight distinct ascent/descent rumble and stops on pause or exit", () => {
  const position = { x: 1, y: 1, z: 1 };
  const boarding = boardRocket({ entityId: "x", position, exitPosition: position }, position)!;
  expect(rocketSound(boarding, false).active).toBe(false);
  const ascent = advanceRocket(boarding, { type: "launch" });
  expect(rocketSound(ascent, false).active).toBe(true);
  expect(rocketSound({ ...ascent, progress: 0.9 }, false).rpm).toBeGreaterThan(
    rocketSound(ascent, false).rpm!,
  );
  expect(rocketSound({ ...ascent, phase: "return", progress: 0.1 }, false).rpm).toBeLessThan(
    rocketSound({ ...ascent, progress: 0.9 }, false).rpm!,
  );
  expect(rocketSound(ascent, true).active).toBe(false);
  expect(rocketSound(null, false).active).toBe(false);
});
