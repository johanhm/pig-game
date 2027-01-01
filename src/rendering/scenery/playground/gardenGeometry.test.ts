import { gardenGeometry } from "./gardenGeometry";
import { openGarden, tendGarden } from "../../../domain/activities/garden";
import type { Season } from "../../../domain/season";
test("seasonal gardens have distinct original colored 3D geometry, updated after tending", () => {
  const seasonKeys = new Set<string>();
  for (const season of ["spring", "summer", "autumn", "winter"] as Season[]) {
    const fresh = openGarden(season);
    const first = gardenGeometry(fresh),
      changed = gardenGeometry(tendGarden(fresh, 0));
    const key = (geometry: typeof first) =>
      Array.from(geometry.getAttribute("color").array).join(",");
    expect(key(first)).not.toEqual(key(changed));
    seasonKeys.add(key(first));
    first.dispose();
    changed.dispose();
  }
  expect(seasonKeys.size).toBe(4);
});
