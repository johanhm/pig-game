import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type MutableRefObject } from "react";
import type { Group } from "three";
import {
  canBoardTraffic,
  trafficYieldFactor,
  trafficFollowFactor,
  type LiveTrafficCar,
} from "../shared/trafficDrive";
import type { VehicleActorState } from "../shared/vehicleState";
import type { Vector3Like } from "../../domain/model";
import { TerrainMaterial } from "../../domain/terrain";
import type { TerrainReader } from "../../domain/world/terrainCollision";
import type { OpenWorldRenderView } from "../../domain/world/types";
import type { TerrainVisualCoverage } from "../scenery/terrain/visualTerrainCoverage";
import {
  nearbyTrafficRoads,
  trafficClock,
  trafficPassBy,
  trafficPose,
  trafficRoads,
  trafficSurface,
  TRAFFIC_CAP,
} from "../shared/roadTraffic";

const palette = ["#31566e", "#c64335", "#e7b554", "#426649", "#e9e9df", "#55586c"];
const ignoreRay = () => undefined;

export function RoadTraffic({
  view,
  getFocus,
  paused,
  onPassBy,
  read,
  coverage,
  cars,
  claimed,
  walking,
  onCandidate,
  parkedCar,
}: {
  view: OpenWorldRenderView;
  getFocus: () => Vector3Like;
  paused: () => boolean;
  onPassBy?: () => void;
  read?: TerrainReader;
  coverage?: TerrainVisualCoverage;
  cars: MutableRefObject<readonly LiveTrafficCar[]>;
  claimed: MutableRefObject<string | null>;
  walking: () => boolean;
  onCandidate: (car: LiveTrafficCar | null) => void;
  parkedCar: () => LiveTrafficCar | null;
}) {
  const plan = useMemo(
    () => trafficRoads(view.roadNavigationNodes, view.plannedTerrain?.roadCells ?? []),
    [view.roadNavigationNodes, view.plannedTerrain],
  );
  const refs = useRef<(Group | null)[]>([]);
  const time = useRef(0),
    scan = useRef(1),
    cooldown = useRef(0);
  const candidates = useRef<ReturnType<typeof nearbyTrafficRoads>>([]);
  const prior = useRef(new Map<string, number>());
  const phases = useRef(new Map<string, number>());
  useFrame((_, delta) => {
    const isPaused = paused();
    const focus = getFocus();
    time.current = trafficClock(time.current, delta, isPaused);
    scan.current += delta;
    cooldown.current = Math.max(0, cooldown.current - delta);
    if (scan.current >= 0.4) {
      scan.current = 0;
      candidates.current = nearbyTrafficRoads(plan.roads, focus);
    }
    const now = new Map<string, number>();
    const visibleCars: LiveTrafficCar[] = [];
    const retainedPhases = new Map<string, number>();
    for (let i = 0; i < TRAFFIC_CAP; i++) {
      const group = refs.current[i],
        road = candidates.current[Math.floor(i / 2)];
      if (!group) continue;
      group.visible = false;
      if (!road || !read || !coverage) continue;
      const id = road.id + ":" + (i % 2);
      if (claimed.current === id) continue;
      const previousPhase = phases.current.get(id) ?? time.current;
      const previousPose = trafficPose(road, previousPhase, i % 2);
      const previousY = trafficSurface(plan.heights, previousPose.x, previousPose.z) ?? road.a.y;
      const playerFactor =
        Math.abs(focus.y - previousY) < 3 ? trafficYieldFactor(previousPose, focus) : 1;
      const parked = parkedCar();
      const otherCars = [...cars.current, ...(parked ? [parked] : [])];
      const factor = Math.min(
        playerFactor,
        ...otherCars
          .filter(
            (c) =>
              c.id !== id && c.id !== claimed.current && Math.abs(c.position.y - previousY) < 2,
          )
          .map((c) => trafficFollowFactor(previousPose, c.position)),
      );
      const phase = trafficClock(previousPhase, delta * factor, isPaused);
      retainedPhases.set(id, phase);
      const p = trafficPose(road, phase, i % 2);
      const h = trafficSurface(plan.heights, p.x, p.z);
      if (h === undefined) continue;
      // Hide instead of floating over an edited/unstreamed road or intersecting the avatar.
      const distance = Math.hypot(p.x - focus.x, p.z - focus.z);
      if (distance < 1.05 || Math.abs(h - focus.y) > 16) continue;
      const supported = [
        [-0.52, -0.97],
        [-0.52, 0.97],
        [0.52, -0.97],
        [0.52, 0.97],
        [0, 0],
      ].every(([s, d]) => {
        const x = p.x + Math.cos(p.yaw) * s + Math.sin(p.yaw) * d,
          z = p.z - Math.sin(p.yaw) * s + Math.cos(p.yaw) * d;
        const y = trafficSurface(plan.heights, x, z);
        return (
          y !== undefined &&
          Math.abs(y - h) <= 1 &&
          typeof read([Math.floor(x), y - 1, Math.floor(z)]) === "number" &&
          read([Math.floor(x), y - 1, Math.floor(z)]) !== TerrainMaterial.Air &&
          read([Math.floor(x), y, Math.floor(z)]) === TerrainMaterial.Air &&
          coverage.supports([x, y, z])
        );
      });
      if (
        !supported ||
        visibleCars.some((c) => Math.hypot(c.position.x - p.x, c.position.z - p.z) < 1.25)
      )
        continue;
      group.visible = true;
      group.position.set(p.x, h + 0.035, p.z);
      group.rotation.y = p.yaw;
      visibleCars.push({
        id,
        position: { x: p.x, y: h, z: p.z },
        yaw: p.yaw,
        color: palette[i]!,
        stopped: factor === 0,
      });
      if (
        trafficPassBy(prior.current.get(id) ?? distance, distance, cooldown.current, isPaused) &&
        Math.abs(h - focus.y) < 3
      ) {
        onPassBy?.();
        cooldown.current = 4;
      }
      now.set(id, distance);
    }
    prior.current = now;
    phases.current = retainedPhases;
    cars.current = visibleCars;
    const closest =
      walking() && !isPaused
        ? visibleCars
            .filter((c) => canBoardTraffic(c, focus))
            .sort(
              (a, b) =>
                Math.hypot(a.position.x - focus.x, a.position.z - focus.z) -
                Math.hypot(b.position.x - focus.x, b.position.z - focus.z),
            )[0]
        : null;
    onCandidate(closest ?? null);
  });
  return (
    <group name="ambient-road-traffic">
      {Array.from({ length: TRAFFIC_CAP }, (_, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
          visible={false}
        >
          <TrafficCarShape color={palette[i]!} />
        </group>
      ))}
    </group>
  );
}

