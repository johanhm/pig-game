import { workshopGeometry } from "./workshopGeometry";
import { workshopId, type WorldActivityId } from "../../../domain/activities/world";
import { rootCellarGeometry } from "./preservesGeometry";
import { cellarId, kitchenId, type PantryProgress } from "../../../domain/activities/pantry";
import { ToyBuilder } from "./toyGeometry";
const wood = "#b28a5e",
  cream = "#eee1bb",
  dark = "#5d4c38";
const H = Math.PI / 2;
/** Original one-mesh village activity stations. The real existing bench owns rest visuals. */
export function activityStationGeometry(
  id: WorldActivityId,
  pantry?: PantryProgress,
  storedMushrooms = 0,
) {
  if (id === workshopId) return workshopGeometry();
  if (id === cellarId) return rootCellarGeometry(pantry, storedMushrooms);
  if (id === kitchenId || id === "farm-shop" || id === "mushroom-forage") return null;
  const b = new ToyBuilder();
  if (id === "rest" || id === "giant-collection-ball" || id === "seasonal-garden") return null;
  const table = () => {
    b.box([1.25, 0.12, 0.87], wood, [0, 0.78, 0]);
    for (const x of [-0.49, 0.49])
      for (const z of [-0.31, 0.31]) b.box([0.12, 0.76, 0.12], dark, [x, 0.38, z]);
  };
  switch (id) {
    case "fika":
      table();
      b.cylinder(0.35, 0.34, 0.06, cream, [-0.12, 0.87, 0]);
      b.ring(0.18, 0.1, "#ca9154", [-0.16, 0.95, 0], [H, 0, 0]);
      b.cylinder(0.14, 0.11, 0.21, "#a34e43", [0.35, 0.96, 0.08]);
      b.ring(0.11, 0.035, "#a34e43", [0.51, 0.97, 0.08]);
      b.box([0.3, 0.07, 0.45], "#cc9175", [-0.45, 0.87, 0.02]);
      break;
    case "squeaky-drawer":
      b.box([1.15, 0.84, 0.72], wood, [0, 0.44, 0]);
      for (let i = 0; i < 3; i++) {
        const y = 0.2 + i * 0.26;
        b.box([1.07, 0.23, 0.08], i % 2 ? "#c6a678" : "#b99568", [0, y, 0.38]);
        b.ring(0.085, 0.028, dark, [0, y, 0.44]);
      }
      b.ellipsoid([0.15, 0.13, 0.22], "#e6bf4b", [0, 0.96, 0]);
      b.ellipsoid([0.11, 0.12, 0.11], "#e6bf4b", [0, 1.1, 0.14]);
      b.ellipsoid([0.095, 0.035, 0.1], "#d9923d", [0, 1.08, 0.24]);
      break;
    case "toy-ball-target":
      table();
      b.box([0.76, 0.05, 0.76], "#819b66", [0, 0.87, 0]);
      for (let i = -2; i <= 2; i++) {
        b.box([0.012, 0.01, 0.74], cream, [i * 0.15, 0.905, 0]);
        b.box([0.74, 0.01, 0.012], cream, [0, 0.905, i * 0.15]);
      }
      b.ellipsoid([0.08, 0.08, 0.08], "#548dae", [-0.3, 0.99, 0]);
      b.ellipsoid([0.065, 0.055, 0.065], "#6e746c", [-0.15, 0.96, -0.15])
        .ellipsoid([0.065, 0.055, 0.065], "#6e746c", [0, 0.96, 0])
        .ellipsoid([0.065, 0.055, 0.065], "#6e746c", [0.15, 0.96, 0.15]);
      b.box([0.12, 0.02, 0.12], "#e4b54e", [0.3, 0.92, 0]);
      break;
    case "balance-scale":
      table();
      b.cylinder(0.055, 0.16, 0.51, dark, [0, 1.1, 0]).box(
        [0.86, 0.07, 0.07],
        "#b98b51",
        [0, 1.34, 0],
      );
      for (const x of [-0.36, 0.36])
        b.cylinder(0.015, 0.015, 0.29, dark, [x, 1.17, 0]).cylinder(0.2, 0.14, 0.08, cream, [
          x,
          1.0,
          0,
        ]);
      for (let i = 0; i < 3; i++)
        b.cylinder(0.07 + i * 0.014, 0.08 + i * 0.014, 0.12 + i * 0.04, "#7d8b8b", [
          -0.25 + i * 0.23,
          0.94,
          0.27,
        ]);
      break;
    case "toy-gate":
      table();
      for (const x of [-0.36, 0.36]) b.box([0.1, 0.48, 0.12], "#b86d59", [x, 1.08, 0]);
      b.box([0.82, 0.09, 0.13], wood, [0, 1.31, 0]);
      for (let i = 0; i < 3; i++)
        b.box([0.18, 0.18, 0.18], ["#6c9e8a", "#ce8d67", "#cbb451"][i], [
          -0.23 + i * 0.23,
          0.99,
          0.02,
        ]);
      break;
  }
  return b.finish();
}
