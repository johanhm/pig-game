import type { CollectibleToy, PlaygroundDefinition, ToyShape } from "../../domain/playground/types";
type ToyRow = readonly [id: string, label: string, shape: ToyShape, size: number, color: string];
// Five lanes, easy-to-collect little toys closest to entry, larger toys farther away.
const rows: readonly ToyRow[] = [
  ["wood-block", "Träkloss", "block", 0.18, "#d96f52"],
  ["blue-ball", "Blå boll", "ball", 0.19, "#548bb7"],
  ["rubber-duck", "Badeanka", "duck", 0.18, "#ebbc4b"],
  ["toy-boat", "Leksaksbåt", "boat", 0.2, "#ce7c4c"],
  ["tiny-drum", "Liten trumma", "drum", 0.19, "#b85c50"],
  ["wood-star", "Trästjärna", "star", 0.24, "#e9b951"],
  ["sand-spade", "Sandspade", "spade", 0.23, "#638db0"],
  ["little-bucket", "Liten hink", "bucket", 0.24, "#be6a54"],
  ["toy-train", "Leksakståg", "train", 0.26, "#64916c"],
  ["toy-wagon", "Leksaksvagn", "wagon", 0.25, "#ba7c4d"],
  ["paper-kite", "Pappersdrake", "kite", 0.28, "#9d78b5"],
  ["paper-plane", "Pappersflygplan", "plane", 0.28, "#c6d8dd"],
  ["thread-spool", "Trådrulle", "spool", 0.3, "#d2895b"],
  ["stack-ring", "Staplingsring", "ring", 0.31, "#679b91"],
  ["toy-flower", "Leksaksblomma", "flower", 0.3, "#e8ac63"],
  ["wood-apple", "Trääpple", "apple", 0.34, "#c45b50"],
  ["wood-mushroom", "Träsvamp", "mushroom", 0.35, "#bf7164"],
  ["toy-acorn", "Leksaksekollon", "acorn", 0.36, "#a16c46"],
  ["chalk-stick", "Gatukrita", "chalk", 0.36, "#97b6d0"],
  ["soft-cone", "Mjuk kon", "cone", 0.38, "#d48b4e"],
  ["toy-wheel", "Leksakshjul", "wheel", 0.43, "#495d67"],
  ["spinning-top", "Snurra", "top", 0.46, "#c47d56"],
  ["foam-cube", "Skumkloss", "foam", 0.5, "#869bba"],
  ["pinwheel", "Vindsnurra", "pinwheel", 0.48, "#dcaa51"],
  ["sock-ball", "Sockboll", "sock", 0.55, "#a480b4"],
];
const toys: readonly CollectibleToy[] = rows.map(([id, label, shape, size, color], index) => ({
  id: `toy.${id}`,
  label,
  shape,
  size,
  color,
  position: [((index % 5) - 2) * 2.8, 5.6 - Math.floor(index / 5) * 2.8],
}));
export const starterPlayground: PlaygroundDefinition = {
  id: "giant-collection-ball",
  arenaHalfSize: 9,
  entry: [0, 8.5],
  start: [0, 7.1],
  toys,
  trampoline: { position: [0, -7.2], radius: 1.6 },
  hay: { position: [-6.9, -0.35], radius: 0.8 },
  buckets: { position: [6.9, 0.35], radius: 0.64 },
  friendlyAnimal: { position: [7.6, 7.6], radius: 0.8 },
};
