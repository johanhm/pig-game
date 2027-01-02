import { useEffect, useRef, useState } from "react";
import type { Vector3Like } from "../domain/model";
import {
  advanceRocket,
  rocketExit,
  rocketUsesOrbitalView,
  type RocketFlight,
  type RocketAction,
} from "../domain/rocket/flight";
import { RocketFlightView } from "../rendering/WorldViewport";
import { RocketControls, RocketInstruments, useRocketInput } from "../ui/RocketControls";
import "../ui/rocket.css";

function webglAvailable() {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}
/** Mount only when a validated boardRocket result is returned. Unmount on exit.
 * Flight ticks are ephemeral: caller persists the dock/exit position, never a moving scene. */
export function RocketFlightExperience({
  initialFlight,
  onExit,
  forceFallback = false,
}: {
  initialFlight: RocketFlight;
  onExit: (position: Vector3Like) => void;
  forceFallback?: boolean;
}) {
  const [flight, setFlight] = useState(initialFlight);
  const [webgl] = useState(() => !forceFallback && webglAvailable());
  const input = useRocketInput(flight.phase);
  const inputReader = useRef(input.read);
  const send = (action: RocketAction) => setFlight((previous) => advanceRocket(previous, action));
  useEffect(() => {
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = (now - last) / 1000;
      last = now;
      const controls = inputReader.current();
      setFlight((previous) => advanceRocket(previous, { type: "tick", elapsed, input: controls }));
    }, 32);
    return () => window.clearInterval(timer);
  }, []);
  const exit = () => {
    const position = rocketExit(flight);
    if (position) onExit(position);
  };
  return (
    <div className="rocket-experience" role="region" aria-label="Stjärnbärsraketen">
      <div className="rocket-view">
        {webgl ? (
          <RocketFlightView flight={flight} />
        ) : (
          <div className="rocket-fallback" aria-label="Textläge för rymdflygning">
            🚀<div>{rocketUsesOrbitalView(flight) ? "🌍" : "☁️"}</div>
          </div>
        )}
        <RocketInstruments flight={flight} />
      </div>
      <RocketControls
        phase={flight.phase}
        input={input}
        onLaunch={() => send({ type: "launch" })}
        onClimb={() => send({ type: "climb" })}
        onReturn={() => send({ type: "return" })}
        onExit={exit}
      />
    </div>
  );
}
