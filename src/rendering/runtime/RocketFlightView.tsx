import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, type MutableRefObject } from "react";
import { clockDayPhase, gameDayAt, seasonAt } from "../../domain/season";
import { advanceWorldClock } from "../scenery/worldAtmosphere";
import type { WorldViewportProps } from "../shared/viewportTypes";
import type { RocketFlight } from "../../domain/rocket/flight";
import { RocketFlightScene } from "../actors/rocket/RocketFlightScene";
export { RocketFlightScene };

/** The real terrain renderer sleeps in space, but its canonical world clock
 * keeps the same bounded advancement, pause semantics and checkpoint cadence. */
export function RocketOrbitalClock({
  clock,
  paused,
  onSeasonChange,
  onDayPhaseChange,
  onGameDayChange,
  onClockCheckpoint,
}: Pick<
  WorldViewportProps,
  "onSeasonChange" | "onDayPhaseChange" | "onGameDayChange" | "onClockCheckpoint"
> & {
  clock: MutableRefObject<number>;
  paused: boolean;
}) {
  const lastCheckpoint = useRef(clock.current);
  useFrame((_state, delta) => {
    const before = clock.current;
    const after = advanceWorldClock(before, delta, paused, document.hidden);
    clock.current = after;
    if (after === before) return;
    const season = seasonAt(after);
    const phase = clockDayPhase(after);
    const day = gameDayAt(after);
    const seasonChanged = season !== seasonAt(before);
    const phaseChanged = phase !== clockDayPhase(before);
    const dayChanged = day !== gameDayAt(before);
    if (seasonChanged) onSeasonChange?.(season);
    if (phaseChanged) onDayPhaseChange?.(phase);
    if (dayChanged) onGameDayChange?.(day);
    if (seasonChanged || phaseChanged || dayChanged || after - lastCheckpoint.current >= 5) {
      lastCheckpoint.current = after;
      onClockCheckpoint?.(after);
    }
  });
  return null;
}

export function RocketFlightView({ flight }: { flight: RocketFlight }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [8, 6, 12], fov: 48, near: 0.1, far: 240 }}
      gl={{ antialias: true }}
    >
      <RocketFlightScene flight={flight} />
    </Canvas>
  );
}
