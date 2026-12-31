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
