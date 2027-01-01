import { clockDayPhase, gameDayAt, nextMorning, seasonAt } from "../season";
import { farmhouseWorld, type FarmhouseLayout } from "./farmhouse";
import { bedApproach, nearHomeBed } from "./sleep";
const house: FarmhouseLayout = {
  origin: { x: 10, y: 2, z: 5 },
  yaw: Math.PI / 2,
  bounds: { minX: 8, maxX: 12, minZ: 2, maxZ: 7 },
  name: "Äppelgläntan",
};
it("only the safe aisle beside the bed permits sleep, not outside or in the kitchen", () => {
  const near = farmhouseWorld(house, bedApproach);
  expect(nearHomeBed(house, near, false)).toBe(true);
  expect(nearHomeBed(house, near, true)).toBe(false);
  expect(nearHomeBed(undefined, near, false)).toBe(false);
  expect(nearHomeBed(house, farmhouseWorld(house, { x: 0, y: 0, z: -0.16 }), false)).toBe(false);
  expect(nearHomeBed(house, farmhouseWorld(house, { x: 1.9, y: 0, z: -0.65 }), false)).toBe(false);
  expect(nearHomeBed(house, { ...near, y: near.y + 1 }, false)).toBe(false);
});
it("sleep advances only to the next morning from evening or night, never repeats a day", () => {
  expect(nextMorning(0)).toBeNull();
  expect(nextMorning(40)).toBeNull();
  expect(nextMorning(80)).toBe(180);
  expect(nextMorning(140)).toBe(180);
  expect(nextMorning(165)).toBeNull();
  expect(clockDayPhase(180)).toBe("morning");
  expect(gameDayAt(161)).toBe(1);
  expect(gameDayAt(162)).toBe(2);
  expect(gameDayAt(180)).toBe(2);
  expect(nextMorning(260)).toBe(360);
  expect(gameDayAt(360)).toBe(3);
  expect(seasonAt(430)).toBe("summer");
  expect(seasonAt(nextMorning(430)!)).toBe("autumn");
});
