import { Box3 } from "three";
import { createVolvoModel } from "./volvoModel";
import { disposeModel } from "./geometry";
import {
  VOLVO_HALF_LENGTH,
  VOLVO_HALF_WIDTH,
  VOLVO_CLEARANCE_HEIGHT,
} from "../../../domain/world/volvoSurface";
it("nominal terrain chassis footprint contains the complete original Volvo model", () => {
  const model = createVolvoModel("#888888", "#bbbbbb");
  try {
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model);
    expect(box.min.x).toBeGreaterThanOrEqual(-VOLVO_HALF_WIDTH);
    expect(box.max.x).toBeLessThanOrEqual(VOLVO_HALF_WIDTH);
    expect(box.min.z).toBeGreaterThanOrEqual(-VOLVO_HALF_LENGTH);
    expect(box.max.z).toBeLessThanOrEqual(VOLVO_HALF_LENGTH);
    expect(box.max.y + 0.08).toBeLessThanOrEqual(VOLVO_CLEARANCE_HEIGHT);
  } finally {
    disposeModel(model);
  }
});

import { createClassicRoadModel } from "./classicRoadModels";
for (const [id, height] of [
  ["volvo-amazon", VOLVO_CLEARANCE_HEIGHT],
  ["cadillac-eldorado", VOLVO_CLEARANCE_HEIGHT],
  ["scania-v8", 2.85],
] as const) {
  it(`${id} fits the declared arcade terrain footprint and clearance`, () => {
    const model = createClassicRoadModel(id, "#888888", "#bbbbbb");
    try {
      model.updateMatrixWorld(true);
      const bounds = new Box3().setFromObject(model);
      expect(bounds.min.x).toBeGreaterThanOrEqual(-VOLVO_HALF_WIDTH);
      expect(bounds.max.x).toBeLessThanOrEqual(VOLVO_HALF_WIDTH);
      expect(bounds.min.z).toBeGreaterThanOrEqual(-VOLVO_HALF_LENGTH);
      expect(bounds.max.z).toBeLessThanOrEqual(VOLVO_HALF_LENGTH);
      expect(bounds.max.y + 0.08).toBeLessThanOrEqual(height);
      for (let i = 0; i < 4; i++) {
        expect(model.getObjectByName(`wheelSteer_${i}`)).toBeDefined();
        expect(model.getObjectByName(`wheelSpin_${i}`)).toBeDefined();
      }
    } finally {
      disposeModel(model);
    }
  });
}
