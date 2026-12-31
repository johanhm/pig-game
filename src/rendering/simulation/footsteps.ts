/** Pure distance accumulator for the renderer (not the audio platform).
 * Render loop calls this only on actual movement, not on held input.
 */
export interface FootstepState {
  remainder: number;
  readyAfter: number;
}
export const initialFootstepState: FootstepState = {
  remainder: 0,
  readyAfter: 0,
};
export function advanceFootsteps(
  previous: FootstepState,
  distance: number,
  now: number,
  walking: boolean,
): { state: FootstepState; emit: boolean } {
  if (
    !Number.isFinite(distance) ||
    !Number.isFinite(now) ||
    distance < 0 ||
    !walking ||
    distance > 1.5 ||
    now < 0
  )
    return { state: initialFootstepState, emit: false };
  const accumulated = previous.remainder + distance;
  const stride = 0.78;
  if (accumulated < stride || distance === 0 || now < previous.readyAfter) {
    return {
      state: {
        remainder: Math.min(accumulated, stride),
        readyAfter: previous.readyAfter,
      },
      emit: false,
    };
  }
  return {
    state: { remainder: accumulated % stride, readyAfter: now + 0.18 },
    emit: true,
  };
}