function TrafficCarShape({ color }: { color: string }) {
  return (
    <>
      <mesh position={[0, 0.36, 0]} raycast={ignoreRay}>
        <boxGeometry args={[1.15, 0.44, 2.1]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.67, -0.12]} raycast={ignoreRay}>
        <boxGeometry args={[1, 0.38, 1.08]} />
        <meshStandardMaterial color="#476777" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.89, -0.12]} raycast={ignoreRay}>
        <boxGeometry args={[1.03, 0.09, 1.13]} />
        <meshStandardMaterial color={color} />
      </mesh>
      {[-1, 1].flatMap((s) =>
        [-0.69, 0.69].map((z) => (
          <mesh
            key={s + ":" + z}
            position={[s * 0.56, 0.19, z]}
            rotation={[0, 0, Math.PI / 2]}
            raycast={ignoreRay}
          >
            <cylinderGeometry args={[0.19, 0.19, 0.14, 10]} />
            <meshStandardMaterial color="#242628" />
          </mesh>
        )),
      )}
      {[-0.37, 0.37].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.42, 1.06]} raycast={ignoreRay}>
            <boxGeometry args={[0.24, 0.13, 0.024]} />
            <meshStandardMaterial color="#fff4cc" emissive="#fff0ae" emissiveIntensity={0.35} />
          </mesh>
          <mesh position={[x, 0.42, -1.06]} raycast={ignoreRay}>
            <boxGeometry args={[0.24, 0.13, 0.024]} />
            <meshStandardMaterial color="#b21d24" emissive="#b21d24" emissiveIntensity={0.24} />
          </mesh>
        </group>
      ))}
    </>
  );
}
export function DrivenTrafficCar({ state, color }: { state: VehicleActorState; color: string }) {
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (ref.current) {
      ref.current.position.copy(state.position);
      ref.current.position.y += 0.035;
      ref.current.rotation.set(
        state.terrainPitch ?? 0,
        state.rotationY,
        state.terrainRoll ?? 0,
        "YXZ",
      );
    }
  });
  return (
    <group name="driven-traffic-car" ref={ref}>
      <TrafficCarShape color={color} />
    </group>
  );
}
