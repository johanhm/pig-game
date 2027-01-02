import { GameButton } from "../ui/art";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  MiningWorldController,
  type MiningControllerStatus,
  type MiningControllerView,
} from "../application/miningWorldController";
import { createMiningObstacleView } from "../application/miningObstacleView";
import { getConstructionView } from "../application/constructionView";
import type { GeneratedMiningLayout } from "../application/plannedWorldFacilities";
import type { ProceduralWorldRuntime } from "./proceduralWorldRuntime";
import {
  DRILL_SUPPORT_HEIGHT,
  drillSweptCells,
  playerSupportCell,
  type DrillInput,
  type MiningTool,
} from "../domain/mining";
import {
  constructionPieces,
  pieceDefinitions,
  rotateBuildSelection,
  rotatedSize,
  decodeBuiltObject,
  occupiedBuildCells,
  type BuildPreview,
  type BuildSelection,
} from "../domain/construction";
import { isCellCoord, type CellCoord } from "../domain/terrain";
import type {
  CoordinateTuple,
  AssetManifestEntry,
  OpenWorldRenderView,
} from "../domain/world/types";
import type {
  MiningObstacleVolume,
  MiningRuntimeFrame,
  MiningRuntimeMode,
  MiningRuntimePort,
  MiningRuntimeTarget,
} from "../domain/world/miningRuntimePort";
import { BuildPanel, type BuildIntent } from "../ui/construction/BuildPanel";
import { MiningScanner } from "../ui/mining/MiningScanner";

const defaultSelection: BuildSelection = { piece: constructionPieces[0], rotation: 0 };
const TICK_SECONDS = 0.1;
const noObjects = Object.freeze([]);
type Aim = "horizontal" | "up" | "down";
interface Published {
  readonly controller: MiningWorldController;
  readonly mode: MiningRuntimeMode;
  readonly view: MiningControllerView;
  readonly revision: number;
}
interface FrameHandle {
  readonly controller: MiningWorldController;
  readonly frame: MiningRuntimeFrame;
}
interface BuildTarget {
  readonly cell: CellCoord;
  readonly removeId?: string;
  readonly replantId?: string;
}
interface BuildChoice {
  readonly controller: MiningWorldController;
  readonly selection: BuildSelection;
  readonly target: BuildTarget | null;
}
interface DriveChoice {
  readonly controller: MiningWorldController;
  readonly dig: boolean;
  readonly aim: Aim;
}
export interface MiningWorldOptions {
  readonly runtime: ProceduralWorldRuntime | null;
  readonly layout: GeneratedMiningLayout | null | undefined;
  /** Canonical unfiltered generated view, including tombstoned tree descriptors. */
  readonly worldView: OpenWorldRenderView | null;
  readonly assets: readonly AssetManifestEntry[];
  readonly protectedCellIds: ReadonlySet<string>;
  readonly controlsPaused?: boolean;
  /** Synchronous App arbitration against car/tractor/rocket/other modal owners. */
  readonly canAcquire: () => boolean;
  readonly onExitFeet: (feet: CoordinateTuple) => void;
  /** Refresh existing terrain view/loaded-row bridge after a durable mutation
   * or a conflict/readback invalidates the current authoritative subset. */
  readonly onSessionChange: () => void;
  readonly onControlOwner?: (mode: MiningRuntimeMode) => void;
}
function statusText(status: MiningControllerStatus): string {
  switch (status) {
    case "waiting-chunks":
      return "Väntar på området…";
    case "blocked":
      return "Här är det inte fritt.";
    case "no-safe-exit":
      return "Stanna där det finns plats, eller hämta tillbaka borren.";
    case "out-of-reach":
      return "Kom närmare.";
    case "wrong-tool":
      return "Välj rätt verktyg.";
    case "already-removed":
      return "Här är redan tomt.";
    case "conflict":
    case "storage-error":
      return "Världen måste läsas om innan du fortsätter.";
    case "excavating":
      return "Gräver i berget!";
    case "recalled":
      return "Borren är tillbaka.";
    case "boarded":
      return "Kör Grottmullvaden!";
    case "exited":
      return "Tillbaka på marken.";
    case "removed":
      return "Sparat i världen.";
    case "insufficient-resources":
      return "Samla mer material först.";
    case "unsupported":
      return "Bygget behöver stöd.";
    case "occupied":
      return "Här står något i vägen.";
    default:
      return "";
  }
}
function playerVolume(feet: CoordinateTuple): MiningObstacleVolume {
  return {
    entityId: "player",
    kind: "actor",
    min: [feet[0] - 0.28, feet[1], feet[2] - 0.28],
    max: [feet[0] + 0.28, feet[1] + 1.48, feet[2] + 0.28],
  };
}
function sameView(a: MiningControllerView, b: MiningControllerView) {
  return (
    a.drill === b.drill &&
    a.status === b.status &&
    a.pending === b.pending &&
    a.scan === b.scan &&
    a.inventory === b.inventory &&
    a.exitFeet === b.exitFeet &&
    a.recallFocus === b.recallFocus &&
    a.moving === b.moving &&
    a.drilling === b.drilling
  );
}

