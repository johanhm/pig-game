import {
  orchardApproachZ,
  orchardLadderBaseZ,
  orchardLadderTopZ,
  orchardLadderHeight,
  orchardPickingHeight,
} from "../../domain/activities/orchard";
import type { OrchardPickMode } from "../../domain/activities/orchardPicking";
const SCALE = orchardPickingHeight / 0.85;
const approachEnd = 0.55,
  climbEnd = approachEnd + 1.1 * SCALE,
  pluckAt = climbEnd + 0.65,
  reachHoldEnd = pluckAt + 0.25,
  descendStart = reachHoldEnd + 0.35,
  descendEnd = descendStart + 1.2 * SCALE,
  returnEnd = descendEnd + 0.7;
export const ORCHARD_PICK_SECONDS = returnEnd;
export function orchardPickTiming(mode: OrchardPickMode) {
  if (mode === "low") return { climbEnd: 0, pluckAt: 1.15, returnEnd: 2.55, duration: 2.55 };
  return { climbEnd, pluckAt, returnEnd, duration: returnEnd + (mode === "johan-help" ? 1.2 : 0) };
}
export interface OrchardPickFrame {
  readonly mode: OrchardPickMode;
  readonly elapsed: number;
  readonly localZ: number;
  readonly footY: number;
  readonly climb: number;
  readonly reach: number;
  readonly swing: number;
  readonly held: boolean;
  readonly removed: boolean;
  readonly done: boolean;
  readonly approachMix: number;
  readonly thanks: number;
}
const unit = (f: number) => Math.max(0, Math.min(1, f));
const lerp = (a: number, b: number, f: number) => a + (b - a) * unit(f);
export function orchardPickFrame(
  seconds: number,
  mode: OrchardPickMode = "high",
): OrchardPickFrame {
  const timing = orchardPickTiming(mode),
    t = Math.max(0, Math.min(timing.duration, Number.isFinite(seconds) ? seconds : 0));
  if (mode === "low") {
    const reach =
      t < 0.45 ? 0 : t < 1.15 ? unit((t - 0.45) / 0.7) : t < 1.45 ? 1 : 1 - unit((t - 1.45) / 0.65);
    return {
      mode,
      elapsed: t,
      localZ: orchardApproachZ,
      footY: 0,
      climb: 0,
      reach,
      swing: 0,
      held: t >= 1.15 && t < 2.1,
      removed: t >= 1.15,
      done: t >= timing.duration,
      approachMix: t < 0.45 ? unit(t / 0.45) : t > 2.1 ? 1 - unit((t - 2.1) / 0.45) : 1,
      thanks: 0,
    };
  }
  const climb =
    t < approachEnd
      ? 0
      : t < climbEnd
        ? unit((t - approachEnd) / (climbEnd - approachEnd))
        : t < descendStart
          ? 1
          : t < descendEnd
            ? 1 - unit((t - descendStart) / (descendEnd - descendStart))
            : 0;
  const approachMix =
    t < approachEnd
      ? unit(t / approachEnd)
      : t >= descendEnd
        ? 1 - unit((t - descendEnd) / 0.7)
        : 1;
  const footY = climb * orchardPickingHeight;
  const localZ =
    lerp(orchardApproachZ, orchardLadderBaseZ, approachMix) +
    (orchardLadderTopZ - orchardLadderBaseZ) * (footY / orchardLadderHeight);
  const reach =
    t < climbEnd
      ? 0
      : t < pluckAt
        ? unit((t - climbEnd) / 0.65)
        : t < reachHoldEnd
          ? 1
          : 1 - unit((t - reachHoldEnd) / 0.35);
  const onLadder = (t > approachEnd && t < climbEnd) || (t > descendStart && t < descendEnd);
  const thanks =
    mode === "johan-help" && t >= returnEnd ? Math.sin(unit((t - returnEnd) / 1.2) * Math.PI) : 0;
  return {
    mode,
    elapsed: t,
    localZ,
    footY,
    climb,
    reach,
    swing: onLadder ? Math.sin((footY / 0.28) * Math.PI * 2) : 0,
    held: t >= pluckAt && t < descendEnd + 0.15,
    removed: t >= pluckAt,
    done: t >= timing.duration,
    approachMix,
    thanks,
  };
}
