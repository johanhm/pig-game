import { nearbyAnimalCall, speciesHasCall } from "./animalCalls";
import type { AnimalRenderView, AnimalSpecies } from "../../../domain/world/animals";
const animal = (species: AnimalSpecies, x: number, y = 0): AnimalRenderView => ({
  id: species,
  assetId: `actor.${species}`,
  species,
  position: { x, y, z: 0 },
  yaw: 0,
  lod: "high",
  walking: false,
  phase: 0,
  mode: "idle",
});
test("nearby calls ignore distant, underground and silent wildlife, alternating when possible", () => {
  const focus = { x: 0, y: 0, z: 0 };
  const views = [
    animal("cow", 3),
    animal("dog", 5),
    animal("hare", 1),
    animal("cat", 2, -15),
    animal("goose", 45),
  ];
  expect(nearbyAnimalCall(views, focus, null)).toBe("cow");
  expect(nearbyAnimalCall(views, focus, "cow")).toBe("dog");
  expect(nearbyAnimalCall([animal("cow", 3)], focus, "cow")).toBe("cow");
  expect(nearbyAnimalCall([animal("hare", 1), animal("goose", 45)], focus, null)).toBeNull();
});

test("domestic pigs, Highland cattle and hens have nearby calls", () => {
  for (const species of ["highland-cow", "pig", "hen", "rooster"])
    expect(speciesHasCall(species)).toBe(true);
});
