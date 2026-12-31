import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { NavigationNode, Vector3Like } from "../../domain/model";
import { findNearestNodeId, findShortestPath } from "../../domain/navigation";
import {
  activityHud,
  canStartWorldActivity,
  giantPlaygroundId,
  isActivityVisible,
  vehicleBlocksActivity,
  worldToPlayground,
  type ActivityRuntimeProps,
  type WorldActivityTarget,
} from "../../domain/activities/world";
import { enterPlayground, initialPlayground } from "../../domain/playground/physics";
import { advancePlaygroundFrame } from "../scenery/playground/playgroundFrame";
import { combinedPlaygroundInput, usePlaygroundKeyboard } from "./activityInput";
/** One bounded walking step along the existing canonical node graph, never a remote start. */
export interface FallbackActivityWalk {
  readonly position: Vector3Like;
  readonly route: readonly string[];
}
export function fallbackActivityStep(
  nodes: readonly NavigationNode[],
  from: Vector3Like,
  target: WorldActivityTarget,
  existingRoute?: readonly string[],
): FallbackActivityWalk | null {
  if (![from.x, from.y, from.z].every(Number.isFinite)) return null;
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  let route =
    existingRoute?.length &&
    existingRoute[existingRoute.length - 1] === target.nodeId &&
    existingRoute.every((id) => nodeMap.has(id))
      ? [...existingRoute]
      : null;
  if (!route) {
    const nearest = findNearestNodeId([...nodes], from);
    if (!nearest) return null;
    route = [...findShortestPath([...nodes], nearest, target.nodeId).nodeIds];
    if (route[route.length - 1] !== target.nodeId) return null;
  }
  // Preserve the selected edge until its destination, rather than snapping to a
  // different nearest node mid-edge (e.g. the parked Volvo near the playground).
  while (route.length > 1) {
    const p = nodeMap.get(route[0])!.position;
    if (Math.hypot(p.x - from.x, p.z - from.z) > 0.1) break;
    route.shift();
  }
  const next = nodeMap.get(route[0])?.position;
  if (!next) return null;
  const dx = next.x - from.x,
    dz = next.z - from.z,
    d = Math.hypot(dx, dz),
    step = Math.min(3, d);
  const position =
    d <= 0.01
      ? { ...next }
      : { x: from.x + (dx / d) * step, y: from.y, z: from.z + (dz / d) * step };
  return { position, route };
}
export interface FallbackWorldActivitiesProps extends ActivityRuntimeProps {
  readonly playerPosition: Vector3Like;
  readonly navigationNodes: readonly NavigationNode[];
  readonly onMove: (position: Vector3Like) => void;
}
function FallbackPlayground(props: FallbackWorldActivitiesProps) {
  const { world, resetVersion, onExit, onReset, onHud, touchInput, playerPosition, isInputOwner } =
      props,
    def = world.playground.definition;
  const [display, setDisplay] = useState(() => initialPlayground(def));
  const state = useRef(display),
    carry = useRef(0),
    lastHud = useRef("");
  const latest = useRef({ onExit, onHud, playerPosition, touchInput });
  const ownsPlayground = useCallback(() => isInputOwner(giantPlaygroundId), [isInputOwner]);
  const keys = usePlaygroundKeyboard(true, onExit, onReset, ownsPlayground);
  useLayoutEffect(() => {
    latest.current = { onExit, onHud, playerPosition, touchInput };
  }, [onExit, onHud, playerPosition, touchInput]);
  useLayoutEffect(() => {
    const fresh = initialPlayground(def);
    state.current = enterPlayground(
      def,
      fresh,
      worldToPlayground(world.playground, latest.current.playerPosition),
    );
    carry.current = 0;
    lastHud.current = "";
    if (!state.current.active) latest.current.onExit();
    setDisplay(state.current);
  }, [def, world.playground, resetVersion]);
  useEffect(() => {
    let frame = 0,
      last = 0;
    function tick(now: number) {
      const delta = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      const next = advancePlaygroundFrame(
        def,
        state.current,
        // The overhead SVG is in local playground axes; arrows follow what is on screen.
        combinedPlaygroundInput(keys.current, latest.current.touchInput),
        delta,
        carry.current,
      );
      state.current = next.state;
      carry.current = next.carry;
      if (next.steps) setDisplay(next.state);
      const hud = activityHud(def, next.state),
        f = JSON.stringify(hud);
      if (f !== lastHud.current) {
        lastHud.current = f;
        latest.current.onHud(hud);
      }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [def, world.playground, keys]);
  return (
    <div className="world-playground-fallback" aria-label="Leksaksrally utan WebGL">
      <svg
        viewBox="-10 -10 20 20"
        role="img"
        aria-label={`Bollen har samlat ${display.collected.length} av ${def.toys.length} leksaker`}
      >
        <rect
          x={-9}
          y={-9}
          width={18}
          height={18}
          rx={0.3}
          fill="#97b276"
          stroke="#866b46"
          strokeWidth={0.15}
        />
        <circle
          cx={def.trampoline.position[0]}
          cy={def.trampoline.position[1]}
          r={def.trampoline.radius}
          fill="#55879d"
          stroke="#d5994d"
          strokeWidth={0.2}
        />
        <rect
          x={def.hay.position[0] - 0.55}
          y={def.hay.position[1] - 0.55}
          width={1.1}
          height={1.1}
          fill="#d0ab59"
          transform={`rotate(${display.hay.angle * 55} ${def.hay.position.join(" ")})`}
        />
        <circle cx={def.buckets.position[0]} cy={def.buckets.position[1]} r={0.62} fill="#c78254" />
        <circle
          cx={def.friendlyAnimal.position[0]}
          cy={def.friendlyAnimal.position[1]}
          r={0.67}
          fill="#f1e7ce"
          stroke="#886e50"
          strokeWidth={0.12}
        />
        {def.toys
          .filter((t) => !display.collected.includes(t.id))
          .map((t) => (
            <circle key={t.id} cx={t.position[0]} cy={t.position[1]} r={t.size} fill={t.color} />
          ))}
        <circle
          cx={display.ball.x}
          cy={display.ball.z}
          r={display.ball.radius}
          fill="#d9a54e"
          stroke="#686b80"
          strokeWidth={0.13}
        />
        {display.collected.map((id, i) => {
          const a = i * 2.399963;
          const r = display.ball.radius * 0.75;
          return (
            <circle
              key={id}
              cx={display.ball.x + Math.cos(a) * r}
              cy={display.ball.z + Math.sin(a) * r}
              r={0.1}
              fill={def.toys.find((t) => t.id === id)?.color ?? "#eee"}
            />
          );
        })}
      </svg>
    </div>
  );
}
/** Accessible non-WebGL route uses the same start guard, local board controller and ball physics. */
export function FallbackWorldActivities(props: FallbackWorldActivitiesProps) {
  const { world, activeId, discoveryEnabled, playerPosition, navigationNodes, onMove, onStart } =
    props;
  const walking = useRef<{ id: string; route: readonly string[]; position: Vector3Like } | null>(
    null,
  );
  if (activeId === giantPlaygroundId) return <FallbackPlayground {...props} />;
  if (!discoveryEnabled) return null;
  return (
    <div className="world-activity-fallback" aria-label="Lekplatser i närheten">
      {world.targets
        .filter((t) => isActivityVisible(t, playerPosition))
        .map((target) => {
          const near = canStartWorldActivity(world, target.id, playerPosition),
            blocked = vehicleBlocksActivity(world, target);
          return (
            <button
              type="button"
              className="world-action-button"
              key={target.id}
              disabled={blocked}
              onClick={() => {
                if (near) onStart(target.id, playerPosition, false);
                else {
                  const last = walking.current;
                  const route =
                    last?.id === target.id &&
                    Math.hypot(
                      last.position.x - playerPosition.x,
                      last.position.z - playerPosition.z,
                    ) < 0.1
                      ? last.route
                      : undefined;
                  const next = fallbackActivityStep(navigationNodes, playerPosition, target, route);
                  if (next) {
                    walking.current = { id: target.id, route: next.route, position: next.position };
                    onMove(next.position);
                  }
                }
              }}
            >
              {blocked
                ? `Flytta Volvon för ${target.label}`
                : near
                  ? `Öppna ${target.label}`
                  : `Gå mot ${target.label}`}
            </button>
          );
        })}
    </div>
  );
}
