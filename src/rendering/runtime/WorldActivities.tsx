import { mushroomGeometry } from "../scenery/playground/mushroomGeometry";
import { mushroomId, type MushroomProgress } from "../../domain/activities/mushrooms";
import {
  appleHarvestReady,
  type OrchardRemovedFruit,
} from "../../domain/activities/orchardPicking";
import { orchardAppleId, orchardWorld } from "../../domain/activities/orchard";
import { orchardGeometry } from "../scenery/playground/orchardGeometry";
import { farmShopId } from "../../domain/activities/farmShop";
import { useCallback, useLayoutEffect, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { farmhouseGeometry } from "../scenery/playground/farmhouseGeometry";
import type { FarmhouseLayout } from "../../domain/world/farmhouse";
import { createGoldenTractorTrophy } from "../actors/farmVehicles/tractorTrophy";
import { farmhouseWorld } from "../../domain/world/farmhouse";
import { createFootbathCompanion, showFootbathCompanion } from "../actors/models/footbathCompanion";
import { disposeModel } from "../actors/models/geometry";
import type { PlayerOutfit, Vector3Like } from "../../domain/model";
import {
  activityHud,
  canStartWorldActivity,
  giantPlaygroundId,
  isActivityVisible,
  playgroundInputToLocal,
  playgroundToWorld,
  vehicleBlocksActivity,
  worldToPlayground,
  type ActivityRuntimeProps,
  type WorldActivityTarget,
} from "../../domain/activities/world";
import { enterPlayground, initialPlayground } from "../../domain/playground/physics";
import { PlaygroundGraphics } from "../scenery/playground/PlaygroundGraphics";
import { advancePlaygroundFrame } from "../scenery/playground/playgroundFrame";
import { gardenGeometry, gardenGlassGeometry } from "../scenery/playground/gardenGeometry";
import { cellarId, kitchenId, type PantryProgress } from "../../domain/activities/pantry";
import { careId } from "../../domain/activities/animalCare";
import type { GardenSession } from "../../domain/activities/garden";
import { activityStationGeometry } from "../scenery/playground/activityStationGeometry";
import { WorldHtmlLabel } from "../overlays/WorldHtmlLabel";
import { combinedPlaygroundInput, usePlaygroundKeyboard } from "./activityInput";
export interface WorldActivitiesProps extends ActivityRuntimeProps {
  readonly farmhouse?: FarmhouseLayout;
  readonly orchardAppleRemoved?: OrchardRemovedFruit;
  readonly spaCharacterId?: string;
  readonly spaOutfit?: PlayerOutfit;
  readonly getPlayerPosition: () => Vector3Like;
  readonly isVehicleOccupied: () => boolean;
  readonly onApproach: (nodeId: string) => void;
  readonly focusRef: MutableRefObject<Vector3Like | null>;
}
function Farmhouse({ layout, footbath }: { layout: FarmhouseLayout; footbath: boolean }) {
  const host = useRef<THREE.Group>(null);
  useLayoutEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const geometry = farmhouseGeometry();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    // Real terrain underneath stays the pointer/click-walk surface.
    mesh.raycast = () => undefined;
    parent.add(mesh);
    return () => {
      parent.remove(mesh);
      geometry.dispose();
      material.dispose();
    };
  }, []);
  useLayoutEffect(() => {
    const parent = host.current;
    if (!parent || !footbath) return;
    const companion = createFootbathCompanion();
    parent.add(companion);
    return () => {
      parent.remove(companion);
      disposeModel(companion);
    };
  }, [footbath]);
  useLayoutEffect(() => {
    const parent = host.current;
    if (!parent || !layout.tractorTrophy) return;
    const trophy = createGoldenTractorTrophy();
    parent.add(trophy);
    return () => {
      parent.remove(trophy);
      disposeModel(trophy);
    };
  }, [layout.tractorTrophy]);
  return (
    <group
      name="village-walk-in-farmhouse"
      ref={host}
      position={[layout.origin.x, layout.origin.y, layout.origin.z]}
      rotation={[0, layout.yaw, 0]}
    />
  );
}
function ActivityStation({
  target,
  garden,
  pantry,
  mushrooms,
  orchardAppleRemoved,
  sharedTreePlanted,
  onApproach,
}: {
  target: WorldActivityTarget;
  garden?: GardenSession;
  pantry?: PantryProgress;
  mushrooms?: MushroomProgress;
  orchardAppleRemoved?: OrchardRemovedFruit;
  sharedTreePlanted?: boolean;
  onApproach: () => void;
}) {
  const host = useRef<THREE.Group>(null);
  // Allocate in a reversible layout effect, not render. StrictMode's setup/cleanup replay creates a fresh owner.
  useLayoutEffect(() => {
    const parent = host.current,
      geometry =
        target.id === orchardAppleId && garden
          ? orchardGeometry(garden, orchardAppleRemoved, sharedTreePlanted)
          : target.id === "seasonal-garden" && garden
            ? gardenGeometry(garden)
            : target.id === mushroomId && mushrooms
              ? mushroomGeometry(mushrooms)
              : activityStationGeometry(target.id, pantry, mushrooms?.stored);
    if (!parent || !geometry) return;
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    const glass =
      target.id === "seasonal-garden" && garden
        ? new THREE.Mesh(
            gardenGlassGeometry(),
            new THREE.MeshStandardMaterial({
              vertexColors: true,
              roughness: 0.35,
              transparent: true,
              opacity: 0.2,
              side: THREE.DoubleSide,
              depthWrite: false,
            }),
          )
        : null;
    if (glass) parent.add(glass);
    return () => {
      parent.remove(mesh);
      geometry.dispose();
      material.dispose();
      if (glass) {
        parent.remove(glass);
        glass.geometry.dispose();
        glass.material.dispose();
      }
    };
  }, [target.id, garden, pantry, mushrooms, orchardAppleRemoved, sharedTreePlanted]);
  return (
    <group
      name={`activity-station:${target.id}`}
      ref={host}
      position={[target.position.x, target.position.y, target.position.z]}
      rotation={[0, target.yaw ?? (target.position.x < 17 ? Math.PI / 2 : -Math.PI / 2), 0]}
      onClick={(event) => {
        event.stopPropagation();
        onApproach();
      }}
    />
  );
}
function PlaygroundWorld(props: WorldActivitiesProps) {
  const {
    world,
    activeId,
    resetVersion,
    touchInput,
    onExit,
    onReset,
    onHud,
    focusRef,
    getPlayerPosition,
    isInputOwner,
  } = props;
  // Generated facilities intentionally share an immutable playground object
  // for the bound plan. As defense against a recreated but equivalent read
  // model, compare semantic layout only when its input reference changes.
  const stableLayout = useRef({
    source: world.playground,
    layout: world.playground,
    signature: null as string | null,
  });
  if (stableLayout.current.source !== world.playground) {
    const signature = JSON.stringify(world.playground);
    const previous = stableLayout.current.signature ?? JSON.stringify(stableLayout.current.layout);
    stableLayout.current = {
      source: world.playground,
      layout: signature === previous ? stableLayout.current.layout : world.playground,
      signature,
    };
  }
  const layout = stableLayout.current.layout;
  const def = layout.definition,
    active = activeId === giantPlaygroundId;
  const host = useRef<THREE.Group>(null),
    graphics = useRef<PlaygroundGraphics | null>(null),
    state = useRef(initialPlayground(def)),
    carry = useRef(0),
    lastHud = useRef("");
  const ownsPlayground = useCallback(() => isInputOwner(giantPlaygroundId), [isInputOwner]);
  const keys = usePlaygroundKeyboard(active, onExit, onReset, ownsPlayground);
  const latest = useRef({ getPlayerPosition, onExit });
  useLayoutEffect(() => {
    latest.current = { getPlayerPosition, onExit };
  }, [getPlayerPosition, onExit]);
  useLayoutEffect(() => {
    const parent = host.current;
    if (!parent) return;
    const owned = new PlaygroundGraphics(def);
    graphics.current = owned;
    parent.add(owned.group);
    owned.update(state.current);
    return () => {
      parent.remove(owned.group);
      owned.dispose();
      graphics.current = null;
      focusRef.current = null;
    };
  }, [def, focusRef]);
  useLayoutEffect(() => {
    const fresh = initialPlayground(def);
    state.current = active
      ? enterPlayground(def, fresh, worldToPlayground(layout, latest.current.getPlayerPosition()))
      : fresh;
    carry.current = 0;
    lastHud.current = "";
    if (active && !state.current.active) latest.current.onExit();
    graphics.current?.update(state.current);
    if (!active) focusRef.current = null;
  }, [active, resetVersion, def, layout, focusRef]);
  useFrame((_frame, delta) => {
    // A revoked app lease stops a stale Canvas frame immediately. If the lease
    // was just acquired but this component has not received active yet, keep
    // the already captured held keys for the first valid simulation frame.
    if (!isInputOwner(giantPlaygroundId)) {
      keys.current.clear();
      focusRef.current = null;
      return;
    }
    if (!active || !state.current.active) return;
    const input = playgroundInputToLocal(layout, combinedPlaygroundInput(keys.current, touchInput));
    const next = advancePlaygroundFrame(def, state.current, input, delta, carry.current);
    state.current = next.state;
    carry.current = next.carry;
    graphics.current?.update(next.state);
    focusRef.current = playgroundToWorld(
      layout,
      [next.state.ball.x, next.state.ball.z],
      next.state.ball.y,
    );
    const hud = activityHud(def, next.state),
      fingerprint = JSON.stringify(hud);
    if (fingerprint !== lastHud.current) {
      lastHud.current = fingerprint;
      onHud(hud);
    }
  });
  return (
    <group
      ref={host}
      name="world:giant-collection-ball"
      position={[layout.origin.x, layout.origin.y, layout.origin.z]}
      rotation={[0, layout.yaw, 0]}
    />
  );
}
/** SceneRenderer owns the live parent pose, ordinary movement and camera. This adapter does not move that actor. */
export function WorldActivities(props: WorldActivitiesProps) {
  const {
    world,
    activeId,
    discoveryEnabled,
    getPlayerPosition,
    isVehicleOccupied,
    onApproach,
    onStart,
  } = props;
  const visible = world.targets.filter((target) => isActivityVisible(target, world.playerPosition));
  const kitchenNearby = canStartWorldActivity(
    world,
    kitchenId,
    world.playerPosition,
    isVehicleOccupied(),
  );
  const giantVisible =
    activeId === giantPlaygroundId || visible.some((target) => target.id === giantPlaygroundId);
  function interact(target: WorldActivityTarget, asksJohan = false) {
    if (!discoveryEnabled || isVehicleOccupied() || vehicleBlocksActivity(world, target)) return;
    const position = getPlayerPosition();
    if (canStartWorldActivity(world, target.id, position, false)) {
      onStart(target.id, position, false, asksJohan);
    } else onApproach(target.nodeId);
  }
  return (
    <>
      {giantVisible ? <PlaygroundWorld {...props} /> : null}
      {visible.map((target) => {
        const nearby = canStartWorldActivity(
          world,
          target.id,
          world.playerPosition,
          isVehicleOccupied(),
        );
        const labelVisible =
          discoveryEnabled &&
          Math.hypot(
            target.approach.x - world.playerPosition.x,
            target.approach.z - world.playerPosition.z,
          ) < 13;
        // The two household actions stand less than a metre apart. A distant
        // drawer approach tag must never cover the reachable kitchen button.
        const actionLabelVisible =
          labelVisible &&
          !(target.id === "squeaky-drawer" && props.farmhouse && kitchenNearby && !nearby);
        const blocked = vehicleBlocksActivity(world, target);
        const ripeApple = target.id === orchardAppleId && appleHarvestReady(props.garden);
        const sharedTree = target.id === orchardAppleId && props.sharedTreePlanted;
        const sharedTreeSign = sharedTree
          ? orchardWorld(
              { position: target.position, yaw: target.yaw ?? 0 },
              { x: 1.6, y: 1.1, z: 0.9 },
            )
          : null;
        return (
          <group key={target.id}>
            {target.id === "squeaky-drawer" && props.farmhouse ? (
              <Farmhouse
                layout={props.farmhouse}
                footbath={showFootbathCompanion(props.spaCharacterId ?? "", props.spaOutfit)}
              />
            ) : target.id !== giantPlaygroundId && !target.existingProp ? (
              <ActivityStation
                target={target}
                garden={
                  target.id === "seasonal-garden" || target.id === orchardAppleId
                    ? props.garden
                    : undefined
                }
                sharedTreePlanted={
                  target.id === orchardAppleId ? props.sharedTreePlanted : undefined
                }
                orchardAppleRemoved={
                  target.id === orchardAppleId ? props.orchardAppleRemoved : undefined
                }
                pantry={target.id === cellarId ? props.pantry : undefined}
                mushrooms={
                  target.id === mushroomId || target.id === cellarId ? props.mushrooms : undefined
                }
                onApproach={() => interact(target)}
              />
            ) : null}
            {labelVisible && target.id === "squeaky-drawer" && props.farmhouse?.tractorTrophy && (
              <WorldHtmlLabel
                position={(() => {
                  const p = farmhouseWorld(props.farmhouse, { x: -1.7, y: 1.88, z: -0.6 });
                  return [p.x, p.y, p.z];
                })()}
                className="world-home-farm-sign"
              >
                <span>🏆 Gyllene traktorn</span>
                <small>Grannracets segrare</small>
              </WorldHtmlLabel>
            )}
            {labelVisible && target.id === "squeaky-drawer" && props.farmhouse?.name && (
              <WorldHtmlLabel
                position={[target.position.x, target.position.y + 3.2, target.position.z]}
                className="world-home-farm-sign"
              >
                <span>🍎 {props.farmhouse.name}</span>
                <small>Jennie &amp; Johans hem</small>
              </WorldHtmlLabel>
            )}
            {labelVisible && sharedTreeSign && (
              <WorldHtmlLabel
                position={[sharedTreeSign.x, sharedTreeSign.y, sharedTreeSign.z]}
                className="world-home-farm-sign"
              >
                <span>🍎 Jennie &amp; Johans äppelträd</span>
                <small>Planterat tillsammans</small>
              </WorldHtmlLabel>
            )}
            {actionLabelVisible ? (
              <WorldHtmlLabel
                interactive
                className="world-activity-marker"
                position={[
                  target.position.x,
                  target.position.y +
                    (target.id === orchardAppleId
                      ? 2.95
                      : target.id === kitchenId || target.id === farmShopId
                        ? 2.35
                        : target.id === giantPlaygroundId
                          ? 1.9
                          : 1.55),
                  target.position.z,
                ]}
              >
                <button
                  type="button"
                  className="world-activity-tag"
                  disabled={blocked}
                  aria-label={
                    ripeApple && nearby
                      ? "Plocka äpplen"
                      : `${nearby ? "Öppna" : "Gå till"} ${target.label}`
                  }
                  onClick={(event) => {
                    event.stopPropagation();
                    interact(target);
                  }}
                >
                  {blocked
                    ? "Flytta Volvon först"
                    : nearby
                      ? ripeApple
                        ? "E · Plocka äpplen"
                        : `E · ${target.label}`
                      : target.id === "squeaky-drawer" && props.farmhouse
                        ? "Gå till gårdshuset"
                        : `Gå till ${target.label}`}
                  {target.id === careId && !blocked && (
                    <small>
                      {props.care?.sheltered
                        ? "✓ Djuren är nattade"
                        : `Sysslor: ${Number(!!props.care?.fed) + Number(!!props.care?.eggsCollected)}/3`}
                    </small>
                  )}
                </button>
                {ripeApple && nearby && props.orchardCanHelp && !blocked && (
                  <button
                    className="world-activity-tag"
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      interact(target, true);
                    }}
                  >
                    Be Johan plocka
                  </button>
                )}
              </WorldHtmlLabel>
            ) : null}
          </group>
        );
      })}
    </>
  );
}
