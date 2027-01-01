import { rootCellarGeometry } from "./preservesGeometry";
import { mushroomGeometry } from "./mushroomGeometry";
import { mushroomPatch, pickMushroom } from "../../../domain/activities/mushrooms";
test("three low-poly game mushrooms disappear individually after harvesting", () => {
  let stock = mushroomPatch(1);
  const initial = mushroomGeometry(stock);
  let count = initial.getAttribute("position").count;
  expect(count).toBeLessThan(8000);
  for (const slot of [0, 1, 2] as const) {
    stock = pickMushroom(stock, slot);
    const g = mushroomGeometry(stock);
    expect(g.getAttribute("position").count).toBeLessThan(count);
    count = g.getAttribute("position").count;
    g.dispose();
  }
  initial.dispose();
});

test("cellar renders one representative fictional mushroom jar only when actually stored", () => {
  const empty = rootCellarGeometry(undefined, 0),
    one = rootCellarGeometry(undefined, 1),
    many = rootCellarGeometry(undefined, 12);
  expect(one.getAttribute("position").count).toBeGreaterThan(empty.getAttribute("position").count);
  expect(many.getAttribute("position").count).toBe(one.getAttribute("position").count);
  empty.dispose();
  one.dispose();
  many.dispose();
});
