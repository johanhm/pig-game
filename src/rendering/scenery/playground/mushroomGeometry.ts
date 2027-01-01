import { SphereGeometry } from "three";
import { mushroomSlots, type MushroomProgress } from "../../../domain/activities/mushrooms";
import { ToyBuilder, type Vec3 } from "./toyGeometry";
/** Original stylized fantasy mushrooms: purple/blue caps and gold stars. Not a real fungal species. */
export function mushroomGeometry(stock: MushroomProgress) {
  const b = new ToyBuilder();
  const low = (scale: Vec3, color: string, position: Vec3, rotation: Vec3 = [0, 0, 0]) =>
    b.add(new SphereGeometry(1, 8, 5), color, position, rotation, scale);
  low([1.13, 0.055, 0.83], "#806b45", [0, 0.035, 0]);
  for (const [index, x] of [-0.76, -0.23, 0.48, 0.82].entries()) {
    low(
      [0.19, 0.035, 0.1],
      index % 2 ? "#b67b39" : "#d2a44c",
      [x, 0.08, index % 2 ? 0.53 : -0.51],
      [0, index * 0.8, 0],
    );
  }
  for (const slot of mushroomSlots) {
    if (stock.pickedSlots.includes(slot)) continue;
    const x = [-0.63, 0.08, 0.62][slot]!,
      z = [0.05, -0.31, 0.25][slot]!,
      h = [0.35, 0.44, 0.3][slot]!;
    b.cylinder(0.085, 0.12, h, "#acd8d0", [x, h / 2 + 0.07, z]);
    low([0.29, 0.13, 0.26], slot === 1 ? "#4e86bd" : "#9975c8", [x, h + 0.075, z]);
    low([0.075, 0.026, 0.075], "#ffe8a6", [x, h + 0.197, z]);
    low([0.045, 0.022, 0.045], "#ffe8a6", [x + 0.13, h + 0.173, z - 0.09]);
    low([0.04, 0.02, 0.04], "#ffe8a6", [x - 0.11, h + 0.174, z + 0.07]);
  }
  return b.finish();
}
