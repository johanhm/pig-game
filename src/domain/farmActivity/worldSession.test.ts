import { expect, it } from "vitest";
import { farmVehicleSite as site } from "../../content/world/farmVehicleSite";
import {
  acceptFarmFrame,
  boardFarmVehicle,
  decodeFarmVehicleSession,
  exitFarmVehicle,
  farmBoardStandoff,
  farmFrameFits,
  initialFarmVehicleSession,
} from "./worldSession";
import { beginTimeTrial } from "./timeTrial";
import { updateDelivery, type TractorObservation } from "./tow";
it("validates actual boarding, stationary local exit, session reload and forged activity frames", () => {
  let session = initialFarmVehicleSession(site);
  const standoff = farmBoardStandoff(site, session)!;
  expect(boardFarmVehicle(site, session, { x: 0, y: 0, z: 0 }, true)).toBe(session);
  expect(boardFarmVehicle(site, session, standoff, false)).toBe(session);
  session = boardFarmVehicle(site, session, standoff, true);
  expect(session.occupied).toBe(true);
  const observation: TractorObservation = {
    id: site.vehicleId,
    pose: session.tractor,
    occupied: true,
    speed: 0,
  };
  const loaded = updateDelivery(
    updateDelivery(session.delivery, { type: "attach", vehicle: observation }),
    { type: "load", vehicle: observation, route: site.deliveryRoute },
  );
  expect(loaded.trailer.cargo).toBe("hay");
  expect(farmFrameFits(site, session.tractor, loaded)).toBe(true);
  expect(
    acceptFarmFrame(site, session, {
      observation,
      activity: { delivery: loaded, race: null },
      engine: null,
    }),
  ).toBe(session);
  session = { ...session, delivery: loaded, race: beginTimeTrial(site.raceRoute, observation) };
  expect(exitFarmVehicle(site, { ...session, speed: 1 })).toBeNull();
  const reload = decodeFarmVehicleSession(JSON.parse(JSON.stringify(session)), site)!;
  expect(reload.occupied).toBe(false);
  expect(reload.delivery).toEqual(loaded);
  expect(reload.race?.phase).toBe("cancelled");
  const bad = { ...session, tractor: { position: { x: 1e6, y: 0, z: 0 }, yaw: 0 } };
  expect(decodeFarmVehicleSession(bad, site)).toBeNull();
  const wrong = {
    ...session,
    delivery: {
      ...loaded,
      trailer: { ...loaded.trailer, pose: { position: { x: 36, y: 0, z: -72 }, yaw: 0 } },
    },
  };
  expect(decodeFarmVehicleSession(wrong, site)).toBeNull();
  const exit = exitFarmVehicle(site, session)!;
  expect(exit.position).toEqual(standoff);
  expect(exit.session.occupied).toBe(false);
});
