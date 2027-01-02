import { useEffect, useRef, useState } from "react";
import type { AirplaneParking, Vector3Like } from "../domain/model";
import {
  advanceAirplane,
  airplaneParking,
  boardAirplane,
  requestAirplaneLanding,
  type AirplaneFlight,
  type AirplaneTerrain,
} from "../domain/airplane/flight";
import { useAirplaneInput } from "../ui/AirplaneControls";

export function useAirplaneController(paused: boolean) {
  const [flight, setFlight] = useState<AirplaneFlight | null>(null);
  const flightRef = useRef<AirplaneFlight | null>(null);
  const environment = useRef<AirplaneTerrain | null>(null);
  const active = flight !== null;
  const input = useAirplaneInput(active && !paused);
  const reader = useRef(input.read);
  useEffect(() => {
    if (!active || paused) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now(),
        elapsed = (now - last) / 1000;
      last = now;
      if (!flightRef.current || !environment.current) return;
      const next = advanceAirplane(
        flightRef.current,
        reader.current(),
        elapsed,
        environment.current,
      );
      flightRef.current = next;
      setFlight(next);
    }, 32);
    return () => window.clearInterval(timer);
  }, [active, paused]);
  function reset() {
    flightRef.current = null;
    setFlight(null);
  }
  function board(parking: AirplaneParking, position: Vector3Like) {
    if (
      flightRef.current ||
      !environment.current ||
      environment.current.groundAt(parking.position, parking.yaw) !== parking.position.y
    )
      return false;
    const result = boardAirplane(parking, position);
    if (!result) return false;
    flightRef.current = result;
    setFlight(result);
    return true;
  }
  function requestLanding() {
    const current = flightRef.current;
    if (!current) return;
    flightRef.current = requestAirplaneLanding(current);
    setFlight(flightRef.current);
  }
  return {
    flight,
    active,
    input,
    ownsInput: () => flightRef.current !== null,
    environment,
    reset,
    board,
    requestLanding,
    parking: () => (flightRef.current ? airplaneParking(flightRef.current) : null),
  };
}
