import { createNewComposedTerrain } from "./terrainAuthority";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { prepareVolvoRailway } from "../../test/volvoRailway";
it("crosses generated railway on supported stepped ground", () => {
  const fixture = prepareVolvoRailway(
    createNewComposedTerrain(12345, mountainStarterSiteTemplates),
  );
  expect(fixture.maxSpread).toBeGreaterThan(1);
  expect(fixture.maxY - fixture.minY).toBeGreaterThan(1);
  expect(
    (fixture.endpoint.x - fixture.center.x) * fixture.nx +
      (fixture.endpoint.z - fixture.center.z) * fixture.nz,
  ).toBeCloseTo(6);
});
