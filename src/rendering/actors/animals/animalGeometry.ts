import { merge, type AnimalLod, type Vec } from "./animalPrimitives";
import { mammal, type MammalId } from "./mammalRecipes";
import { bird, type BirdId } from "./birdRecipes";
import { highlandCow, domesticPig, domesticRabbit } from "./farmMammalRecipes";
import { hen } from "./henRecipe";
import type { BufferGeometry } from "three";
export type AnimalId = MammalId | BirdId | "hen" | "rooster" | "highland-cow" | "pig" | "rabbit";
export const animalIds = [
  "cow",
  "horse",
  "sheep",
  "goat",
  "dog",
  "cat",
  "duck",
  "goose",
  "hare",
  "deer",
  "fox",
  "moose",
  "squirrel",
  "magpie",
  "wild-boar",
  "hen",
  "rooster",
  "highland-cow",
  "pig",
  "rabbit",
] as const satisfies readonly AnimalId[];
export type AnimalGeometry = { name: string; geometry: BufferGeometry; pivot: Vec; stride: number };
export function createAnimalGeometry(id: AnimalId, lod: AnimalLod): AnimalGeometry[] {
  const parts =
    id === "rabbit"
      ? domesticRabbit(lod)
      : id === "highland-cow"
        ? highlandCow(lod)
        : id === "pig"
          ? domesticPig(lod)
          : id === "hen" || id === "rooster"
            ? hen(lod, id === "rooster")
            : id === "duck" || id === "goose" || id === "magpie"
              ? bird(lod, id)
              : mammal(lod, id);
  return [
    { name: "body", geometry: merge(parts.body), pivot: [0, 0, 0], stride: 0 },
    ...parts.nodes.map((node) => ({
      name: node.name,
      geometry: merge(node.parts, node.pivot),
      pivot: node.pivot,
      stride: node.stride,
    })),
  ];
}
