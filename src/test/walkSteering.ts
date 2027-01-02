/** Test-only steering policy shared by the real keyboard route and its
 * deterministic residual regressions. It cannot change a browser pose. */
export type WalkAxis = "x" | "z";
export type WalkResidual = Readonly<Record<WalkAxis, number>>;
export type WalkStalls = Readonly<Record<WalkAxis, number>>;
export type WalkSteering =
  | { readonly kind: "move"; readonly axis: WalkAxis }
  | { readonly kind: "blocked"; readonly axis: WalkAxis };
const WALK_CLEARANCE = 0.22; // centred cell minus real 0.28m avatar radius
const WALK_PROGRESS = 0.08;

export function chooseWalkAxis(residual: WalkResidual, stalled: WalkStalls): WalkSteering {
  const dx = Math.abs(residual.x),
    dz = Math.abs(residual.z);
  // Use one physical cardinal key, prioritising genuine off-axis correction.
  const axis =
    Math.min(dx, dz) > WALK_CLEARANCE && Math.max(dx, dz) > 0.65
      ? dx < dz
        ? "x"
        : "z"
      : dx >= dz
        ? "x"
        : "z";
  if (stalled[axis] < 2) return { kind: "move", axis };
  const other = axis === "x" ? "z" : "x";
  // An orthogonal correction already inside the certified corridor cannot fix
  // a blocked forward axis. Route around the genuine obstruction instead of
  // oscillating across the centre line on coarse software-rendered frames.
  if (stalled[other] >= 2 || Math.abs(residual[other]) <= WALK_CLEARANCE)
    return { kind: "blocked", axis };
  return { kind: "move", axis: other };
}

export function observeWalkAxis(
  stalled: WalkStalls,
  axis: WalkAxis,
  residualBefore: number,
  residualAfter: number,
): WalkStalls {
  const before = Math.abs(residualBefore),
    after = Math.abs(residualAfter);
  const recentered = before > WALK_CLEARANCE && after <= WALK_CLEARANCE;
  const improved = before - after > WALK_PROGRESS || (recentered && before > after);
  // Moving past the target and increasing its absolute residual is not
  // progress; moving on the other axis cannot erase a genuine obstruction.
  return { ...stalled, [axis]: improved ? 0 : stalled[axis] + 1 };
}
