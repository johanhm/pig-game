import { useEffect, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { DirectionalLight, Group, Mesh, Vector3 } from "three";
import { TerrainMaterial, type CellCoord } from "../../domain/terrain";
import type { MiningTool } from "../../domain/mining";
import {
  advanceTerrainAvatar,
  createTerrainAvatar,
  recallTerrainAvatar,
  terrainCellFromFace,
  type AvatarStatus,
  type TerrainReader,
} from "../../domain/world/terrainCollision";
import type { TerrainAuthority } from "../../domain/world/terrainAuthority";
import type { TerrainDescriptor } from "../../domain/world/terrainDescriptor";
import type { LoadedTerrainSubset } from "../../domain/world/terrainMutation";
import type { CoordinateTuple } from "../../domain/world/types";
import {
  TerrainWorldLayer,
  TerrainWorldRenderController,
  type TerrainVisualKnowledge,
} from "./TerrainWorldLayer";
import { terrainVisualAtmosphere } from "../scenery/terrain/terrainVisualAtmosphere";

export interface TerrainDigIntent {
  readonly origin: CoordinateTuple;
  readonly target: CellCoord;
  readonly tool: MiningTool;
  readonly readyRevisions: Readonly<Record<string, number>>;
}
export interface TerrainSceneStatus {
  readonly feet: CoordinateTuple;
  readonly target: CellCoord | null;
  readonly targetMaterial: TerrainMaterial | null;
  readonly revision: number;
  readonly resident: number;
  readonly selected: number;
  readonly drawable: number;
  readonly distantColumns: number;
  readonly distantTriangles: number;
  readonly distantMinY: number | null;
  readonly distantMaxY: number | null;
  readonly distantPending: boolean;
  readonly distantFailed: boolean;
  readonly logicalResident: number;
  readonly pending: number;
  readonly collision: AvatarStatus;
  readonly ready: boolean;
  readonly workerFailures: number;
}
export interface TerrainExcavationSceneProps {
  readonly authority: TerrainAuthority;
  readonly descriptor: TerrainDescriptor;
  readonly subset: LoadedTerrainSubset | null;
  readonly dirtyChunks?: readonly string[];
  readonly initialFeet: CoordinateTuple;
  readonly initialHeading?: CoordinateTuple;
  readonly protectedCellIds: ReadonlySet<string>;
  readonly visualKnowledge?: TerrainVisualKnowledge;
  readonly controlsPaused: boolean;
  readonly tool: MiningTool;
  readonly digSequence?: number;
  readonly recallSequence?: number;
  readonly onNeedChunks: (keys: readonly string[]) => void;
  readonly onDig: (intent: TerrainDigIntent) => void;
  readonly onStatus: (status: TerrainSceneStatus) => void;
}
const zeroInput = { x: 0, z: 0 };
function eye(feet: CoordinateTuple): CoordinateTuple {
  return [feet[0], feet[1] + 1.08, feet[2]];
}
function near(origin: CoordinateTuple, cell: CellCoord): boolean {
  return (
    Math.hypot(origin[0] - cell[0] - 0.5, origin[1] - cell[1] - 0.5, origin[2] - cell[2] - 0.5) <= 3
  );
}
function validToolMaterial(material: TerrainMaterial, tool: MiningTool) {
  return tool === "shovel"
    ? material === TerrainMaterial.Grass || material === TerrainMaterial.Soil
    : material === TerrainMaterial.Stone || material === TerrainMaterial.Gem;
}
export function aimedCell(
  read: TerrainReader,
  feet: CoordinateTuple,
  heading: CoordinateTuple,
  authority: TerrainAuthority,
  protectedIds: ReadonlySet<string>,
  tool: MiningTool,
): CellCoord | null {
  const origin = eye(feet);
  for (const distance of [1.25, 1.75, 2.25]) {
    const x = Math.floor(feet[0] + heading[0] * distance),
      z = Math.floor(feet[2] + heading[2] * distance);
    for (let y = Math.floor(feet[1]) + 1; y >= Math.floor(feet[1]) - 2; y--) {
      const cell: CellCoord = [x, y, z],
        material = read(cell);
      if (
        material === "outside" ||
        material === "unready" ||
        material === TerrainMaterial.Air ||
        !validToolMaterial(material, tool)
      )
        continue;
      if (
        read([x, y + 1, z]) !== TerrainMaterial.Air ||
        !near(origin, cell) ||
        protectedIds.has(authority.claimId(cell))
      )
        continue;
      return cell;
    }
  }
  return null;
}
function keyboardInput(keys: ReadonlySet<string>) {
  return {
    x:
      Number(keys.has("d") || keys.has("arrowright")) -
      Number(keys.has("a") || keys.has("arrowleft")),
    z:
      Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup")),
  };
}
/** Renderer-only scene under the same Canvas integration seam as other world
 * modes. No storage calls; emits read-window, pose/readiness, and tool intents. */
export function TerrainExcavationScene(props: TerrainExcavationSceneProps) {
  const atmosphere = terrainVisualAtmosphere({
    visibleRadius:
      props.visualKnowledge?.complete && props.authority.identity.generatorVersion === 4 ? 185 : 42,
    mobile: true,
  });
  const [controller, setController] = useState<TerrainWorldRenderController | null>(null);
  const avatar = useRef(createTerrainAvatar(props.initialFeet));
  const sun = useRef<DirectionalLight>(null);
  const actor = useRef<Group>(null),
    marker = useRef<Mesh>(null);
  const keys = useRef(new Set<string>()),
    heading = useRef<CoordinateTuple>(props.initialHeading ?? [0, 0, -1]);
  const selected = useRef<CellCoord | null>(null),
    jump = useRef(false),
    dig = useRef(false),
    recall = useRef(false);
  const lastDigSequence = useRef(props.digSequence),
    lastRecallSequence = useRef(props.recallSequence);
  const lastSubset = useRef<LoadedTerrainSubset | null>(null);
  const requested = useRef(""),
    lastTick = useRef(0),
    lastEmit = useRef(0),
    cameraInitialized = useRef(false);
  const lastStatus = useRef("");
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    const owned = new TerrainWorldRenderController(props.authority, props.descriptor);
    setController(owned);
    return () => owned.dispose();
  }, [props.authority, props.descriptor]);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (latest.current.controlsPaused) return;
      const key = event.key.toLowerCase();
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "arrowup",
          "arrowdown",
          "arrowleft",
          "arrowright",
          " ",
          "e",
          "r",
        ].includes(key)
      )
        event.preventDefault();
      keys.current.add(key);
      if (!event.repeat && key === " ") jump.current = true;
      if (!event.repeat && key === "e") dig.current = true;
      if (!event.repeat && key === "r") recall.current = true;
    };
    const up = (event: KeyboardEvent) => keys.current.delete(event.key.toLowerCase());
    const blur = () => {
      keys.current.clear();
      jump.current = false;
      dig.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  useEffect(() => {
    if (props.controlsPaused) {
      keys.current.clear();
      jump.current = false;
      dig.current = false;
    }
  }, [props.controlsPaused]);
  useEffect(() => {
    if (props.digSequence !== lastDigSequence.current) {
      lastDigSequence.current = props.digSequence;
      dig.current = true;
    }
  }, [props.digSequence]);
  useEffect(() => {
    if (props.recallSequence !== lastRecallSequence.current) {
      lastRecallSequence.current = props.recallSequence;
      recall.current = true;
    }
  }, [props.recallSequence]);
  useFrame(({ camera, clock }, delta) => {
    if (!controller) return;
    const { feet } = avatar.current;
    const t = clock.elapsedTime;
    if (
      t - lastTick.current > 0.08 ||
      lastTick.current === 0 ||
      lastSubset.current !== props.subset
    ) {
      if (lastSubset.current && props.subset === null) requested.current = "";
      lastSubset.current = props.subset;
      lastTick.current = t;
      const focusKeys = controller.requiredKeys(feet),
        signature = focusKeys.join("|");
      if (signature !== requested.current) {
        requested.current = signature;
        props.onNeedChunks(focusKeys);
      }
      controller.update(feet, props.subset, props.dirtyChunks, props.visualKnowledge);
    }
    const input = props.controlsPaused ? zeroInput : keyboardInput(keys.current);
    if (input.x || input.z) {
      const length = Math.hypot(input.x, input.z);
      heading.current = [input.x / length, 0, input.z / length];
      selected.current = null;
    }
    const moved = props.controlsPaused
      ? { avatar: avatar.current, status: "waiting" as const }
      : advanceTerrainAvatar(
          controller.read,
          avatar.current,
          { ...input, jump: jump.current },
          delta,
        );
    jump.current = false;
    avatar.current = moved.avatar;
    if (recall.current) {
      recall.current = false;
      const safe = recallTerrainAvatar(controller.read, avatar.current);
      if (safe) avatar.current = safe;
    }
    const pose = avatar.current.feet,
      origin = eye(pose);
    if (sun.current) {
      sun.current.position.set(
        pose[0] + atmosphere.sun.offset[0],
        pose[1] + atmosphere.sun.offset[1],
        pose[2] + atmosphere.sun.offset[2],
      );
      sun.current.target.position.set(...pose);
      sun.current.target.updateMatrixWorld();
    }
    if (actor.current) {
      actor.current.position.set(...pose);
      actor.current.rotation.y = Math.atan2(heading.current[0], heading.current[2]);
    }
    let target = selected.current;
    if (target && (!near(origin, target) || controller.read(target) === TerrainMaterial.Air))
      target = null;
    target =
      target ??
      aimedCell(
        controller.read,
        pose,
        heading.current,
        props.authority,
        props.protectedCellIds,
        props.tool,
      );
    const targetValue = target ? controller.read(target) : null;
    const targetMaterial = typeof targetValue === "number" ? targetValue : null;
    if (marker.current) {
      marker.current.visible =
        target !== null && targetMaterial !== null && targetMaterial !== TerrainMaterial.Air;
      if (target) marker.current.position.set(target[0] + 0.5, target[1] + 0.5, target[2] + 0.5);
    }
    if (dig.current) {
      dig.current = false;
      if (target && !props.controlsPaused)
        props.onDig({
          origin,
          target,
          tool: props.tool,
          readyRevisions: controller.readyRevisions,
        });
    }
    const cameraSign = (props.initialHeading?.[2] ?? -1) > 0 ? -1 : 1;
    const desired = new Vector3(
      pose[0] + atmosphere.cameraHint[0],
      pose[1] + atmosphere.cameraHint[1],
      pose[2] + atmosphere.cameraHint[2] * cameraSign,
    );
    if (!cameraInitialized.current) {
      camera.position.copy(desired);
      cameraInitialized.current = true;
    } else camera.position.lerp(desired, Math.min(1, delta * 6));
    camera.lookAt(pose[0], pose[1] + 0.6, pose[2] - 1.4 * cameraSign);
    if (t - lastEmit.current > 0.16 || lastEmit.current === 0) {
      lastEmit.current = t;
      const status: TerrainSceneStatus = {
        feet: pose,
        target,
        targetMaterial,
        revision: props.subset?.journal.revision ?? -1,
        resident: controller.status.resident,
        selected: controller.status.selected,
        drawable: controller.status.drawable,
        distantColumns: controller.status.distantColumns,
        distantTriangles: controller.status.distantTriangles,
        distantMinY: controller.status.distantMinY,
        distantMaxY: controller.status.distantMaxY,
        distantPending: controller.status.distantPending,
        distantFailed: controller.status.distantFailed,
        logicalResident: controller.status.logicalResident,
        pending: controller.status.pending + controller.status.inFlight,
        collision: moved.status,
        ready: moved.status === "ready" || moved.status === "blocked",
        workerFailures: controller.status.failed,
      };
      const serialized = JSON.stringify(status);
      if (serialized !== lastStatus.current) {
        lastStatus.current = serialized;
        props.onStatus(status);
      }
    }
  });
  function select(event: ThreeEvent<PointerEvent>) {
    if (props.controlsPaused || !event.face || !controller) return;
    event.stopPropagation();
    const point = event.point.toArray() as [number, number, number],
      normal = event.face.normal.toArray() as [number, number, number];
    const cell = terrainCellFromFace(point, normal);
    if (cell && near(eye(avatar.current.feet), cell) && typeof controller.read(cell) === "number")
      selected.current = cell;
  }
  return (
    <>
      <color attach="background" args={[atmosphere.sky]} />
      <fog attach="fog" args={[atmosphere.fog.color, atmosphere.fog.near, atmosphere.fog.far]} />
      <hemisphereLight
        args={[
          atmosphere.hemisphere.sky,
          atmosphere.hemisphere.ground,
          atmosphere.hemisphere.intensity,
        ]}
      />
      <directionalLight
        ref={sun}
        color={atmosphere.sun.color}
        position={[
          props.initialFeet[0] + atmosphere.sun.offset[0],
          props.initialFeet[1] + atmosphere.sun.offset[1],
          props.initialFeet[2] + atmosphere.sun.offset[2],
        ]}
        intensity={atmosphere.sun.intensity}
        castShadow
        shadow-mapSize={[atmosphere.sun.shadowMapSize, atmosphere.sun.shadowMapSize]}
        shadow-camera-left={-atmosphere.sun.shadowHalfSpan}
        shadow-camera-right={atmosphere.sun.shadowHalfSpan}
        shadow-camera-top={atmosphere.sun.shadowHalfSpan}
        shadow-camera-bottom={-atmosphere.sun.shadowHalfSpan}
      />
      {controller && <TerrainWorldLayer controller={controller} onPointerDown={select} />}
      <group ref={actor} position={[...props.initialFeet]}>
        <mesh position={[0, 0.68, 0]} castShadow>
          <capsuleGeometry args={[0.29, 0.48, 5, 10]} />
          <meshStandardMaterial color="#c66b47" />
        </mesh>
        <mesh position={[0, 1.2, 0]} castShadow>
          <sphereGeometry args={[0.29, 12, 10]} />
          <meshStandardMaterial color="#f0c4a0" />
        </mesh>
        <mesh position={[0, 1.43, 0]} castShadow>
          <sphereGeometry args={[0.25, 12, 8]} />
          <meshStandardMaterial color="#805b42" />
        </mesh>
      </group>
      <mesh ref={marker} visible={false}>
        <boxGeometry args={[1.035, 1.035, 1.035]} />
        <meshBasicMaterial color="#ecb929" wireframe transparent opacity={0.9} />
      </mesh>
    </>
  );
}
