import { carEngineProfile, type CarEngineProfile } from "./engineProfile";
/** Arcade car gearbox: a gameplay sound/power band, not vehicle engineering. */
export interface VolvoGearbox {
  readonly gear: number;
  readonly automatic: boolean;
}
export const initialVolvoGearbox: VolvoGearbox = { gear: 1, automatic: true };
const thresholds = [0, 0.17, 0.34, 0.58, 0.81, 1] as const;
const unit = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);
const validGear = (gear: number) => (Number.isInteger(gear) ? Math.min(5, Math.max(1, gear)) : 1);
export function shiftVolvoGear(state: VolvoGearbox, command: -1 | 1 | "automatic"): VolvoGearbox {
  return command === "automatic"
    ? { ...state, automatic: true }
    : { automatic: false, gear: validGear(state.gear + command) };
}
export function volvoGearTelemetry(
  state: VolvoGearbox,
  speedNormalized: number,
  throttle: number,
  reversing: boolean,
  profile?: CarEngineProfile,
): { gearbox: VolvoGearbox; rpm: number } {
  const speed = unit(speedNormalized);
  let gear = validGear(state.gear);
  if (reversing) gear = 1;
  else if (state.automatic) {
    while (gear < 5 && speed > thresholds[gear] + 0.025) gear++;
    while (gear > 1 && speed < thresholds[gear - 1] - 0.025) gear--;
  }
  // At equal speed, a lower gear revs louder and a higher gear drops the pitch.
  const engine = carEngineProfile(profile);
  const rpm = Math.min(
    engine.maxRpm,
    engine.idle +
      (speed / thresholds[gear]) * (engine.maxRpm - engine.idle) * 0.72 +
      unit(throttle) * (engine.maxRpm - engine.idle) * 0.15,
  );
  return { gearbox: { gear, automatic: state.automatic }, rpm };
}
