import * as T from "three";
import { createFarmTractorModel } from "./tractorModel";
import { getModelMaterials } from "../models/geometry";

/** A golden miniature of the actual tractor rig on the fireplace shelf. */
export function createGoldenTractorTrophy() {
  const trophy = new T.Group();
  trophy.name = "golden-tractor-trophy";
  const tractor = createFarmTractorModel("low", "#dfb84c");
  tractor.name = "golden-tractor-miniature";
  for (const mat of getModelMaterials(tractor)) {
    mat.color.set("#dab54b");
    mat.metalness = 0.78;
    mat.roughness = 0.25;
  }
  tractor.scale.setScalar(0.074);
  tractor.position.y = 0.044;
  trophy.add(tractor);
  const base = new T.Mesh(
    new T.BoxGeometry(0.25, 0.044, 0.37),
    new T.MeshStandardMaterial({ color: "#694225", roughness: 0.64 }),
  );
  base.name = "trophy-wooden-plinth";
  base.position.y = 0.022;
  trophy.add(base);
  const plaque = new T.Mesh(
    new T.BoxGeometry(0.013, 0.029, 0.13),
    new T.MeshStandardMaterial({ color: "#f0cd62", metalness: 0.65, roughness: 0.28 }),
  );
  plaque.position.set(0.13, 0.02, 0);
  trophy.add(plaque);
  trophy.position.set(-1.7, 1.315, -0.6);
  trophy.traverse((object) => {
    if (object instanceof T.Mesh) {
      object.raycast = () => undefined;
      object.castShadow = true;
    }
  });
  return trophy;
}
