import type { VehicleEngineState } from "../model";
import type { RocketFlight } from "./flight";

/** A make-believe flying toy's sound envelope: no physical flight modelling. */
export function rocketSound(flight: RocketFlight | null, paused: boolean): VehicleEngineState {
  const phase = flight?.phase;
  const active = !paused && (phase === "launch" || phase === "orbit" || phase === "return");
  const progress = Math.max(0, Math.min(1, flight?.progress ?? 0));
  const throttleAmount = !active
    ? 0
    : phase === "launch"
      ? 0.45 + progress * 0.45
      : phase === "return"
        ? 0.25 + progress * 0.2
        : 0.64;
  const rpm =
    phase === "launch"
      ? 1600 + progress * 2700
      : phase === "return"
        ? 1000 + progress * 2200
        : 2800 + (flight?.orbitHeight ?? 0) * 650;
  return {
    active,
    rpm,
    gear: 1,
    engineProfile: "inline-five",
    soundMode: "toy-flight",
    speedNormalized: active ? 0.65 : 0,
    throttleAmount,
    slipAmount: 0,
    handbrake: false,
    reversing: false,
    brakeAmount: 0,
  };
}
