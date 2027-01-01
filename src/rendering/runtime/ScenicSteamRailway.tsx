import {
  advanceTrainSound,
  canTrainToot,
  initialTrainSound,
  type TrainSoundCue,
} from "../shared/trainSound";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as T from "three";
import type { Vector3Like } from "../../domain/model";
import type { ScenicRailway } from "../../domain/world/types";
import {
  railwayPose,
  trainDistance,
  TRAIN_OFFSETS,
  railwayTouchesEditedColumns,
  railwayClock,
} from "../../domain/world/scenicRailway";
import { createSteamTrainModel } from "../actors/models/steamTrainModel";
import { disposeModel } from "../actors/models/geometry";
import { createViaductModel } from "../scenery/scenicRailwayGeometry";
import type { TerrainVisualCoverage } from "../scenery/terrain/visualTerrainCoverage";

const ignoreRay = () => undefined;
const STEAM_COUNT = 7;
const ACTIVE_DISTANCE = 120;
function decorative(root: T.Group) {
  root.traverse((o) => {
    if (o instanceof T.Mesh) {
      o.raycast = ignoreRay;
      o.castShadow = false;
      o.receiveShadow = true;
    }
  });
  return root;
}
export function ScenicSteamRailway({
  railway,
  getFocus,
  paused,
  coverage,
  editedColumns,
  editedColumnsComplete,
  onSound,
}: {
  railway: ScenicRailway;
  getFocus: () => Vector3Like;
  paused: () => boolean;
  coverage?: TerrainVisualCoverage;
  editedColumns?: ReadonlySet<string>;
  editedColumnsComplete?: boolean;
  onSound?: (cue: TrainSoundCue) => void;
}) {
  const bridge = useMemo(() => decorative(createViaductModel(railway)), [railway]);
  const consist = useMemo(
    () =>
      ["engine", "tender", "coach", "coach"].map((k) =>
        decorative(createSteamTrainModel(k as "engine" | "tender" | "coach")),
      ),
    [],
  );
  const distantConsist = useMemo(
    () =>
      (["engine", "tender", "coach", "coach"] as const).map((k) =>
        decorative(createSteamTrainModel(k, false)),
      ),
    [],
  );
  const root = useRef<T.Group>(null),
    puffs = useRef<(T.Mesh | null)[]>([]);
  const steamGeometry = useMemo(() => new T.IcosahedronGeometry(1, 1), []);
  const steamMaterials = useMemo(
    () =>
      Array.from(
        { length: STEAM_COUNT },
        () =>
          new T.MeshStandardMaterial({
            color: "#f5f3ec",
            roughness: 1,
            transparent: true,
            opacity: 0.6,
            depthWrite: false,
          }),
      ),
    [],
  );
  const sound = useRef(initialTrainSound());
  const time = useRef(0),
    lastScan = useRef(1),
    ready = useRef(false);
  const excavated = useMemo(
    () =>
      !editedColumnsComplete ||
      !editedColumns ||
      railwayTouchesEditedColumns(railway, editedColumns),
    [railway, editedColumns, editedColumnsComplete],
  );
  useEffect(
    () => () => {
      const maps = new Set<T.Texture>();
      bridge.traverse((object) => {
        if (
          object instanceof T.Mesh &&
          object.material instanceof T.MeshStandardMaterial &&
          object.material.map
        )
          maps.add(object.material.map);
      });
      maps.forEach((map) => map.dispose());
      disposeModel(bridge);
    },
    [bridge],
  );
  useEffect(
    () => () => {
      consist.forEach(disposeModel);
      distantConsist.forEach(disposeModel);
      steamGeometry.dispose();
      steamMaterials.forEach((m) => m.dispose());
    },
    [consist, distantConsist, steamGeometry, steamMaterials],
  );
  useFrame((_, delta) => {
    if (!root.current) return;
    const focus = getFocus(),
      near =
        Math.hypot(focus.x - railway.center.x, focus.z - railway.center.z) < ACTIVE_DISTANCE &&
        Math.abs(focus.y - railway.center.y) < 85;
    lastScan.current += delta;
    if (lastScan.current >= 0.35) {
      lastScan.current = 0;
      // Any nearby route footing may be the first streamed terrain triangle.
      // Checking each only on this bounded cadence keeps the entire oval visible
      // when arriving at a station or lake from different directions.
      ready.current =
        !!coverage && railway.points.some((p) => coverage.supports([p.x, p.supportY, p.z]));
    }
    root.current.visible = near && ready.current && !excavated;
    const isPaused = paused();
    if (!root.current.visible) {
      sound.current = advanceTrainSound(sound.current, 0, Infinity, delta, false).state;
      return;
    }
    time.current = railwayClock(time.current, delta, isPaused);
    const distance = trainDistance(railway, time.current);
    const detailed = Math.hypot(focus.x - railway.center.x, focus.z - railway.center.z) < 58;
    for (const [cars, visible] of [
      [consist, detailed],
      [distantConsist, !detailed],
    ] as const) {
      cars.forEach((car, i) => {
        car.visible = visible;
        if (!visible) return;
        const p = railwayPose(railway, distance - TRAIN_OFFSETS[i]);
        car.position.set(p.x, p.y + 0.18, p.z);
        car.rotation.set(p.pitch, p.yaw, 0, "YXZ");
        if (detailed)
          car.traverse((o) => {
            if (o.name.startsWith("wheel-spin-")) o.rotation.x = distance / 0.43;
          });
      });
    }
    const loco = railwayPose(railway, distance);
    const audio = advanceTrainSound(
      sound.current,
      distance,
      Math.hypot(focus.x - loco.x, focus.y - loco.y, focus.z - loco.z),
      delta,
      !isPaused,
    );
    sound.current = audio.state;
    if (audio.cue) onSound?.(audio.cue);
    for (let i = 0; i < STEAM_COUNT; i++) {
      const puff = puffs.current[i];
      if (!puff) continue;
      const age = (time.current * 0.68 + i / STEAM_COUNT) % 1;
      const back = 1.27 - age * 3.1;
      puff.position.set(
        loco.x + Math.sin(loco.yaw) * back + age * 0.48,
        loco.y + 3.3 + age * 3.5,
        loco.z + Math.cos(loco.yaw) * back,
      );
      puff.scale.setScalar(0.13 + age * 0.88);
      steamMaterials[i].opacity = (1 - age) * 0.63;
    }
  });
  // One simple moving hitbox per visible car, shared by both model LODs.
  // Never pick hidden/paused vehicles or a previous LOD. Clicks do not walk
  // into the terrain behind the train, and orbit drags remain uninterrupted.
  function clickBox(car: T.Group, i: number) {
    return (
      <mesh
        name="steam-train-whistle-interaction"
        position={[0, 1.55, 0]}
        raycast={function (this: T.Mesh, raycaster, intersections) {
          if (root.current?.visible && car.visible && !paused())
            T.Mesh.prototype.raycast.call(this, raycaster, intersections);
        }}
        onClick={(event) => {
          if (
            !canTrainToot(
              !!root.current?.visible && car.visible,
              paused(),
              event.nativeEvent.button,
              event.delta,
            )
          )
            return;
          event.stopPropagation();
          onSound?.("trainToot");
        }}
      >
        <boxGeometry args={[2.45, i === 0 ? 3.2 : 2.85, 4.65]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    );
  }
  return (
    <group name="scenic-steam-railway" ref={root} visible={false}>
      <primitive object={bridge} />
      {consist.map((car, i) => (
        <primitive key={i} object={car}>
          {clickBox(car, i)}
        </primitive>
      ))}
      {distantConsist.map((car, i) => (
        <primitive key={i + "far"} object={car}>
          {clickBox(car, i)}
        </primitive>
      ))}
      {steamMaterials.map((material, i) => (
        <mesh
          key={i}
          ref={(o) => {
            puffs.current[i] = o;
          }}
          geometry={steamGeometry}
          material={material}
          raycast={ignoreRay}
        />
      ))}
    </group>
  );
}
