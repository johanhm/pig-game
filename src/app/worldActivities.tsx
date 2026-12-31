import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import type { Vector3Like, WorldLevelConfig, WorldVehiclePose } from "../domain/model";
import type { OpenWorldRenderView } from "../domain/world/types";
import {
  createActivityState,
  reduceActivity,
  type ActivityAction,
  type ActivityProgress,
  type ActivityState,
} from "../domain/activities";
import {
  canStartWorldActivity,
  findNearbyWorldActivity,
  giantPlaygroundId,
  vehicleBlocksActivity,
  type ActivityRuntimeProps,
  type PlaygroundHud,
  type WorldActivityId,
} from "../domain/activities/world";
import type { PlaygroundInput } from "../domain/playground/types";
import {
  composeActivityWorld,
  type GeneratedActivityLayout,
} from "../application/activityWorldView";
import { getActivityView } from "../application/activityView";
import {
  activityStorageKey,
  clearActivityProgress,
  loadActivityProgress,
  saveActivityProgress,
} from "../platform/activityPersistence";
import { WorldActivityOverlay } from "../ui/activities/WorldActivityOverlay";
interface ControllerState {
  readonly gameIdentity: string | null;
  readonly board: ActivityState;
  readonly playground: boolean;
  readonly resetVersion: number;
  readonly hud: PlaygroundHud | null;
  readonly touchInput: PlaygroundInput;
}
type Command =
  | { type: "start"; id: WorldActivityId }
  | { type: "close" }
  | { type: "board"; action: ActivityAction }
  | { type: "reset-playground" }
  | { type: "hud"; hud: PlaygroundHud }
  | { type: "touch"; input: PlaygroundInput }
  | { type: "restart" }
  | { type: "switch-game"; gameIdentity: string | null; progress: ActivityProgress };
