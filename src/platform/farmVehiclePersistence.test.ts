import { expect, it } from "vitest";
import { farmVehicleSite as site } from "../content/world/farmVehicleSite";
import {
  boardFarmVehicle,
  farmBoardStandoff,
  initialFarmVehicleSession,
} from "../domain/farmActivity/worldSession";
import { updateDelivery, type TractorObservation } from "../domain/farmActivity/tow";
import { beginTimeTrial } from "../domain/farmActivity/timeTrial";
import {
  clearFarmVehicleSession,
  FARM_VEHICLE_SAVE_KEY,
  loadFarmVehicleSession,
  saveFarmVehicleSession,
  type FarmVehicleStorage,
} from "./farmVehiclePersistence";
const game = "johan-test-playthrough";
function memory() {
  const data = new Map<string, string>();
  const storage: FarmVehicleStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
  return { data, storage };
}
it("versioned occupied snapshot restores safely parked vehicle, attached cargo, cancelled timer and exact local player recovery", () => {
  const { storage, data } = memory();
  let session = initialFarmVehicleSession(site);
  const stand = farmBoardStandoff(site, session)!;
  session = boardFarmVehicle(site, session, stand, true);
  const vehicle: TractorObservation = {
    id: site.vehicleId,
    pose: session.tractor,
    speed: 0,
    occupied: true,
  };
  session = {
    ...session,
    delivery: updateDelivery(updateDelivery(session.delivery, { type: "attach", vehicle }), {
      type: "load",
      vehicle,
      route: site.deliveryRoute,
    }),
    race: beginTimeTrial(site.raceRoute, vehicle),
    speed: 2,
  };
  expect(saveFarmVehicleSession(site, game, session, storage)).toBe(true);
  expect(loadFarmVehicleSession(site, "different-game", storage)).toBeNull();
  const loaded = loadFarmVehicleSession(site, game, storage)!;
  expect(loaded.wasOccupied).toBe(true);
  expect(loaded.session.occupied).toBe(false);
  expect(loaded.session.speed).toBe(0);
  expect(loaded.session.tractor).toEqual(session.tractor);
  expect(loaded.session.delivery).toEqual(session.delivery);
  expect(loaded.session.race?.phase).toBe("cancelled");
  expect(loaded.playerRecoveryPosition).toEqual(stand);
  expect(
    saveFarmVehicleSession(
      site,
      game,
      {
        ...loaded.session,
        delivery: {
          ...loaded.session.delivery,
          completed: true,
          trailer: { ...loaded.session.delivery.trailer, cargo: "empty" },
        },
      },
      storage,
    ),
  ).toBe(true);
  const parked = loadFarmVehicleSession(site, game, storage)!;
  expect(parked.wasOccupied).toBe(false);
  expect(parked.playerRecoveryPosition).toBeNull();
  expect(parked.session.delivery.completed).toBe(true);
  data.set("main-game-save", "untouched");
  expect(clearFarmVehicleSession(storage)).toBe(true);
  expect(loadFarmVehicleSession(site, game, storage)).toBeNull();
  expect(data.get("main-game-save")).toBe("untouched");
});
it("corrupt/unversioned, out-of-bounds, mismatched and unavailable storage fail safely", () => {
  const { storage, data } = memory();
  for (const raw of [
    "{",
    "{}",
    JSON.stringify({ version: 9, gameIdentity: game, session: initialFarmVehicleSession(site) }),
    JSON.stringify({
      version: 1,
      gameIdentity: game,
      session: {
        ...initialFarmVehicleSession(site),
        tractor: { position: { x: 1e6, y: 0, z: 0 }, yaw: 0 },
      },
    }),
  ]) {
    data.set(FARM_VEHICLE_SAVE_KEY, raw);
    expect(loadFarmVehicleSession(site, game, storage)).toBeNull();
  }
  expect(
    saveFarmVehicleSession(site, game, { ...initialFarmVehicleSession(site), speed: NaN }, storage),
  ).toBe(false);
  const denied: FarmVehicleStorage = {
    getItem: () => {
      throw Error("denied");
    },
    setItem: () => {
      throw Error("quota");
    },
    removeItem: () => {
      throw Error("denied");
    },
  };
  expect(loadFarmVehicleSession(site, game, denied)).toBeNull();
  expect(saveFarmVehicleSession(site, game, initialFarmVehicleSession(site), denied)).toBe(false);
  expect(clearFarmVehicleSession(denied)).toBe(false);
});
