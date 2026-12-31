import { expect, it } from "vitest";
import { farmVehicleSite as site } from "../../content/world/farmVehicleSite";
import {
  acceptFarmFrame,
  boardFarmVehicle,
  farmBoardStandoff,
  farmFrameFits,
  initialFarmVehicleSession,
  type FarmVehicleSession,
} from "../../domain/farmActivity/worldSession";
import { beginTimeTrial } from "../../domain/farmActivity/timeTrial";
import {
  posePoint,
  updateDelivery,
  TRACTOR_HITCH,
  TRAILER_HITCH,
} from "../../domain/farmActivity/tow";
import { createFarmLocalVehicle, stepFarmWorldVehicle } from "./farmWorldVehicle";
import { tractorObservation } from "./farmVehicleActivity";
const clear = { up: false, down: false, left: false, right: false, handbrake: false };
function boarded() {
  const session = initialFarmVehicleSession(site);
  return boardFarmVehicle(site, session, farmBoardStandoff(site, session)!, true);
}
it("rolls back any out-of-field frame while preserving exact tractor/trailer hitch and cargo", () => {
  let session = boarded();
  const vehicle = createFarmLocalVehicle(session),
    observation = tractorObservation(site.vehicleId, vehicle, true);
  session = {
    ...session,
    delivery: updateDelivery(
      updateDelivery(session.delivery, { type: "attach", vehicle: observation }),
      { type: "load", vehicle: observation, route: site.deliveryRoute },
    ),
  };
  for (let i = 0; i < 350; i++) {
    const result = stepFarmWorldVehicle(site, vehicle, session, { ...clear, up: true }, 0.04);
    session = acceptFarmFrame(site, session, result);
    expect(farmFrameFits(site, session.tractor, session.delivery)).toBe(true);
    const a = posePoint(session.tractor, TRACTOR_HITCH),
      b = posePoint(session.delivery.trailer.pose, TRAILER_HITCH);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-8);
  }
  expect(session.tractor.position.z).toBeGreaterThan(-65);
  expect(session.tractor.position.z).toBeLessThan(-57);
  expect(session.speed).toBe(0);
  expect(session.delivery.trailer.cargo).toBe("hay");
});
it("drives the actual authored rectangular race using unchanged arcade steering, without crossing field boundaries", () => {
  let session: FarmVehicleSession = boarded();
  const vehicle = createFarmLocalVehicle(session);
  session = {
    ...session,
    race: beginTimeTrial(site.raceRoute, tractorObservation(site.vehicleId, vehicle, true)),
  };
  let iterations = 0;
  for (; iterations < 3000 && session.race?.phase === "running"; iterations++) {
    const gate = site.raceRoute.checkpoints[session.race.cleared],
      p = session.tractor.position;
    const desired = Math.atan2(gate.center.x - p.x, gate.center.z - p.z),
      diff = Math.atan2(
        Math.sin(desired - session.tractor.yaw),
        Math.cos(desired - session.tractor.yaw),
      );
    const targetSpeed = Math.abs(diff) > 0.45 ? 1.6 : 2.8;
    const frame = stepFarmWorldVehicle(
      site,
      vehicle,
      session,
      {
        ...clear,
        up: session.speed < targetSpeed,
        down: session.speed > targetSpeed + 0.3,
        left: diff > 0.05,
        right: diff < -0.05,
      },
      0.04,
    );
    session = acceptFarmFrame(site, session, frame);
    expect(farmFrameFits(site, session.tractor, session.delivery)).toBe(true);
  }
  expect(session.race?.phase, JSON.stringify({ iterations, session })).toBe("finished");
  expect(session.race?.cleared).toBe(site.raceRoute.checkpoints.length);
});

it("the authored hay-delivery destination is reachable with loaded trailer and actual steering", () => {
  let session = boarded();
  const vehicle = createFarmLocalVehicle(session),
    initial = tractorObservation(site.vehicleId, vehicle, true);
  session = {
    ...session,
    delivery: updateDelivery(
      updateDelivery(session.delivery, { type: "attach", vehicle: initial }),
      { type: "load", vehicle: initial, route: site.deliveryRoute },
    ),
  };
  expect(session.delivery.trailer.cargo).toBe("hay");
  const targets = [
    { x: 35, z: -62 },
    { x: 43.7, z: -59.6 },
  ];
  for (const target of targets) {
    let arrived = false;
    for (let i = 0; i < 2000; i++) {
      const p = session.tractor.position;
      if (Math.hypot(target.x - p.x, target.z - p.z) < 0.65) {
        arrived = true;
        break;
      }
      const desired = Math.atan2(target.x - p.x, target.z - p.z),
        diff = Math.atan2(
          Math.sin(desired - session.tractor.yaw),
          Math.cos(desired - session.tractor.yaw),
        ),
        targetSpeed = Math.abs(diff) > 0.45 ? 1.5 : 2.5;
      session = acceptFarmFrame(
        site,
        session,
        stepFarmWorldVehicle(
          site,
          vehicle,
          session,
          {
            ...clear,
            up: session.speed < targetSpeed,
            down: session.speed > targetSpeed + 0.3,
            left: diff > 0.05,
            right: diff < -0.05,
          },
          0.04,
        ),
      );
      expect(farmFrameFits(site, session.tractor, session.delivery)).toBe(true);
    }
    expect(arrived, JSON.stringify(session)).toBe(true);
  }
  for (let i = 0; i < 100 && session.speed > 0.22; i++)
    session = acceptFarmFrame(
      site,
      session,
      stepFarmWorldVehicle(site, vehicle, session, { ...clear, handbrake: true }, 0.04),
    );
  const delivered = updateDelivery(session.delivery, {
    type: "deliver",
    vehicle: tractorObservation(site.vehicleId, vehicle, true),
    route: site.deliveryRoute,
  });
  expect(delivered.completed, JSON.stringify(session)).toBe(true);
  expect(delivered.trailer.cargo).toBe("empty");
});
