import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ProceduralWorldRuntime } from "./proceduralWorldRuntime";
import { terrainDescriptor } from "../domain/world/terrainDescriptor";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { MiningTool } from "../domain/mining";
import type { GameTerrainPort } from "../domain/world/gameTerrainPort";
import type { TerrainSessionView } from "../application/terrainWorldSession";

export function useGameTerrain(
  runtime: ProceduralWorldRuntime | null,
  onRead: (reader: TerrainReader | null) => void,
) {
  const [view, setView] = useState<TerrainSessionView | null>(
    () => runtime?.terrainSession.view ?? null,
  );
  const [tool, setTool] = useState<MiningTool | null>(null);
  const [message, setMessage] = useState("");
  const [windowPending, setWindowPending] = useState(false);
  const [targetProof, setTargetProof] = useState<{ revision: number; tool: MiningTool } | null>(
    null,
  );
  const onToolTarget = useCallback(
    (ready: boolean, revision: number, targetTool: MiningTool | null) => {
      setTargetProof((old) =>
        ready && targetTool && revision >= 0
          ? old?.revision === revision && old.tool === targetTool
            ? old
            : { revision, tool: targetTool }
          : null,
      );
    },
    [],
  );
  const invalidateToolTarget = useCallback(() => setTargetProof(null), []);
  const [status, setStatus] = useState({ ready: false, revision: -1, drawable: 0 });
  const desired = useRef<readonly string[]>([]),
    loaded = useRef(""),
    busy = useRef(false),
    alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const descriptor = useMemo(() => (runtime ? terrainDescriptor(runtime.world) : null), [runtime]);
  const protectedIds = useMemo(() => {
    const ids = new Set<string>();
    if (runtime)
      for (const column of runtime.world.plan?.gradeColumns ?? [])
        for (let dy = -2; dy <= 2; dy++)
          ids.add(runtime.world.authority.claimId([column.x, column.targetY + dy, column.z]));
    return ids;
  }, [runtime]);
  const excludedBounds = useMemo(
    () => runtime?.world.plan?.sites.flatMap((site) => site.footprints) ?? [],
    [runtime],
  );
  const fetchWindow = useCallback(async () => {
    if (
      !runtime ||
      busy.current ||
      runtime.terrainSession.view.pending ||
      !desired.current.length ||
      desired.current.join("|") === loaded.current
    )
      return;
    busy.current = true;
    setWindowPending(true);
    try {
      while (alive.current) {
        const keys = desired.current,
          signature = keys.join("|");
        if (signature === loaded.current || !keys.length) break;
        const result = await runtime.terrainSession.loadWindow(keys);
        if (!alive.current) break;
        if (!result.ok) {
          setMessage(result.message);
          break;
        }
        loaded.current = signature;
        setView(result.value);
      }
    } finally {
      busy.current = false;
      if (alive.current) setWindowPending(false);
    }
  }, [runtime]);
  const onNeedChunks = useCallback(
    (keys: readonly string[]) => {
      desired.current = keys;
      void fetchWindow();
    },
    [fetchWindow],
  );
  const onReady = useCallback((ready: boolean, revision: number, drawable: number) => {
    setStatus((old) =>
      old.ready === ready && old.revision === revision && old.drawable === drawable
        ? old
        : { ready, revision, drawable },
    );
  }, []);
  const refreshSession = useCallback(() => {
    if (!runtime || !alive.current) return;
    setView(runtime.terrainSession.view);
    if (!runtime.terrainSession.view.subset) loaded.current = "";
    void fetchWindow();
  }, [runtime, fetchWindow]);
  const port: Omit<GameTerrainPort, "onDig"> | null =
    runtime && descriptor && view
      ? {
          authority: runtime.world.authority,
          descriptor,
          subset: view.subset,
          dirtyChunks: view.dirtyChunks,
          editedColumns: view.editedColumns,
          editedColumnsComplete: view.editedColumnsComplete,
          excludedBounds,
          tool,
          protectedCellIds: protectedIds,
          onNeedChunks,
          onRead,
          onReady,
          pending: windowPending || !!view.pending,
          onToolTarget,
          onToolNotice: setMessage,
        }
      : null;
  return {
    port,
    tool,
    setTool,
    message,
    status,
    pending: view?.pending ?? false,
    refreshSession,
    windowPending,
    invalidateToolTarget,
    toolTargetRevision:
      targetProof?.tool === tool &&
      targetProof.revision === view?.header.terrainRevision &&
      !windowPending &&
      !view?.pending
        ? targetProof.revision
        : null,
    toolReady:
      !!tool &&
      targetProof?.tool === tool &&
      targetProof.revision === view?.header.terrainRevision &&
      !windowPending &&
      !view?.pending,
    claims: view?.resourceClaims.length ?? 0,
  };
}