/** App-owned adapter, never a second storage or canvas owner. Input lease is
 * synchronous; asynchronous commands publish only to the same live session. */
export function useMiningWorld(options: MiningWorldOptions) {
  const {
    runtime,
    layout,
    worldView,
    assets,
    protectedCellIds,
    controlsPaused = false,
    canAcquire,
    onExitFeet,
    onSessionChange,
    onControlOwner,
  } = options;
  const session = runtime?.terrainSession ?? null;
  const rows = session?.view.objects ?? noObjects;
  const obstacleView = useMemo(
    () => createMiningObstacleView(worldView, assets, rows),
    [worldView, assets, rows],
  );
  const source = useRef({ obstacleView, protectedCellIds });
  useLayoutEffect(() => {
    source.current = { obstacleView, protectedCellIds };
  }, [obstacleView, protectedCellIds]);
  const frame = useRef<FrameHandle | null>(null);
  const dock = layout?.drill,
    yard = layout?.construction;
  // Generated selectors may return a new object for each player pose. Bind
  // controller to actual stable world/dock primitive identity, not view refs.
  const cx = dock?.center[0],
    cy = dock?.center[1],
    cz = dock?.center[2],
    hx = dock?.heading[0],
    hy = dock?.heading[1],
    hz = dock?.heading[2],
    sx = dock?.standoff.x,
    sy = dock?.standoff.y,
    sz = dock?.standoff.z,
    groundY = dock?.ground.y,
    minX = yard?.bounds.minX,
    maxX = yard?.bounds.maxX,
    minZ = yard?.bounds.minZ,
    maxZ = yard?.bounds.maxZ;
  const controller = useMemo(() => {
    if (
      !session ||
      cx === undefined ||
      cy === undefined ||
      cz === undefined ||
      hx === undefined ||
      hy === undefined ||
      hz === undefined ||
      sx === undefined ||
      sy === undefined ||
      sz === undefined ||
      groundY === undefined ||
      Math.abs(cy - groundY - DRILL_SUPPORT_HEIGHT) > 1e-8
    )
      return null;
    const yardBounds =
      minX !== undefined && maxX !== undefined && minZ !== undefined && maxZ !== undefined
        ? { minX, maxX, minZ, maxZ }
        : undefined;
    return new MiningWorldController(
      session,
      { center: [cx, cy, cz], heading: [hx, hy, hz], standoff: [sx, sy, sz], yardBounds },
      {
        blockedCell: (cell, operation) =>
          source.current.obstacleView.blockedCell(
            cell,
            operation,
            frame.current?.frame.dynamicObstacles,
          ),
        protectedCell: (cell) =>
          source.current.protectedCellIds.has(session.authority.claimId(cell)) ||
          playerSupportCell(cell, frame.current?.frame.feet ?? null),
        tree: (id) => source.current.obstacleView.trees.get(id) ?? null,
      },
    );
  }, [session, cx, cy, cz, hx, hy, hz, sx, sy, sz, groundY, minX, maxX, minZ, maxZ]);
  const live = useRef<MiningWorldController | null>(null);
  const ownerCallback = useRef(onControlOwner);
  useLayoutEffect(() => {
    ownerCallback.current = onControlOwner;
  }, [onControlOwner]);
  const lease = useRef<{ controller: MiningWorldController; mode: MiningRuntimeMode } | null>(null);
  const inFlight = useRef<MiningWorldController | null>(null);
  const elapsed = useRef(0);
  const horizontalDirection = useRef<{
    controller: MiningWorldController;
    direction: CoordinateTuple;
  } | null>(null);
  const [published, setPublished] = useState<Published | null>(null);
  const [buildChoice, setBuildChoice] = useState<BuildChoice | null>(null);
  const [driveChoice, setDriveChoice] = useState<DriveChoice | null>(null);
  const [uiFrame, setUiFrame] = useState<FrameHandle | null>(null);
  const readySignature = useRef("");
  const previousReady = useRef<MiningRuntimeFrame["readyRevisions"] | null>(null);
  const [notice, setNotice] = useState("");
  useLayoutEffect(() => {
    live.current = controller;
    return () => {
      if (live.current === controller) live.current = null;
      if (lease.current?.controller === controller) {
        const previous = lease.current.mode;
        lease.current = null;
        if (previous !== "none") ownerCallback.current?.("none");
      }
    };
  }, [controller]);
  const mode = published?.controller === controller ? published.mode : "none";
  const view = published?.controller === controller ? published.view : (controller?.view ?? null);
  const selection =
    buildChoice?.controller === controller ? buildChoice.selection : defaultSelection;
  const target = buildChoice?.controller === controller ? buildChoice.target : null;
  const aim = driveChoice?.controller === controller ? driveChoice.aim : "horizontal";
  const dig = driveChoice?.controller === controller ? driveChoice.dig : false;

  function currentMode(owner: MiningWorldController) {
    return lease.current?.controller === owner ? lease.current.mode : "none";
  }
  function ownsInput() {
    return !!controller && live.current === controller && currentMode(controller) !== "none";
  }
  function publish(owner: MiningWorldController) {
    if (live.current !== owner || !session) return;
    const next = {
      controller: owner,
      mode: currentMode(owner),
      view: owner.view,
      revision: session.view.header.revision,
    };
    setPublished((old) =>
      old?.controller === owner &&
      old.mode === next.mode &&
      old.revision === next.revision &&
      sameView(old.view, next.view)
        ? old
        : next,
    );
  }
  function acquire(owner: MiningWorldController, next: MiningRuntimeMode, alreadyChecked = false) {
    const previous = currentMode(owner);
    if (previous === "none" && next !== "none" && !alreadyChecked && !canAcquire()) return false;
    lease.current = { controller: owner, mode: next };
    elapsed.current = 0;
    if (previous !== next) onControlOwner?.(next);
    publish(owner);
    return true;
  }
  function actualFrame(owner: MiningWorldController) {
    return frame.current?.controller === owner ? frame.current.frame : null;
  }
  function run(owner: MiningWorldController, command: () => Promise<unknown>) {
    if (!session || live.current !== owner || inFlight.current === owner || owner.pending) return;
    const before = session.view;
    inFlight.current = owner;
    void (async () => {
      try {
        const result = command();
        publish(owner);
        await result;
      } catch {
        if (live.current === owner) setNotice("Åtgärden kunde inte slutföras.");
      } finally {
        if (inFlight.current === owner) inFlight.current = null;
        if (live.current === owner) {
          const after = session.view;
          if (
            after.header.revision !== before.header.revision ||
            (before.subset !== null && after.subset === null) ||
            after.editedColumnsComplete !== before.editedColumnsComplete
          )
            onSessionChange();
          publish(owner);
        }
      }
    })();
  }
  function onBoard() {
    if (!controller || !canAcquire() || ownsInput() || controller.pending) return;
    const actual = actualFrame(controller);
    if (!actual) {
      setNotice("Väntar på terrängen…");
      return;
    }
    const status = controller.board(actual.feet, actual.readyRevisions);
    if (status === "boarded") {
      acquire(controller, "drill", true);
      setDriveChoice({ controller, dig: false, aim: "horizontal" });
    } else publish(controller);
    setNotice(statusText(status));
  }
  function onExit() {
    if (!controller || currentMode(controller) !== "drill" || controller.pending) return;
    const actual = actualFrame(controller);
    if (!actual) return;
    const result = controller.exit(actual.readyRevisions);
    if (result === "exited" && controller.view.exitFeet) {
      onExitFeet(controller.view.exitFeet);
      acquire(controller, "none");
    } else publish(controller);
    setNotice(statusText(result));
  }
  function recover() {
    if (!controller) return;
    if (controller.drillState.occupied) controller.recoverToDock();
    acquire(controller, "none");
    setBuildChoice(null);
    setDriveChoice(null);
    setNotice("");
  }
  function requestRecall() {
    if (!controller || !controller.drillState.occupied || controller.pending) return;
    if (currentMode(controller) === "scanner") acquire(controller, "drill");
    controller.requestRecall();
    setDriveChoice({ controller, dig: false, aim: "horizontal" });
    publish(controller);
  }
  function openScanner() {
    if (!controller || currentMode(controller) !== "drill" || controller.pending) return;
    const actual = actualFrame(controller);
    if (!actual) return;
    controller.scan(actual.readyRevisions);
    acquire(controller, "scanner");
  }
  function refreshScan() {
    if (controller && currentMode(controller) === "scanner") {
      const actual = actualFrame(controller);
      if (actual) {
        controller.scan(actual.readyRevisions);
        publish(controller);
      }
    }
  }
  function closeModal() {
    if (!controller || controller.pending) return;
    const current = currentMode(controller);
    if (current === "scanner") {
      acquire(controller, "drill");
      return;
    }
    if (current === "build" || current === "build-aim") {
      setBuildChoice({ controller, selection, target: null });
      acquire(controller, "none");
    }
  }
  function startBuildAim() {
    if (!controller || controller.drillState.occupied || controller.pending) return false;
    if (!["none", "build"].includes(currentMode(controller))) return false;
    if (!acquire(controller, "build-aim")) return false;
    setBuildChoice({ controller, selection, target: null });
    setNotice("Välj en ruta på marken där du vill bygga.");
    return true;
  }
  function setTarget(owner: MiningWorldController, next: BuildTarget) {
    setBuildChoice({ controller: owner, selection, target: next });
    // The walker may have moved inside the same ready chunk window. Modal
    // preview uses the latest actual frame, not the last readiness-change frame.
    if (frame.current?.controller === owner) setUiFrame(frame.current);
    acquire(owner, "build");
    setNotice("");
  }
  function openBuildAtYard() {
    if (!controller || !yard || controller.drillState.occupied || controller.pending || ownsInput())
      return;
    if (!canAcquire()) return;
    const cell: CellCoord = [
      Math.floor(yard.position.x),
      Math.floor(yard.position.y),
      Math.floor(yard.position.z),
    ];
    if (!isCellCoord(cell)) return;
    setTarget(controller, { cell });
  }
  function onTerrainTarget(intent: MiningRuntimeTarget): boolean {
    if (!controller || currentMode(controller) !== "build-aim" || controller.pending) return false;
    if (!isCellCoord(intent.cell)) return false;
    const replant = [...obstacleView.trees.values()].find(
      (tree) => tree.removed && tree.anchor.every((v, i) => v === intent.cell[i]),
    );
    setTarget(controller, { cell: intent.cell, replantId: replant?.entityId });
    return true;
  }
  function onBuildObject(entityId: string): boolean {
    if (!controller || currentMode(controller) !== "build-aim" || controller.pending || !session)
      return false;
    const item = session.view.objects.find((o) => o.entityId === entityId),
      built = item ? decodeBuiltObject(item) : null;
    if (!built) return false;
    setTarget(controller, { cell: built.anchor, removeId: built.entityId });
    return true;
  }
  function onTree(entityId: string): boolean {
    if (!controller || controller.pending || controller.drillState.occupied) return false;
    const tree = obstacleView.trees.get(entityId),
      actual = actualFrame(controller);
    if (!tree || !actual) return false;
    if (currentMode(controller) === "build-aim" && tree.removed) {
      setTarget(controller, { cell: tree.anchor, replantId: entityId });
      return true;
    }
    if (currentMode(controller) !== "none" || !canAcquire() || tree.removed) return false;
    run(controller, () => controller.harvest(actual.feet, entityId, actual.readyRevisions));
    return true;
  }
  function nearbyTree() {
    if (!controller) return undefined;
    const actual = actualFrame(controller);
    if (!actual) return undefined;
    return [...obstacleView.trees.values()]
      .filter(
        (t) =>
          !t.removed &&
          Math.hypot(
            t.position[0] - actual.feet[0],
            t.position[1] - actual.feet[1],
            t.position[2] - actual.feet[2],
          ) <= 3,
      )
      .sort((a, b) => a.entityId.localeCompare(b.entityId))[0]?.entityId;
  }
  function harvestNearby() {
    const id = nearbyTree();
    if (id) onTree(id);
  }
  function onDig(
    origin: CoordinateTuple,
    cell: CellCoord,
    tool: MiningTool,
    ready: Readonly<Record<string, number>>,
  ) {
    if (!controller || ownsInput() || controller.pending || !canAcquire()) return false;
    const actual = actualFrame(controller);
    if (
      !actual ||
      Math.hypot(
        origin[0] - actual.feet[0],
        origin[1] - actual.feet[1],
        origin[2] - actual.feet[2],
      ) > 2
    )
      return false;
    run(controller, () => controller.dig(origin, cell, tool, ready));
    return true;
  }
  function onBuildIntent(intent: BuildIntent) {
    if (!controller || currentMode(controller) !== "build" || controller.pending) return;
    if (intent.type === "cancel") {
      closeModal();
      return;
    }
    if (intent.type === "select" || intent.type === "rotate") {
      const next =
        intent.type === "rotate"
          ? rotateBuildSelection(selection)
          : { ...selection, piece: intent.piece };
      setBuildChoice({ controller, selection: next, target });
      return;
    }
    const actual = actualFrame(controller);
    if (!actual || !target) return;
    if (intent.type === "place")
      run(controller, () =>
        controller.build(actual.feet, target.cell, selection, actual.readyRevisions),
      );
    if (intent.type === "remove" && intent.entityId === target.removeId)
      run(controller, () =>
        controller.removeBuild(actual.feet, intent.entityId, actual.readyRevisions),
      );
    if (intent.type === "replant" && intent.entityId === target.replantId)
      run(controller, () =>
        controller.replant(actual.feet, intent.entityId, actual.readyRevisions),
      );
  }

  function onFrame(incoming: MiningRuntimeFrame) {
    if (!controller || live.current !== controller) return;
    const previous = frame.current;
    const dynamic = [
      ...(incoming.dynamicObstacles ?? []).filter(
        (v) => v.entityId !== "player" && v.entityId !== dock?.id,
      ),
      playerVolume(incoming.feet),
    ];
    const handle = { controller, frame: { ...incoming, dynamicObstacles: dynamic } };
    frame.current = handle;
    // The collision cache publishes immutable readiness snapshots; no need
    // to sort and stringify up to 48 keys every animation frame.
    const signature =
      previousReady.current === incoming.readyRevisions
        ? readySignature.current
        : Object.entries(incoming.readyRevisions)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([id, r]) => id + ":" + r)
            .join("|");
    previousReady.current = incoming.readyRevisions;
    const readinessChanged = signature !== readySignature.current;
    if (
      previous?.controller !== controller ||
      readinessChanged ||
      (currentMode(controller) === "build" &&
        (uiFrame?.controller !== controller ||
          uiFrame.frame.feet.some((n, i) => n !== incoming.feet[i])))
    ) {
      readySignature.current = signature;
      setUiFrame(handle);
    }
    if (
      controlsPaused ||
      currentMode(controller) !== "drill" ||
      inFlight.current === controller ||
      controller.pending
    ) {
      elapsed.current = 0;
      return;
    }
    const dt = Number.isFinite(incoming.dt) ? Math.max(0, Math.min(0.1, incoming.dt)) : 0;
    elapsed.current += dt;
    // While an exact committed remesh is pending the drill stays still. Once
    // the renderer supplies new proof, don't impose another arbitrary full
    // input interval before moving. Normal driving remains fixed-rate.
    const resumeReady =
      readinessChanged && (view?.status === "waiting-chunks" || view?.status === "excavating");
    if (elapsed.current < TICK_SECONDS && !resumeReady) return;
    // Retain only the fractional remainder. No multi-tick catch-up after an
    // asynchronous edit, but the normal cadence no longer drops each frame’s
    // remainder and becomes slower at a low or variable frame rate.
    elapsed.current %= TICK_SECONDS;
    if (controller.recallTarget) {
      controller.finishRecall(incoming.readyRevisions);
      publish(controller);
      return;
    }
    const current = controller.drillState;
    const base =
      incoming.input && Math.hypot(...incoming.input.direction) > 1e-8
        ? incoming.input
        : { direction: current.heading, throttle: 0 as const, dig: false };
    // Horizontal aim remembers actual planar direction so a vertical drill
    // can return to horizontal steering; it never reuses a zero XZ vector.
    const planarLength = Math.hypot(base.direction[0], base.direction[2]);
    if (planarLength > 1e-8) {
      horizontalDirection.current = {
        controller,
        direction: [base.direction[0] / planarLength, 0, base.direction[2] / planarLength],
      };
    }
    const planar =
      horizontalDirection.current?.controller === controller
        ? horizontalDirection.current.direction
        : controller.facility.heading;
    // Merely selecting a drill angle does not force the chassis to pitch into
    // the floor while stationary. Tilt when the player actually advances or
    // reverses; steering alone pivots on the spot on level ground.
    const direction: CoordinateTuple =
      base.throttle === 0 && (aim !== "horizontal" || Math.abs(current.heading[1]) > 0.01)
        ? current.heading
        : aim === "up"
          ? [0, 1, 0]
          : aim === "down"
            ? [0, -1, 0]
            : planar;
    const input: DrillInput = { ...base, direction, dig: dig || base.dig };
    run(controller, () => controller.tick(input, incoming.readyRevisions));
  }
  function changeAim(next: Aim) {
    if (controller && currentMode(controller) === "drill")
      setDriveChoice({ controller, dig: next === "horizontal" ? dig : true, aim: next });
  }
  function toggleDig() {
    if (controller && currentMode(controller) === "drill")
      setDriveChoice({ controller, dig: !dig, aim });
  }
  // A modal remains a read-only projection of the latest actual frame. Ready
  // changes cause React to refresh; frame refs are read only in event handlers
  // or memoized read projections, not mutated through UI rendering.
  const preview = useMemo<BuildPreview | null>(() => {
    if (!controller || mode !== "build" || !target) return null;
    const actual = uiFrame?.controller === controller ? uiFrame.frame : null;
    const actualPreview = actual
      ? controller.preview(actual.feet, target.cell, selection, actual.readyRevisions)
      : null;
    return (
      actualPreview ?? {
        status: "waiting-chunks",
        piece: selection.piece,
        rotation: selection.rotation,
        anchor: target.cell,
        size: rotatedSize(selection.piece, selection.rotation),
        cost: pieceDefinitions[selection.piece].cost,
        available: view?.inventory?.available ?? null,
        entityId: null,
        placement: null,
      }
    );
  }, [controller, mode, target, selection, uiFrame, view]);
  const removedEntityIds = useMemo(
    () => new Set(rows.filter((o) => o.kind === "removed").map((o) => o.entityId)),
    [rows],
  );
  const buildCells = useMemo(() => {
    const cells = new Set<string>();
    for (const object of rows) {
      const built = decodeBuiltObject(object);
      if (built) for (const cell of occupiedBuildCells(built)) cells.add(cell.join(","));
    }
    return cells;
  }, [rows]);
  const drillView = view?.drill;
  const parkedCells = useMemo(() => {
    if (!drillView || drillView.occupied) return new Set<string>();
    const d = drillView;
    return new Set(
      drillSweptCells(d.position, d.position, d.heading).map((cell) => cell.join(",")),
    );
  }, [drillView]);
  function walkBlockedCell(cell: CellCoord, excludeEntityId?: string): boolean {
    const id = cell.join(",");
    return (
      buildCells.has(id) ||
      (excludeEntityId !== dock?.id && parkedCells.has(id)) ||
      obstacleView.blockedCell(cell, "exit", frame.current?.frame.dynamicObstacles, excludeEntityId)
    );
  }
  const port: MiningRuntimePort | null =
    controller && view
      ? {
          mode,
          drill: view.drill,
          pose: {
            position: view.drill.position,
            heading: view.drill.heading,
            moving: view.moving,
            drilling: view.drilling,
          },
          focusOverride: view.recallFocus ?? (view.drill.occupied ? view.drill.position : null),
          objects: rows,
          removedEntityIds,
          preview,
          ownsInput,
          walkBlockedCell,
          handTargetAccess: (ready) => controller.handTargetAccess(ready),
          onFrame,
          onBoard,
          onTerrainTarget,
          onBuildObject,
          onTree,
        }
      : null;
  const overlay =
    mode === "scanner" && view ? (
      <>
        <MiningScanner field={view.scan} onScan={refreshScan} disabled={view.pending} />
        <GameButton onClick={closeModal}>Stäng skannern</GameButton>
      </>
    ) : mode === "build" && preview ? (
      <>
        <BuildPanel
          view={getConstructionView(preview)}
          onIntent={onBuildIntent}
          removeTargetId={target?.removeId}
          replantTargetId={target?.replantId}
          pending={view?.pending}
        />
        <GameButton onClick={startBuildAim}>Välj annan plats</GameButton>
      </>
    ) : null;
  return {
    port,
    mode,
    view,
    overlay,
    notice:
      mode === "build-aim"
        ? "Välj en ruta på marken där du vill bygga."
        : statusText(view?.status ?? "parked") || notice,
    board: onBoard,
    exit: onExit,
    recover,
    requestRecall,
    openScanner,
    closeModal,
    startBuildAim,
    openBuildAtYard,
    harvestNearby,
    onDig,
    changeAim,
    toggleDig,
    aim,
    dig,
    ownsInput,
  };
}