function initial(gameIdentity: string | null, progress: ActivityProgress): ControllerState {
  return {
    gameIdentity,
    board: createActivityState(progress),
    playground: false,
    resetVersion: 0,
    hud: null,
    touchInput: { x: 0, z: 0 },
  };
}
function reduce(state: ControllerState, command: Command): ControllerState {
  switch (command.type) {
    case "start":
      if (state.playground || state.board.active) return state;
      return command.id === giantPlaygroundId
        ? { ...state, playground: true, hud: null, touchInput: { x: 0, z: 0 } }
        : { ...state, board: reduceActivity(state.board, { type: "enter", id: command.id }) };
    case "close":
      return {
        ...initial(state.gameIdentity, state.board.progress),
        resetVersion: state.resetVersion,
      };
    case "board":
      return state.playground
        ? state
        : { ...state, board: reduceActivity(state.board, command.action) };
    case "reset-playground":
      return state.playground
        ? { ...state, resetVersion: state.resetVersion + 1, hud: null, touchInput: { x: 0, z: 0 } }
        : state;
    case "hud":
      return !state.playground ||
        (state.hud &&
          Object.keys(command.hud).every(
            (key) =>
              command.hud[key as keyof PlaygroundHud] === state.hud![key as keyof PlaygroundHud],
          ))
        ? state
        : { ...state, hud: command.hud };
    case "touch":
      return state.playground ? { ...state, touchInput: command.input } : state;
    case "restart":
      return initial(state.gameIdentity, { schemaVersion: 1, completed: [] });
    case "switch-game":
      return initial(command.gameIdentity, command.progress);
  }
}
export interface UseWorldActivitiesArgs {
  readonly gameIdentity: string | null;
  readonly worldView: OpenWorldRenderView | null;
  readonly scene: WorldLevelConfig | null;
  readonly vehicle: WorldVehiclePose | null;
  readonly playable: boolean;
  readonly blocked: boolean;
  readonly layout?: GeneratedActivityLayout;
}
/** Local app controller; only completed optional puzzle IDs are persisted, never active session or ball pose. */
export function useWorldActivities({
  gameIdentity,
  worldView,
  scene,
  vehicle,
  playable,
  blocked,
  layout,
}: UseWorldActivitiesArgs) {
  const [state, dispatch] = useReducer(reduce, undefined, () =>
    initial(gameIdentity, loadActivityProgress(gameIdentity)),
  );
  const [storageError, setStorageError] = useState(false);
  // React DOM and R3F reconcile in separate roots. The synchronous lease is
  // authoritative even while the other root still displays an older mode.
  const inputOwner = useRef<WorldActivityId | null>(null);
  const ownsInput = useCallback(() => inputOwner.current !== null, []);
  const isInputOwner = useCallback((id: WorldActivityId) => inputOwner.current === id, []);
  const previousProgress = useRef({ identity: state.gameIdentity, progress: state.board.progress });
  const synchronized = state.gameIdentity === gameIdentity;
  useEffect(() => {
    if (!synchronized) {
      setStorageError(false);
      dispatch({ type: "switch-game", gameIdentity, progress: loadActivityProgress(gameIdentity) });
    }
  }, [synchronized, gameIdentity]);
  useEffect(() => {
    if (!synchronized) return;
    const previous = previousProgress.current;
    previousProgress.current = { identity: state.gameIdentity, progress: state.board.progress };
    if (previous.identity === state.gameIdentity && previous.progress !== state.board.progress)
      setStorageError(!saveActivityProgress(state.gameIdentity, state.board.progress));
  }, [synchronized, state.gameIdentity, state.board.progress]);
  const composed = useMemo(
    () => (worldView && scene ? composeActivityWorld(worldView, scene, vehicle, layout) : null),
    [worldView, scene, vehicle, layout],
  );
  const selected = state.playground ? giantPlaygroundId : (state.board.active?.id ?? null);
  const selectedTarget = selected
    ? composed?.activities.targets.find((t) => t.id === selected)
    : undefined;
  const allowed =
    synchronized &&
    !!activityStorageKey(gameIdentity) &&
    playable &&
    !blocked &&
    !vehicle?.occupied;
  const selectedAllowed =
    !!selectedTarget && !!composed && !vehicleBlocksActivity(composed.activities, selectedTarget);
  const activeId = allowed && selectedAllowed ? selected : null;
  useLayoutEffect(() => {
    inputOwner.current = activeId;
  }, [activeId]);
  useEffect(() => {
    if (synchronized && selected && (!allowed || !selectedAllowed)) dispatch({ type: "close" });
  }, [synchronized, selected, allowed, selectedAllowed]);
  const tryStart = useCallback(
    (id: WorldActivityId, position: Vector3Like, occupied: boolean) => {
      if (
        !allowed ||
        activeId ||
        inputOwner.current !== null ||
        !composed ||
        !canStartWorldActivity(composed.activities, id, position, occupied)
      )
        return false;
      inputOwner.current = id;
      dispatch({ type: "start", id });
      return true;
    },
    [allowed, activeId, composed],
  );
  const tryStartNearest = useCallback(
    (position: Vector3Like, occupied: boolean) => {
      const target = composed
        ? findNearbyWorldActivity(composed.activities, position, occupied)
        : null;
      return target ? tryStart(target.id, position, occupied) : false;
    },
    [composed, tryStart],
  );
  const exit = useCallback(() => {
      inputOwner.current = null;
      dispatch({ type: "close" });
    }, []),
    reset = useCallback(() => dispatch({ type: "reset-playground" }), []),
    onHud = useCallback((hud: PlaygroundHud) => dispatch({ type: "hud", hud }), []),
    onTouchInput = useCallback((input: PlaygroundInput) => dispatch({ type: "touch", input }), []),
    onBoardAction = useCallback((action: ActivityAction) => {
      if (action.type === "leave" && inputOwner.current === action.id) inputOwner.current = null;
      dispatch({ type: "board", action });
    }, []);
  const resetOptionalProgress = useCallback(() => {
    inputOwner.current = null;
    const cleared = clearActivityProgress(gameIdentity);
    setStorageError(!cleared);
    dispatch({ type: "restart" });
  }, [gameIdentity]);
  const runtime: ActivityRuntimeProps | null = composed
    ? {
        world: composed.activities,
        activeId,
        discoveryEnabled: allowed && !activeId,
        resetVersion: state.resetVersion,
        touchInput: state.touchInput,
        isInputOwner,
        onStart: tryStart,
        onExit: exit,
        onReset: reset,
        onHud,
      }
    : null;
  const board = activeId && activeId !== giantPlaygroundId ? getActivityView(state.board) : null;
  const overlay = (
    <WorldActivityOverlay
      board={board}
      hud={state.hud}
      playgroundActive={activeId === giantPlaygroundId}
      storageError={storageError}
      onBoardAction={onBoardAction}
      onExit={exit}
      onReset={reset}
      onTouchInput={onTouchInput}
    />
  );
  return {
    worldView: composed?.worldView ?? worldView,
    scene: composed?.scene ?? scene,
    runtime,
    tryStartNearest,
    ownsInput,
    controlsPaused: activeId !== null,
    board,
    onBoardAction,
    exit,
    storageError,
    overlay,
    resetOptionalProgress,
  };
}
