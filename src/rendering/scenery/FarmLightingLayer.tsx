import { useMemo, useEffect, useRef, useSyncExternalStore, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Vector3Like } from "../../domain/model";
import type { FarmhouseLayout } from "../../domain/world/farmhouse";
import type { OpenWorldRenderView } from "../../domain/world/types";
import { type TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";
import { noCoverageSnapshot, noCoverageSubscription } from "./terrain/visualSceneryGround";
import { ToyBuilder } from "./playground/toyGeometry";
import {
  farmLightingPlan,
  MAX_ACTIVE_FARM_LIGHTS,
  nearestFarmLights,
  type FarmLamp,
} from "./farmLighting";
import { sampleWorldAtmosphere } from "./worldAtmosphere";

export function farmLampGeometry(lamps: readonly FarmLamp[]) {
  if (!lamps.length) return undefined;
  const metal = new ToyBuilder(),
    glass = new ToyBuilder();
  const iron = "#393f3c",
    copper = "#946646";
  for (const l of lamps) {
    const [x, y, z] = l.lamp;
    const turn = (dx: number, dy: number, dz: number): [number, number, number] => [
      x + Math.cos(l.yaw) * dx + Math.sin(l.yaw) * dz,
      y + dy,
      z - Math.sin(l.yaw) * dx + Math.cos(l.yaw) * dz,
    ];
    if (l.kind === "post") {
      const [gx, gy, gz] = l.ground;
      metal.cylinder(0.055, 0.1, 0.09, copper, [gx, gy + 0.045, gz]);
      metal.cylinder(0.035, 0.055, 1.43, iron, [gx, gy + 0.74, gz]);
    } else {
      metal.box([0.11, 0.24, 0.04], iron, turn(0, 0, -0.13), [0, l.yaw, 0]);
      metal.box([0.047, 0.047, 0.17], iron, turn(0, -0.16, -0.07), [0, l.yaw, 0]);
    }
    // A compact six-sided lantern, cap, bronze lip, warm glass and thin frame.
    metal.cylinder(0.095, 0.14, 0.052, iron, turn(0, -0.155, 0));
    glass.cylinder(0.102, 0.084, 0.23, "#f7dfa7", turn(0, -0.011, 0));
    metal.cylinder(0.045, 0.15, 0.1, iron, turn(0, 0.155, 0));
    metal.cylinder(0.023, 0.035, 0.035, copper, turn(0, 0.218, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      metal.box(
        [0.012, 0.25, 0.012],
        iron,
        turn(Math.cos(a) * 0.103, -0.015, Math.sin(a) * 0.103),
        [0, l.yaw, 0],
      );
    }
  }
  return { metal: metal.finish(), glass: glass.finish() };
}

export function FarmLightingLayer({
  view,
  house,
  coverage,
  clock,
  getFocus,
}: {
  view: OpenWorldRenderView;
  house?: FarmhouseLayout;
  coverage?: TerrainVisualCoverage;
  clock: MutableRefObject<number>;
  getFocus: () => Vector3Like;
}) {
  const version = useSyncExternalStore(
    coverage?.subscribe ?? noCoverageSubscription,
    coverage?.getSnapshot ?? noCoverageSnapshot,
    noCoverageSnapshot,
  );
  const planned = useMemo(
    () => (coverage ? farmLightingPlan(view, house, coverage, version) : []),
    [view, house, coverage, version],
  );
  // Equivalent streamed read-models must not rebuild vertex buffers.
  const signature = JSON.stringify(planned);
  const stable = useRef({ signature, lamps: planned });
  if (stable.current.signature !== signature) stable.current = { signature, lamps: planned };
  const lamps = stable.current.lamps;
  const geometry = useMemo(() => farmLampGeometry(lamps), [lamps]);
  useEffect(
    () => () => {
      geometry?.metal.dispose();
      geometry?.glass.dispose();
    },
    [geometry],
  );
  const glassMaterial = useRef<T.MeshStandardMaterial>(null);
  const lights = useRef<(T.PointLight | null)[]>([]);
  const last = useRef(-Infinity);
  const strength = useRef(0);
  useFrame((state) => {
    if (state.clock.elapsedTime - last.current < 0.17) return;
    last.current = state.clock.elapsedTime;
    strength.current = sampleWorldAtmosphere(clock.current).farmLights;
    if (glassMaterial.current) glassMaterial.current.emissiveIntensity = strength.current * 2.15;
    const closest = nearestFarmLights(lamps, getFocus());
    const activeCount = strength.current > 0.015 ? closest.length : 0;
    const canvas = state.gl.domElement;
    if (canvas.dataset.farmLightCount !== String(activeCount))
      canvas.dataset.farmLightCount = String(activeCount);
    if (canvas.dataset.farmLanternCount !== String(lamps.length))
      canvas.dataset.farmLanternCount = String(lamps.length);
    for (let i = 0; i < MAX_ACTIVE_FARM_LIGHTS; i++) {
      const light = lights.current[i],
        lamp = closest[i];
      if (!light) continue;
      light.visible = !!lamp && strength.current > 0.015;
      if (lamp) light.position.set(...lamp.lamp);
      light.intensity = strength.current * 12;
    }
  });
  return (
    <group name="farm-night-lighting">
      {geometry && (
        <>
          <mesh geometry={geometry.metal} name="farm-lantern-fixtures">
            <meshStandardMaterial vertexColors roughness={0.85} />
          </mesh>
          <mesh geometry={geometry.glass} name="farm-lantern-glass">
            <meshStandardMaterial
              ref={glassMaterial}
              vertexColors
              roughness={0.72}
              emissive="#ffc079"
              emissiveIntensity={0}
            />
          </mesh>
        </>
      )}
      {Array.from({ length: MAX_ACTIVE_FARM_LIGHTS }, (_, i) => (
        <pointLight
          key={i}
          ref={(l) => {
            lights.current[i] = l;
          }}
          visible={false}
          color="#ffc785"
          intensity={0}
          distance={9}
          decay={2}
          castShadow={false}
        />
      ))}
    </group>
  );
}
