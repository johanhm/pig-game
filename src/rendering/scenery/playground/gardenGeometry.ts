import { ToyBuilder } from "./toyGeometry";
import type { GardenSession } from "../../../domain/activities/garden";
/** Four miniature timber-raised garden rows: visible plants, snow or harvested ground. */
export function gardenGeometry(session: GardenSession) {
  const b = new ToyBuilder();
  b.box([1.3, 0.09, 1.3], "#78563c", [0, 0.045, 0]);
  for (const x of [-0.61, 0.61]) b.box([0.08, 0.16, 1.3], "#b58d57", [x, 0.08, 0]);
  for (const z of [-0.61, 0.61]) b.box([1.3, 0.16, 0.08], "#b58d57", [0, 0.08, z]);
  for (const x of [0]) b.box([0.03, 0.095, 1.13], "#b58d57", [x, 0.09, 0]);
  b.box([1.13, 0.095, 0.03], "#b58d57", [0, 0.09, 0]);
  for (let plot = 0; plot < 4; plot++) {
    const x = (plot % 2 ? 1 : -1) * 0.3,
      z = (plot < 2 ? -1 : 1) * 0.3,
      stage = session.plots[plot]!;
    b.box([0.54, 0.045, 0.54], session.season === "winter" && !stage ? "#eef8ff" : "#4d372a", [
      x,
      0.12,
      z,
    ]);
    if (session.season === "spring") {
      for (const off of [-0.16, 0, 0.16]) {
        if (stage) {
          b.ellipsoid([0.055, 0.13, 0.025], "#77b84c", [x + off - 0.03, 0.255, z], [0, 0, 0.5]);
          b.ellipsoid([0.055, 0.13, 0.025], "#a3cf5b", [x + off + 0.03, 0.255, z], [0, 0, -0.5]);
        } else b.ellipsoid([0.025, 0.018, 0.025], "#a98553", [x + off, 0.15, z]);
      }
    } else if (session.season === "summer" && stage < 2) {
      for (const off of [-0.16, 0, 0.16]) {
        b.ellipsoid([0.045, stage ? 0.12 : 0.06, 0.045], stage ? "#d68036" : "#639b4e", [
          x + off,
          0.22,
          z,
        ]);
        b.ellipsoid([0.1, 0.035, 0.075], "#6abc48", [x + off, 0.32, z]);
      }
    } else if (session.season === "autumn" && stage < 2) {
      for (const off of [-0.16, 0, 0.16]) {
        if (stage === 0) b.ellipsoid([0.065, 0.055, 0.065], "#bb4a31", [x + off, 0.2, z - 0.1]);
        b.ellipsoid([0.075, 0.015, 0.045], "#d8a34c", [x + off, 0.16, z + 0.12], [0, off, 0]);
      }
    } else if (session.season === "winter" && !stage) {
      b.ellipsoid([0.23, 0.09, 0.19], "#f0f8ff", [x, 0.17, z]);
    }
    if (stage && session.season !== "spring" && (session.season === "winter" || stage === 2))
      b.box([0.3, 0.035, 0.025], "#c89b5d", [x, 0.152, z]);
  }
  return b.finish();
}
