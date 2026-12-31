import { expect, it } from "vitest";
import {
  createDelivery,
  posePoint,
  updateDelivery,
  TRACTOR_HITCH,
  TRAILER_HITCH,
  type TractorObservation,
} from "./tow";
import { beginTimeTrial, advanceTimeTrial, type TimeTrialRoute } from "./timeTrial";
const v = (z: number, x = 0, yaw = 0, speed = 0, occupied = true): TractorObservation => ({
  id: "tractor",
  pose: { position: { x, y: 0, z }, yaw },
  speed,
  occupied,
});
const position = (z: number) => ({ x: 0, y: 0, z });
it("only hitches a nearby stationary tractor, keeps exact hitch alignment, loads and delivers once", () => {
  let state = createDelivery({ position: position(-4.49), yaw: 0 })!;
  expect(updateDelivery(state, { type: "attach", vehicle: v(10) })).toBe(state);
  expect(updateDelivery(state, { type: "attach", vehicle: v(0, 0, 0, 3) })).toBe(state);
  expect(updateDelivery(state, { type: "attach", vehicle: v(0, 0, 0, 0, false) })).toBe(state);
  state = updateDelivery(state, { type: "attach", vehicle: v(0) });
  expect(state.trailer.attachedTo).toBe("tractor");
  const trip = v(2, 1, 0.4, 2);
  state = updateDelivery(state, { type: "move", vehicle: trip });
  const a = posePoint(trip.pose, TRACTOR_HITCH),
    b = posePoint(state.trailer.pose, TRAILER_HITCH);
  expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-8);
  expect(updateDelivery(state, { type: "detach", vehicle: trip })).toBe(state);
  const stationary = { ...trip, speed: 0 },
    route = {
      load: { center: state.trailer.pose.position, radius: 1 },
      drop: { center: position(20), radius: 2 },
    };
  expect(updateDelivery(state, { type: "deliver", vehicle: stationary, route })).toBe(state);
  state = updateDelivery(state, { type: "load", vehicle: stationary, route });
  expect(state.trailer.cargo).toBe("hay");
  expect(updateDelivery(state, { type: "deliver", vehicle: stationary, route })).toBe(state);
  state = updateDelivery(state, { type: "move", vehicle: v(24.49) });
  state = updateDelivery(state, { type: "deliver", vehicle: v(24.49), route });
  expect(state.completed).toBe(true);
  expect(state.trailer.cargo).toBe("empty");
  expect(updateDelivery(state, { type: "deliver", vehicle: v(24.49), route })).toBe(state);
  state = updateDelivery(state, { type: "detach", vehicle: v(24.49) });
  expect(state.trailer.attachedTo).toBeNull();
  expect(updateDelivery(state, { type: "move", vehicle: v(26) })).toBe(state);
});
it("enforces ordered circuit checkpoints and rejects on-foot/teleport cheating", () => {
  const route: TimeTrialRoute = {
    id: "field-loop",
    start: { center: position(0), radius: 1 },
    checkpoints: [
      { id: "a", center: position(2), radius: 0.3 },
      { id: "b", center: position(4), radius: 0.3 },
      { id: "finish", center: position(0), radius: 0.3 },
    ],
  };
  expect(beginTimeTrial(route, v(4))).toBeNull();
  expect(beginTimeTrial(route, v(0, 0, 0, 0, false))).toBeNull();
  let race = beginTimeTrial(route, v(0))!;
  expect(advanceTimeTrial(race, route, v(100), 0.04).phase).toBe("cancelled");
  expect(advanceTimeTrial(race, route, v(0, 0, 0, 0, false), 0.04).phase).toBe("cancelled");
  race = advanceTimeTrial(race, route, v(3), 0.1);
  expect(race.cleared).toBe(1);
  race = advanceTimeTrial(race, route, v(4), 0.1);
  expect(race.cleared).toBe(2);
  race = advanceTimeTrial(race, route, v(2), 0.1);
  expect(race.cleared).toBe(2);
  race = advanceTimeTrial(race, route, v(0), 0.1);
  expect(race.phase).toBe("finished");
  expect(race.elapsedMs).toBe(400);
  expect(advanceTimeTrial(race, route, v(0), 10)).toBe(race);
});

it("does not allow overlapping consecutive gates or instant completion while stationary at start", () => {
  const bad: TimeTrialRoute = {
    id: "overlap",
    start: { center: position(0), radius: 1 },
    checkpoints: [
      { id: "near", center: position(0.5), radius: 1 },
      { id: "finish", center: position(0), radius: 1 },
    ],
  };
  expect(beginTimeTrial(bad, v(0))).toBeNull();
  const good: TimeTrialRoute = {
    id: "ordered",
    start: { center: position(0), radius: 0.5 },
    checkpoints: [
      { id: "near", center: position(3), radius: 0.4 },
      { id: "finish", center: position(0), radius: 0.4 },
    ],
  };
  const start = beginTimeTrial(good, v(0))!;
  expect(advanceTimeTrial(start, good, v(0), 0.1).cleared).toBe(0);
  expect(advanceTimeTrial(start, good, v(0), Infinity)).toBe(start);
});
