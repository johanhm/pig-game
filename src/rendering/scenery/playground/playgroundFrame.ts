import { PLAYGROUND_DT, stepPlayground } from "../../../domain/playground/physics";
import type {
  PlaygroundDefinition,
  PlaygroundInput,
  PlaygroundState,
} from "../../../domain/playground/types";
/** Fixed-step adapter: never simulate an unbounded pause or browser background delta. */
export function advancePlaygroundFrame(
  def: PlaygroundDefinition,
  state: PlaygroundState,
  input: PlaygroundInput,
  elapsed: number,
  carry: number,
) {
  let accumulator = Math.min(
    PLAYGROUND_DT * 4,
    Math.max(0, Number.isFinite(elapsed) ? elapsed : 0) +
      Math.max(0, Number.isFinite(carry) ? carry : 0),
  );
  let steps = 0;
  while (accumulator + 1e-10 >= PLAYGROUND_DT && steps < 4) {
    state = stepPlayground(def, state, input);
    accumulator = Math.max(0, accumulator - PLAYGROUND_DT);
    steps++;
  }
  return { state, carry: accumulator, steps };
}
