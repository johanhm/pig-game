import type { WorldBounds } from "../../domain/model";
import type { FarmVehicleSite } from "../../domain/farmActivity/worldSession";
import { farmTractorPhysics } from "./farmVehiclePhysics";
const pos = (x: number, z: number) => ({ x, y: 0, z });
export const farmVehicleReservation: WorldBounds = {
  minX: 28.03,
  maxX: 49.95,
  minZ: -75,
  maxZ: -55,
};
/** East field adjoining Solgläntan, entirely between existing lattice roads. */
export const farmVehicleSite: FarmVehicleSite = {
  vehicleId: "sol-field-tractor",
  boardId: "activity.tractor.board",
  field: { minX: 29, maxX: 49, minZ: -75, maxZ: -55 },
  home: { position: pos(35, -68), yaw: 0 },
  trailerHome: { position: pos(35, -72.49), yaw: 0 },
  hayPickupDisplay: [
    [28.52, 0, -73.25],
    [28.52, 0, -71.9],
  ],
  hayDropDisplay: [
    [49.475, 0, -60.25],
    [49.475, 0, -58.9],
  ],
  deliveryRoute: {
    load: { center: pos(35, -72.49), radius: 2.6 },
    drop: { center: pos(40.5, -59.5), radius: 3.0 },
  },
  raceRoute: {
    id: "sol-field-loop",
    start: { center: pos(35, -68), radius: 2.1 },
    checkpoints: [
      { id: "southwest", center: pos(35, -59), radius: 2.0 },
      { id: "southeast", center: pos(44, -59), radius: 2.0 },
      { id: "northeast", center: pos(44, -70), radius: 2.0 },
      { id: "finish", center: pos(35, -68), radius: 2.0 },
    ],
  },
  physics: farmTractorPhysics,
};
