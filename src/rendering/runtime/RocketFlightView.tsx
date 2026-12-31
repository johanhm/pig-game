import { Canvas } from "@react-three/fiber";
import type { RocketFlight } from "../../domain/rocket/flight";
import { RocketFlightScene } from "../actors/rocket/RocketFlightScene";
export { RocketFlightScene };
export function RocketFlightView({ flight }: { flight: RocketFlight }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [8, 6, 12], fov: 48, near: 0.1, far: 100 }}
      gl={{ antialias: true }}
    >
      <RocketFlightScene flight={flight} />
    </Canvas>
  );
}
