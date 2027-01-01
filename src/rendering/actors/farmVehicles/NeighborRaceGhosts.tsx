import { useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import { FarmTractor } from "./FarmVehicles";
import { neighborRaceRivals, rivalPose } from "../../../domain/farmActivity/neighborRace";
import type { TimeTrialRoute } from "../../../domain/farmActivity/timeTrial";
import type { FarmVehicleSession } from "../../../domain/farmActivity/worldSession";
import type { VehicleActorState } from "../../shared/vehicleState";

/** Actual ghost tractors use independently paced, deterministic lap paths.
 * Their visuals never become terrain or player collision geometry. */
export function NeighborRaceGhosts({
  route,
  readSession,
}: {
  route: TimeTrialRoute;
  readSession: () => FarmVehicleSession;
}) {
  const [vehicles] = useState<VehicleActorState[]>(() =>
    neighborRaceRivals.map(() => ({
      position: new Vector3(route.start.center.x, route.start.center.y, route.start.center.z),
      velocity: new Vector3(),
      rotationY: 0,
      speed: 0,
      steerAngle: 0,
      wheelSpin: 0,
      bodyRoll: 0,
      driftAmount: 0,
      handbrakeAmount: 0,
      brakeLightAmount: 0,
      reverseLightAmount: 0,
    })),
  );
  const colors = ["#7d9eca", "#e2b250", "#81b56d"];
  useFrame(() => {
    const race = readSession().race;
    if (!race?.competition || race.phase !== "running") return;
    neighborRaceRivals.forEach((rival, i) => {
      const actor = vehicles[i]!,
        pose = rivalPose(route, race.elapsedMs, rival.finishMs);
      // A slight lateral stagger improves separation of the transparent replay
      // silhouettes on the same centreline; competition times are independent.
      const offset = (i - 1) * 2.0;
      actor.position.set(
        pose.position.x + Math.cos(pose.yaw) * offset,
        pose.position.y + 0.03,
        pose.position.z - Math.sin(pose.yaw) * offset,
      );
      actor.rotationY = pose.yaw;
      actor.speed = pose.speed;
      actor.wheelSpin = pose.distance / 0.55;
    });
  });
  return (
    <group name="neighborhood-race-ghosts">
      {vehicles.map((state, i) => (
        <FarmTractor
          key={neighborRaceRivals[i]!.id}
          state={state}
          lod="low"
          color={colors[i]}
          ghost
        />
      ))}
    </group>
  );
}
