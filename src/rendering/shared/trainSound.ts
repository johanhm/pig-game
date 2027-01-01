/** Pure transient audio pacing, separate from animation and durable world state. */
export type TrainSoundCue = "trainChuff" | "trainWhistle" | "trainToot";
export interface TrainSoundState {
  readonly previousDistance: number | null;
  readonly travel: number;
  readonly whistleWait: number;
}
export function initialTrainSound(): TrainSoundState {
  return { previousDistance: null, travel: 0, whistleWait: 6 };
}
const HEARING_DISTANCE = 32;
const CHUFF_METRES = 2.4;
const WHISTLE_INTERVAL = 22;
export function advanceTrainSound(
  state: TrainSoundState,
  distanceAlongTrack: number,
  listenerDistance: number,
  delta: number,
  active: boolean,
): { state: TrainSoundState; cue?: TrainSoundCue } {
  if (
    !active ||
    ![distanceAlongTrack, listenerDistance, delta].every(Number.isFinite) ||
    listenerDistance < 0 ||
    listenerDistance > HEARING_DISTANCE ||
    delta <= 0
  )
    return { state: { ...state, previousDistance: null, travel: 0 } };

  const travelled =
    state.previousDistance === null
      ? 0
      : Math.min(Math.abs(distanceAlongTrack - state.previousDistance), 1.5);
  const whistleWait = Math.max(0, state.whistleWait - Math.min(delta, 0.12));
  const travel = state.travel + travelled;
  if (whistleWait === 0 && listenerDistance < 24 && travelled > 0.02) {
    return {
      state: { previousDistance: distanceAlongTrack, travel: 0, whistleWait: WHISTLE_INTERVAL },
      cue: "trainWhistle",
    };
  }
  if (travel >= CHUFF_METRES) {
    return {
      state: { previousDistance: distanceAlongTrack, travel: travel % CHUFF_METRES, whistleWait },
      cue: "trainChuff",
    };
  }
  return { state: { previousDistance: distanceAlongTrack, travel, whistleWait } };
}

/** Click/tap on a rendered train car, never a camera orbit or a hidden model. */
export function canTrainToot(visible: boolean, paused: boolean, button: number, delta: number) {
  return visible && !paused && button === 0 && Number.isFinite(delta) && delta >= 0 && delta <= 6;
}
