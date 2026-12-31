import { worldMapKey, type MapCheckpoint } from "../domain/world/mapDiscovery";
import type { UpdateMapCheckpoint } from "./useWorldMap";
import {
  createContext,
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
} from "react";
import { GameShell, WorldLoadingScreen, type SavedAdventureSummary } from "../ui/shell";
import { availableCharacters } from "../application/gameView";
import { defaultGameState, gameReducer } from "../application/progression";
import {
  canReachPlannedInteraction,
  resolvePlannedInteractionTarget,
} from "../application/plannedOpenWorldView";
import {
  loadActiveProceduralGame,
  leaveProceduralGame,
  saveProceduralGame,
} from "../platform/proceduralGameCheckpoint";
import type { GameAction, GameState } from "../domain/model";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { BootstrapResult } from "../domain/world/bootstrap";
import {
  connectProceduralWorld,
  startProceduralWorld,
  type ProceduralWorldRuntime,
} from "./proceduralWorldRuntime";

interface GameContextValue {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  runtime: ProceduralWorldRuntime | null;
  terrainRead: TerrainReader | null;
  setTerrainRead: (reader: TerrainReader | null) => void;
  saveError: string | null;
  saved: SavedAdventureSummary | null;
  mapCheckpoint: MapCheckpoint | null;
  updateMapCheckpoint: UpdateMapCheckpoint;
  continueWorld: () => void;
  returnToTitle: () => void;
  retrySave: () => void;
  startWorld: (characterId: NonNullable<GameState["selectedCharacterId"]>, seed?: number) => void;
}
const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(defaultGameState);
  const [runtime, setRuntime] = useState<ProceduralWorldRuntime | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [terrainRead, setReader] = useState<TerrainReader | null>(null);
  const terrainReader = useRef<TerrainReader | null>(null);
  const active = useRef<ProceduralWorldRuntime | null>(null);
  const savedRuntime = useRef<ProceduralWorldRuntime | null>(null);
  const [saved, setSaved] = useState<SavedAdventureSummary | null>(null);
  const [mapCheckpoint, setMapCheckpoint] = useState<MapCheckpoint | null>(null);
  const mapRef = useRef<MapCheckpoint | null>(null);
  const bindMap = useCallback((map: MapCheckpoint | null) => {
    mapRef.current = map;
    setMapCheckpoint(map);
  }, []);
  const updateMapCheckpoint = useCallback<UpdateMapCheckpoint>(
    (expected, update) => {
      const world = active.current;
      if (!world || worldMapKey(world.link.worldId, world.link.identity) !== expected) return;
      const next = update(mapRef.current);
      if (
        next === mapRef.current ||
        !next ||
        next.worldKey !== expected ||
        next.discovery.worldKey !== expected
      )
        return;
      bindMap(next);
    },
    [bindMap],
  );
  const currentState = useRef(state);
  const busy = useRef(true);
  const currentOperation = useRef<Promise<BootstrapResult<ProceduralWorldRuntime | null>> | null>(
    null,
  );
  const [retry, setRetry] = useState(0);
  const setTerrainRead = useCallback((read: TerrainReader | null) => {
    terrainReader.current = read;
    setReader(() => read);
  }, []);
  const describeSaved = useCallback(
    (world: ProceduralWorldRuntime | null) =>
      setSaved(
        world
          ? {
              character:
                availableCharacters.find((c) => c.id === world.state.selectedCharacterId)?.name ??
                "Spelare",
              seed: world.link.identity.seed,
            }
          : null,
      ),
    [],
  );
  const accept = useCallback(
    (result: BootstrapResult<ProceduralWorldRuntime | null>, title = false) => {
      busy.current = false;
      setLoading(false);
      if (!result.ok) {
        setFailure(result.message);
        return;
      }
      setFailure(null);
      if (!result.value) {
        savedRuntime.current?.close();
        savedRuntime.current = null;
        describeSaved(null);
        return;
      }
      if (title) {
        bindMap(null);
        savedRuntime.current?.close();
        savedRuntime.current = result.value;
        describeSaved(result.value);
        const landing = { ...defaultGameState, audioEnabled: result.value.state.audioEnabled };
        currentState.current = landing;
        setState(landing);
        return;
      }
      savedRuntime.current?.close();
      savedRuntime.current = null;
      describeSaved(null);
      active.current?.close();
      active.current = result.value;
      bindMap(result.value.mapCheckpoint);
      currentState.current = result.value.state;
      setRuntime(result.value);
      setState(result.value.state);
    },
    [describeSaved, bindMap],
  );
  const continueWorld = useCallback(() => {
    const world = savedRuntime.current;
    if (!world || busy.current || active.current) return;
    savedRuntime.current = null;
    describeSaved(null);
    active.current = world;
    bindMap(world.mapCheckpoint);
    currentState.current = world.state;
    setRuntime(world);
    setState(world.state);
  }, [describeSaved, bindMap]);
  const retrySave = useCallback(() => {
    const world = active.current;
    if (!world) return;
    const result = saveProceduralGame(
      world.link,
      currentState.current,
      undefined,
      mapRef.current ?? undefined,
    );
    setSaveError(result.ok ? null : result.message);
  }, []);
  const returnToTitle = useCallback(() => {
    const world = active.current;
    if (!world || busy.current) return;
    const written = saveProceduralGame(
      world.link,
      currentState.current,
      undefined,
      mapRef.current ?? undefined,
    );
    if (!written.ok) {
      setSaveError(written.message);
      return;
    }
    savedRuntime.current = {
      ...world,
      state: currentState.current,
      mapCheckpoint: mapRef.current ?? world.mapCheckpoint,
    };
    describeSaved(savedRuntime.current);
    active.current = null;
    bindMap(null);
    const landing = { ...defaultGameState, audioEnabled: currentState.current.audioEnabled };
    currentState.current = landing;
    setTerrainRead(null);
    setRuntime(null);
    setState(landing);
    setSaveError(null);
  }, [describeSaved, setTerrainRead, bindMap]);
  useEffect(() => {
    let subscribed = true;
    if (!currentOperation.current) {
      currentOperation.current = (async () => {
        const record = loadActiveProceduralGame();
        if (!record.ok) return record;
        return record.value
          ? connectProceduralWorld(record.value)
          : { ok: true as const, value: null };
      })();
    }
    const operation = currentOperation.current;
    void operation
      .then((result) => {
        if (!subscribed) return;
        currentOperation.current = null;
        accept(result, true);
      })
      .catch(() => {
        if (subscribed) {
          currentOperation.current = null;
          busy.current = false;
          setLoading(false);
          setFailure("Den sparade världen kunde inte öppnas. Inga data har raderats.");
        }
      });
    return () => {
      subscribed = false;
    };
  }, [accept, retry]);
  const startWorld = useCallback(
    (characterId: NonNullable<GameState["selectedCharacterId"]>, seed?: number) => {
      if (busy.current || active.current) return;
      busy.current = true;
      setLoading(true);
      setFailure(null);
      void startProceduralWorld(
        characterId,
        currentState.current.audioEnabled,
        seed,
        savedRuntime.current?.link.worldId,
      )
        .then((result) => accept(result))
        .catch(() => {
          busy.current = false;
          setLoading(false);
          setFailure("Världen kunde inte skapas. Försök igen.");
        });
    },
    [accept],
  );
  const dispatch = useCallback<Dispatch<GameAction>>(
    (action) => {
      if (action.type === "startGame") {
        startWorld(action.characterId);
        return;
      }
      const current = active.current;
      if (action.type === "restartGame") {
        if (current) {
          const result = leaveProceduralGame(current.link.worldId);
          if (!result.ok) {
            setSaveError(result.message);
            return;
          }
          current.close();
          active.current = null;
        }
        setTerrainRead(null);
        setRuntime(null);
        bindMap(null);
        setSaveError(null);
        const next = gameReducer(currentState.current, action);
        currentState.current = next;
        setState(next);
        return;
      }
      if (
        current?.world.plan &&
        (action.type === "inspectEvidence" ||
          action.type === "openInterview" ||
          action.type === "interviewEvidence")
      ) {
        const targetId = action.type === "inspectEvidence" ? action.targetId : action.npcId;
        const target = resolvePlannedInteractionTarget(
          current.world.plan,
          action.sceneId,
          targetId,
          "interactableId" in action ? action.interactableId : undefined,
        );
        if (
          !target ||
          !terrainReader.current ||
          !canReachPlannedInteraction(
            terrainReader.current,
            currentState.current.worldPosition,
            target,
          )
        )
          return;
      }
      const next = (current?.rules.gameReducer ?? gameReducer)(currentState.current, action);
      if (!current && action.type === "toggleAudio" && savedRuntime.current) {
        const world = savedRuntime.current;
        const updated = { ...world.state, audioEnabled: next.audioEnabled };
        const result = saveProceduralGame(world.link, updated);
        if (!result.ok) {
          setSaveError(result.message);
          return;
        }
        savedRuntime.current = { ...world, state: updated };
      }
      currentState.current = next;
      setState(next);
    },
    [setTerrainRead, startWorld, bindMap],
  );
  // Persist accepted story changes before the next browser paint. Terrain
  // changes have separate native IndexedDB CAS commits in the session.
  useLayoutEffect(() => {
    if (!runtime) return;
    const saved = saveProceduralGame(runtime.link, state, undefined, mapCheckpoint ?? undefined);
    setSaveError(saved.ok ? null : saved.message);
  }, [state, runtime, mapCheckpoint]);
  if (loading || failure)
    return (
      <GameShell screen="loading" owner="none" onIntent={() => {}}>
        <WorldLoadingScreen
          phase="Förbereder världen…"
          detail="Bygger berg, gårdar och vägar med samma verifierade terräng."
          error={failure ?? undefined}
          onRetry={() => {
            busy.current = true;
            setLoading(true);
            setFailure(null);
            setRetry((n) => n + 1);
          }}
        />
      </GameShell>
    );
  return (
    <GameContext.Provider
      value={{
        state,
        dispatch,
        runtime,
        terrainRead,
        setTerrainRead,
        saveError,
        saved,
        mapCheckpoint,
        updateMapCheckpoint,
        continueWorld,
        returnToTitle,
        retrySave,
        startWorld,
      }}
    >
      <Fragment key={runtime?.link.worldId ?? "title"}>{children}</Fragment>
    </GameContext.Provider>
  );
}
export function useGame() {
  const context = useContext(GameContext);
  if (!context) throw Error("useGame must be used inside GameProvider");
  return context;
}
