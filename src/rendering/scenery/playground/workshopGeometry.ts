import { ToyBuilder } from "./toyGeometry";
/** Compact timber carpentry shed with open working face and clear approach.
 * All artwork fits the runtime reserve between established village activities. */
export function workshopGeometry() {
  const b = new ToyBuilder(),
    oak = "#94623e",
    pine = "#c59762",
    red = "#a34c3b",
    iron = "#687274";
  b.box([1.13, 0.075, 1.5], pine, [0, 0.0375, 0]);
  for (const x of [-0.48, 0.48])
    for (const z of [-0.69, 0.67]) b.box([0.11, 1.33, 0.11], oak, [x, 0.7, z]);
  b.box([1.08, 1.22, 0.1], red, [0, 0.66, -0.68]);
  for (const x of [-0.48, 0.48]) b.box([0.09, 0.63, 1.36], red, [x, 0.4, 0]);
  b.box([1.12, 0.1, 0.76], "#755745", [0, 1.38, -0.33], [0.06, 0, 0]);
  b.box([1.02, 0.09, 0.58], pine, [0, 0.69, -0.25]);
  for (const x of [-0.38, 0.38])
    for (const z of [-0.46, -0.06]) b.box([0.09, 0.65, 0.09], oak, [x, 0.36, z]);
  b.box([0.83, 0.055, 0.43], oak, [0, 0.28, -0.25]);
  // Tool rail, saw blade and handle, hammer, small vise, ruler and shavings.
  b.box([0.83, 0.07, 0.07], pine, [0, 1.08, -0.57]);
  b.box([0.25, 0.1, 0.025], iron, [-0.25, 0.97, -0.55], [0, 0, 0.15]);
  b.ring(0.055, 0.014, oak, [-0.41, 0.98, -0.53]);
  for (let i = 0; i < 5; i++)
    b.box([0.02, 0.025, 0.018], iron, [-0.36 + i * 0.05, 0.92 + i * 0.008, -0.54], [0, 0, 0.35]);
  b.box([0.045, 0.25, 0.04], pine, [0.25, 0.97, -0.55], [0, 0, -0.13]);
  b.box([0.16, 0.07, 0.065], iron, [0.265, 1.09, -0.55]);
  b.box([0.18, 0.09, 0.12], iron, [0.35, 0.78, -0.16]);
  b.box([0.13, 0.025, 0.23], iron, [0.35, 0.84, -0.16]);
  b.cylinder(0.012, 0.012, 0.16, iron, [0.35, 0.77, -0.04], [0, 0, Math.PI / 2]);
  b.box([0.28, 0.04, 0.2], pine, [-0.12, 0.76, -0.22]);
  b.box([0.23, 0.015, 0.04], "#e6cc91", [-0.15, 0.79, -0.07]);
  for (const x of [-0.31, -0.15, 0.01]) b.box([0.09, 0.09, 0.35], pine, [x, 0.34, -0.28]);
  // Handcrafted sample fence and a wooden peg sitting against side wall.
  for (const x of [-0.35, -0.07, 0.21]) b.box([0.045, 0.37, 0.045], oak, [x, 0.25, 0.5]);
  b.box([0.64, 0.055, 0.055], pine, [-0.07, 0.19, 0.5]);
  b.box([0.64, 0.055, 0.055], pine, [-0.07, 0.37, 0.5]);
  return b.finish();
}
