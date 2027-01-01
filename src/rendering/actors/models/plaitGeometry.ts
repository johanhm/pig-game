import * as T from "three";
import type { Vec3 } from "./geometry";
import type { TaperSection } from "./sculptGeometry";

export const PLAIT_CROSSINGS = 12;

/** A genuine flat three-strand plait: alternate a left-middle and
 * right-middle crossing, with the outer strand passing in front of the
 * middle strand. This is not a helix: the third strand remains out at its
 * side until its own crossing. Width and depth taper towards the tie. */
export function threeStrandPlait(spine: readonly Vec3[], sign: -1 | 1) {
  const curve = new T.CatmullRomCurve3(spine.map((p) => new T.Vector3(...p)));
  const order = [0, 1, 2];
  const strands = [0, 1, 2].map(() => ({ points: [] as Vec3[], sections: [] as TaperSection[] }));
  for (let step = 0; step < PLAIT_CROSSINGS; step++) {
    const outer = step % 2 === 0 ? 0 : 2;
    const overId = order[outer],
      underId = order[1];
    const next = [...order];
    [next[outer], next[1]] = [next[1], next[outer]];
    for (const local of step === 0 ? [0, 0.5, 1] : [0.5, 1]) {
      const t = (step + local) / PLAIT_CROSSINGS;
      const center = curve.getPoint(t);
      const widthScale = 1 - 0.58 * t;
      // All three tips come together beneath the tie.
      const spacing = 0.045 * widthScale * (1 - 0.65 * T.MathUtils.smoothstep(t, 0.88, 1));
      const bump = Math.sin(local * Math.PI);
      for (let id = 0; id < 3; id++) {
        const from = order.indexOf(id) - 1,
          to = next.indexOf(id) - 1;
        const lane = T.MathUtils.lerp(from, to, local);
        const depth = id === overId ? 0.034 * bump : id === underId ? -0.027 * bump : 0;
        const strand = strands[id];
        strand.points.push([
          sign * (center.x + lane * spacing),
          center.y,
          center.z + depth * widthScale,
        ]);
        // Flattened broad locks give the crossing a readable overlap instead
        // of a hollow gap or skinny string. Tuck all tails under the band.
        const terminal = 1 - 0.3 * T.MathUtils.smoothstep(t, 0.9, 1);
        strand.sections.push({
          width: 0.039 * widthScale * terminal,
          depth: 0.031 * widthScale * terminal,
        });
      }
    }
    order.splice(0, 3, ...next);
  }
  return strands;
}
