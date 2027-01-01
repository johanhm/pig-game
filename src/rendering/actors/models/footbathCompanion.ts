import * as T from "three";
import type { PlayerOutfit } from "../../../domain/model";
import { humanAvatar } from "./humanModel";
import { variants } from "./avatarStyle";
import { box, cylinder, material, part } from "./geometry";

/** Keep this decorative moment tied to Jennie's actual selected outfit.
 * It does not create another player, command, NPC quest or saved state. */
export function showFootbathCompanion(characterId: string, outfit: PlayerOutfit | undefined) {
  return characterId === "jennie" && outfit === "spa";
}

export function createFootbathCompanion() {
  const group = new T.Group();
  group.name = "johan-footbath-companion";
  const [name, primary, secondary, style] = variants[0];
  const johan = humanAvatar(primary, secondary, { ...style, outfit: "indoor" }, "footbath");
  johan.name = name;
  group.add(johan);
  const basin = material("seafoamCeramic", "#83b4b1", 0.45);
  const rim = material("ivoryCeramic", "#f0eee3", 0.48);
  const water = material("warmWater", "#87d1d8", 0.24);
  water.transparent = true;
  water.opacity = 0.68;
  water.depthWrite = false;
  const wave = material("ripple", "#d9faf4", 0.6);
  wave.transparent = true;
  wave.opacity = 0.6;
  wave.depthWrite = false;
  // A true hollow ceramic bowl with water below its ivory rim.
  const bowlProfile = [
    [0, 0.032],
    [0.38, 0.032],
    [0.46, 0.07],
    [0.51, 0.18],
    [0.53, 0.29],
    [0.487, 0.29],
    [0.46, 0.18],
    [0.415, 0.085],
    [0, 0.085],
  ].map(([x, y]) => new T.Vector2(x, y));
  part(
    group,
    "hollow_footbath",
    new T.LatheGeometry(bowlProfile, 28),
    basin,
    [0, 0, 0.55],
    [1, 1, 0.88],
  );
  part(
    group,
    "ceramic_basin_rim",
    new T.TorusGeometry(0.51, 0.024, 6, 28),
    rim,
    [0, 0.291, 0.55],
    [1, 0.88, 1],
    [Math.PI / 2, 0, 0],
  );
  const waterSurface = part(
    group,
    "water_surface",
    cylinder(0.477, 0.477, 0.016),
    water,
    [0, 0.243, 0.55],
    [1, 1, 0.86],
  );
  waterSurface.castShadow = false;
  for (const [x, z, r] of [
    [-0.18, 0.59, 0.135],
    [0.19, 0.61, 0.14],
    [0, 0.82, 0.075],
  ] as const) {
    const ripple = part(
      group,
      "soft_water_ripple",
      new T.TorusGeometry(r, 0.007, 4, 12),
      wave,
      [x, 0.254, z],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
    ripple.castShadow = false;
  }
  const towel = material("rolledCreamTowel", "#f1dfbf", 0.94);
  const edge = material("towelStripe", "#d5a984", 0.9);
  // A neatly folded towel lies beside Johan on the existing lounge bench.
  part(group, "folded_towel", box(0.36, 0.1, 0.28, 0.025), towel, [0.43, 1.055, -0.02]);
  part(group, "folded_towel_top", box(0.32, 0.065, 0.25, 0.02), towel, [0.43, 1.135, -0.02]);
  for (const z of [-0.105, 0.065])
    part(group, "towel_woven_border", box(0.32, 0.005, 0.025, 0.001), edge, [0.43, 1.17, z]);
  // This is background art. Existing terrain remains the click-walking surface.
  group.traverse((object) => {
    if (object instanceof T.Mesh) object.raycast = () => undefined;
  });
  // Bench centre in farmhouse local coordinates, facing towards the room.
  group.position.set(-1.08, 0.06, 0.47);
  group.rotation.y = Math.PI / 2;
  group.scale.setScalar(0.48);
  return group;
}
