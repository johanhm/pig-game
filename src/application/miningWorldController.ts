import {
  boardDrill,
  createDrillState,
  drillSweptCells,
  MAX_FALL_TICKS,
  exitDrill,
  planTreeHarvest,
  recallDrill,
  recallProtection,
  scanNearby,
  stepDrill,
  type DrillInput,
  type DrillResult,
  type DrillState,
  type DrillStatus,
  type HarvestableTree,
  type MiningAccess,
  type MiningPosition,
  type MiningTool,
  type MiningWorld,
  type ScannerField,
} from "../domain/mining";
import { sweptCells, normalizeDirection, AVATAR_BODY_RADIUS } from "../domain/mining/occupancy";
import {
  decodeBuiltObject,
  getBuildInventory,
  getBuildPreview,
  occupiedBuildCells,
  planBuild,
  planRemoveBuild,
  planReplant,
  type BuildAccess,
  type BuildInventory,
  type BuildMaterial,
  type BuildPreview,
  type BuildProposal,
  type BuildSelection,
  type BuildStatus,
  type ReplantTree,
} from "../domain/construction";
import {
  chunkKey,
  isCellCoord,
  splitCell,
  TerrainMaterial,
  emptyJournal,
  type CellCoord,
  type TerrainJournal,
  type TerrainChunk,
} from "../domain/terrain";
import { avatarStandStatus, type TerrainReader } from "../domain/world/terrainCollision";
import type { TerrainAuthority, TerrainIdentity } from "../domain/world/terrainAuthority";
import type { WorldObjectDelta, WorldSnapshot } from "../domain/world/persistence";
import type { WorldBounds } from "../domain/model";
import type { MiningHandTargetAccess } from "../domain/world/miningRuntimePort";
import type { CoordinateTuple } from "../domain/world/types";
import {
  TerrainWorldSession,
  type HandToolOutcome,
  type HandToolStatus,
} from "./terrainWorldSession";

type Ready = Readonly<Record<string, number>>;
type Snapshot = WorldSnapshot<TerrainIdentity, TerrainMaterial>;
export type MiningOperation = "drill" | "hand" | "build" | "exit";
export type MiningControllerStatus = DrillStatus | HandToolStatus | BuildStatus;
export interface MiningFacility {
  /** Canonical generated dock as body center, not ground-pivot model position. */
  readonly center: CoordinateTuple;
  readonly heading: CoordinateTuple;
  readonly standoff: CoordinateTuple;
  /** Optional explicit build-yard guide; not a new terrain authority. */
  readonly yardBounds?: WorldBounds;
}
export interface MiningWorldObstacles {
  /** Actual nonterrain colliders in canonical cells. Exclude own drill while it
   * drives, and current player while checking its own exit. Never use meshes. */
  blockedCell?(cell: CellCoord, operation: MiningOperation): boolean;
  /** Authored story, grade support, or other protected excavation cells. */
  protectedCell?(cell: CellCoord): boolean;
  /** Resolve canonical tree descriptor; never accept arbitrary user/mesh ID. */
  tree?(entityId: string): (HarvestableTree & ReplantTree) | null;
}
export interface MiningControllerView {
  readonly drill: DrillState;
  readonly status: MiningControllerStatus;
  readonly pending: boolean;
  readonly scan: ScannerField | null;
  readonly inventory: BuildInventory | null;
  readonly exitFeet?: CoordinateTuple;
  /** During recall request, stream the real dock before accepting relocation. */
  readonly recallFocus?: CoordinateTuple;
  readonly moving: -1 | 0 | 1;
  readonly drilling: boolean;
}
interface Context {
  readonly snapshot: Snapshot;
  readonly world: MiningWorld;
  readonly ready: Ready;
  readonly blocked: (cell: CellCoord, operation: MiningOperation) => boolean;
  readonly protectedIds: ReadonlySet<string>;
}
const key = (cell: CellCoord) => cell.join(",");
const failure = (status: HandToolStatus): HandToolOutcome => ({
  status,
  grants: [],
  committed: false,
});
const centerOfAvatar = (feet: CoordinateTuple): MiningPosition => [
  feet[0],
  feet[1] + AVATAR_BODY_RADIUS,
  feet[2],
];

/** Application adapter. Pure mining/construction domain owns every proposed
 * transition; TerrainWorldSession is the only durable CAS owner. Renderer
 * supplies exact same-revision visible+collision readiness, never controls
 * mutation, resource awards, or poses. */
export class MiningWorldController {
  private drill: DrillState;
  private status: MiningControllerStatus = "parked";
  private scanner: ScannerField | null = null;
  private busy = false;
  private recoveryVersion = 0;
  private recallFocus?: CoordinateTuple;
  private exitFeet?: CoordinateTuple;
  private moving: -1 | 0 | 1 = 0;
  private drilling = false;
  // The mining tick is a bounded command, but the same terrain journal is
  // queried many times between edits. Reuse its immutable generated chunks
  // rather than generating thousands of cells on the UI thread every tick.
  private readonly miningAuthority: TerrainAuthority;
  private readonly dockHeading: MiningPosition;
  private readonly recallCells: ReadonlySet<string>;
  private readonly recallIds: ReadonlySet<string>;
  private bodyPosition?: MiningPosition;
  private bodyHeading?: MiningPosition;
  private bodyCells: ReadonlySet<string> = new Set();
  private ledgerObjects?: readonly WorldObjectDelta[];
  private ledgerClaims?: readonly string[];
  private ledgerProtected: ReadonlySet<string> = new Set();
  private ledgerOccupied: ReadonlySet<string> = new Set();
  private ledgerInventory: BuildInventory | null = null;
  // Resource identity is tied to the immutable canonical base, not current
  // excavated material. Retain classifications only for the current committed
  // ledger; repeated cuts must not resample every historical voxel claim.
  private claimMaterials = new Map<string, BuildMaterial | null>();
  constructor(
    private readonly session: TerrainWorldSession,
    readonly facility: MiningFacility,
    private readonly obstacles: MiningWorldObstacles = {},
  ) {
    const authority = session.authority;
    let cachedJournal: TerrainJournal | undefined;
    const chunks = new Map<string, TerrainChunk>();
    this.miningAuthority = {
      ...authority,
      generateChunk(coord, journal) {
        if (cachedJournal !== journal) {
          chunks.clear();
          cachedJournal = journal;
        }
        const id = chunkKey(coord);
        const cached = chunks.get(id);
        if (cached) {
          chunks.delete(id);
          chunks.set(id, cached);
          return cached;
        }
        const generated = authority.generateChunk(coord, journal);
        chunks.set(id, generated);
        if (chunks.size > 24) chunks.delete(chunks.keys().next().value!);
        return generated;
      },
    };
    const heading = normalizeDirection(facility.heading);
    if (!heading) throw new RangeError("Invalid generated drill dock heading.");
    this.dockHeading = heading;
    this.drill = createDrillState(facility.center, heading);
    this.recallCells = new Set(
      drillSweptCells(
        this.drill.recallAnchor,
        this.drill.recallAnchor,
        this.drill.recallHeading,
      ).map(key),
    );
    this.recallIds = recallProtection(
      {
        spec: session.authority.identity,
        authority: session.authority,
        journal: emptyJournal(),
        resourceClaims: [],
      },
      this.drill,
    );
  }
  get drillState(): DrillState {
    return this.drill;
  }
  get recallTarget(): CoordinateTuple | undefined {
    return this.recallFocus;
  }
  get pending(): boolean {
    return this.busy || this.session.view.pending;
  }
  get view(): MiningControllerView {
    // Inventory is derived from the session's verified full object/claim
    // ledger, independent of how many terrain rows are in the read window.
    const current = this.session.view;
    const inventory = current.editedColumnsComplete
      ? this.refreshLedger(current.header, current.objects, current.resourceClaims)
      : null;
    return {
      drill: this.drill,
      status: this.status,
      pending: this.busy || current.pending,
      scan: this.scanner,
      inventory,
      recallFocus: this.recallFocus,
      exitFeet: this.exitFeet,
      moving: this.moving,
      drilling: this.drilling,
    };
  }
  private context(ready: Ready): Context | null {
    const current = this.session.view;
    const subset = current.subset;
    if (
      current.pending ||
      !subset ||
      subset.header.revision !== current.header.revision ||
      subset.journal.revision !== current.header.terrainRevision
    )
      return null;
    const matching = Object.fromEntries(
      Object.entries(ready).filter(
        ([id, rev]) => subset.knownKeys.has(id) && rev === subset.journal.revision,
      ),
    );
    const world: MiningWorld = {
      spec: this.session.authority.identity,
      authority: this.miningAuthority,
      journal: subset.journal,
      resourceClaims: current.resourceClaims,
    };
    if (!this.refreshLedger(current.header, current.objects, current.resourceClaims)) return null;
    // The parked/occupied toy body is a real obstacle to hand/build actions,
    // but excluded from its own motion. Cache by immutable pose reference.
    if (this.bodyPosition !== this.drill.position || this.bodyHeading !== this.drill.heading) {
      this.bodyPosition = this.drill.position;
      this.bodyHeading = this.drill.heading;
      this.bodyCells = new Set(
        drillSweptCells(this.drill.position, this.drill.position, this.drill.heading).map(key),
      );
    }
    const blocked = (cell: CellCoord, operation: MiningOperation) =>
      this.ledgerOccupied.has(key(cell)) ||
      ((operation === "hand" || operation === "build") && this.bodyCells.has(key(cell))) ||
      (operation === "build" && this.recallCells.has(key(cell))) ||
      (this.obstacles.blockedCell?.(cell, operation) ?? false);
    return {
      snapshot: {
        header: current.header,
        terrain: subset.journal,
        objects: current.objects,
        resourceClaims: current.resourceClaims,
      },
      world,
      ready: matching,
      blocked,
      protectedIds: this.ledgerProtected,
    };
  }
  private refreshLedger(
    header: Snapshot["header"],
    objects: readonly WorldObjectDelta[],
    claims: readonly string[],
  ): BuildInventory | null {
    if (this.ledgerObjects === objects && this.ledgerClaims === claims) return this.ledgerInventory;
    this.ledgerObjects = objects;
    this.ledgerClaims = claims;
    this.ledgerInventory = null;
    const occupied = new Set<string>(),
      supports = new Set<string>(this.recallIds);
    for (const object of objects) {
      const built = decodeBuiltObject(object);
      if (!built) {
        if (object.entityId.startsWith("construction.")) return null;
        continue;
      }
      for (const cell of occupiedBuildCells(built)) {
        occupied.add(key(cell));
        if (cell[1] === built.anchor[1]) {
          const below: CellCoord = [cell[0], cell[1] - 1, cell[2]];
          if (isCellCoord(below)) supports.add(this.session.authority.claimId(below));
        }
      }
    }
    const nextMaterials = new Map<string, BuildMaterial | null>();
    for (const id of claims) nextMaterials.set(id, this.classifyBuildClaim(id));
    this.claimMaterials = nextMaterials;
    const inventory = getBuildInventory(
      { header, objects, resourceClaims: claims },
      {
        readCell: () => "unready",
        classifyClaim: (_spec, id) => this.classifyBuildClaim(id),
      },
    );
    this.ledgerOccupied = occupied;
    this.ledgerProtected = supports;
    this.ledgerInventory = inventory;
    return inventory;
  }
  private classifyBuildClaim(id: string): BuildMaterial | null {
    const cached = this.claimMaterials.get(id);
    if (cached !== undefined) return cached;
    const material = this.session.authority.classifyClaim(id);
    return material === "wood" || material === "stone" ? material : null;
  }
  private access(context: Context, operation: MiningOperation): MiningAccess {
    return {
      readyRevisions: context.ready,
      protectedCellIds: context.protectedIds,
      protectedCell: (cell) => this.protectedSupport(cell, operation),
      blockedCell: (cell) => context.blocked(cell, operation),
    };
  }
  private protectedSupport(cell: CellCoord, operation: MiningOperation): boolean {
    const above: CellCoord = [cell[0], cell[1] + 1, cell[2]];
    return (
      (this.obstacles.protectedCell?.(cell) ?? false) ||
      (isCellCoord(above) && (this.obstacles.blockedCell?.(above, operation) ?? false))
    );
  }
  private read(context: Context, operation?: MiningOperation): TerrainReader {
    return (cell) => {
      if (!isCellCoord(cell)) return "outside";
      if (context.ready[chunkKey(splitCell(cell).chunk)] !== context.world.journal.revision)
        return "unready";
      if (operation && context.blocked(cell, operation)) return "outside";
      return this.session.authority.sample(cell, context.world.journal);
    };
  }
  private buildAccess(context: Context): BuildAccess<TerrainIdentity> {
    const read = this.read(context, "build");
    return {
      readCell(cell) {
        const material = read(cell);
        return material === "unready"
          ? "unready"
          : material === "outside"
            ? "blocked"
            : material === TerrainMaterial.Air
              ? "empty"
              : "solid";
      },
      classifyClaim: (_spec, id) => this.classifyBuildClaim(id),
    };
  }
  private stop(status: MiningControllerStatus): MiningControllerStatus {
    this.status = status;
    this.moving = 0;
    this.drilling = false;
    return status;
  }
  private boardDecision(
    playerFeet: CoordinateTuple,
    ready: Ready,
  ): DrillResult | "waiting-chunks" | "blocked" {
    if (this.busy || this.recallFocus) return "waiting-chunks";
    const context = this.context(ready);
    if (!context) return "waiting-chunks";
    const stance = avatarStandStatus(this.read(context), playerFeet);
    if (stance === "unready") return "waiting-chunks";
    if (stance !== "safe") return "blocked";
    return boardDrill(
      context.world,
      this.access(context, "drill"),
      this.drill,
      centerOfAvatar(playerFeet),
    );
  }
  /** Non-mutating domain proof for UI enablement. The actual command must
   * recheck the same conditions at the time of input. */
  previewBoard(playerFeet: CoordinateTuple, ready: Ready): DrillStatus {
    const decision = this.boardDecision(playerFeet, ready);
    return typeof decision === "string" ? decision : decision.status;
  }
  board(playerFeet: CoordinateTuple, ready: Ready): MiningControllerStatus {
    const result = this.boardDecision(playerFeet, ready);
    if (typeof result === "string") return this.stop(result);
    if (result.status === "boarded") {
      this.drill = result.state;
      this.exitFeet = undefined;
    }
    return this.stop(result.status);
  }
  async tick(input: DrillInput, ready: Ready): Promise<MiningControllerStatus> {
    if (this.busy) return "waiting-chunks";
    if (this.recallFocus) return this.stop("waiting-chunks");
    if (
      this.drill.occupied &&
      this.drill.mode === "falling" &&
      this.drill.fallTicks >= MAX_FALL_TICKS
    )
      return this.requestRecall();
    const context = this.context(ready);
    if (!context) return this.stop("waiting-chunks");
    const result = stepDrill(context.world, this.access(context, "drill"), this.drill, input);
    if (result.status === "excavating") {
      const recoveryVersion = this.recoveryVersion;
      this.busy = true;
      this.moving = 0;
      this.drilling = true;
      this.scanner = null;
      try {
        const committed = await this.session.commitMiningResult(
          result,
          context.snapshot.header.revision,
          context.ready,
        );
        if (committed.status !== "removed") return this.stop(committed.status);
        // Same position even on successful excavation: subsequent ticks must
        // supply the new revision from both visible meshes and collision.
        if (recoveryVersion !== this.recoveryVersion) return this.status;
        this.drill = result.state;
        this.status = "excavating";
        return this.status;
      } finally {
        this.busy = false;
      }
    }
    if (
      result.status === "waiting-chunks" ||
      result.status === "blocked" ||
      result.status === "no-safe-exit"
    )
      return this.stop(result.status);
    const next = result.state;
    // A supported idle tick still proves occupancy and ground, but the
    // renderer needs no new pose or React commit for identical state.
    if (result.status === "recalled") this.drill = { ...next, heading: this.dockHeading };
    else if (
      next.mode !== this.drill.mode ||
      next.occupied !== this.drill.occupied ||
      next.fallTicks !== this.drill.fallTicks ||
      next.position.some((value, i) => value !== this.drill.position[i]) ||
      next.heading.some((value, i) => value !== this.drill.heading[i])
    )
      this.drill = next;
    this.status = result.status;
    this.moving = result.status === "moved" ? input.throttle : 0;
    this.drilling = false;
    if (result.status === "moved" || result.status === "falling" || result.status === "recalled")
      this.scanner = null;
    return this.status;
  }
  /** Emergency player recovery parks the toy at its protected authored dock.
   * A submitted terrain edit may finish, but cannot restore an occupied pose. */
  recoverToDock() {
    this.recoveryVersion++;
    this.drill = createDrillState(this.facility.center, this.dockHeading);
    this.recallFocus = undefined;
    this.exitFeet = undefined;
    this.scanner = null;
    this.stop("parked");
  }
  requestRecall(): MiningControllerStatus {
    if (this.busy || this.session.view.pending) return this.stop("waiting-chunks");
    this.recallFocus = this.drill.recallAnchor;
    return this.stop("waiting-chunks");
  }
  finishRecall(ready: Ready): MiningControllerStatus {
    if (!this.recallFocus || this.busy) return this.stop("blocked");
    const context = this.context(ready);
    if (!context) return this.stop("waiting-chunks");
    const result = recallDrill(context.world, this.access(context, "drill"), this.drill);
    if (result.status === "recalled") {
      this.drill = { ...result.state, heading: this.dockHeading };
      this.recallFocus = undefined;
      this.scanner = null;
    }
    return this.stop(result.status);
  }
  cancelRecall() {
    this.recallFocus = undefined;
  }
  exit(ready: Ready): MiningControllerStatus {
    if (this.busy || this.recallFocus) return this.stop("waiting-chunks");
    const context = this.context(ready);
    if (!context) return this.stop("waiting-chunks");
    const stance = (
      center: MiningPosition,
    ): { feet?: CoordinateTuple; status: "safe" | "blocked" | "unready" } => {
      const [x, y, z] = center,
        rawFeet = y - AVATAR_BODY_RADIUS;
      const candidates = [rawFeet, Math.floor(rawFeet), Math.ceil(rawFeet)].filter(
        (v) => Math.abs(v - rawFeet) <= 0.25 + 1e-8,
      );
      let waiting = false;
      for (const v of candidates) {
        const feet = [x, v, z] as const;
        const status = avatarStandStatus(this.read(context), feet);
        if (status === "unready") waiting = true;
        if (
          status === "safe" &&
          sweptCells(centerOfAvatar(feet), centerOfAvatar(feet), AVATAR_BODY_RADIUS).every(
            (cell) => !context.blocked(cell, "exit"),
          )
        )
          return { feet, status: "safe" };
      }
      return { status: waiting ? "unready" : "blocked" };
    };
    const result = exitDrill(
      context.world,
      { ...this.access(context, "exit"), acceptExit: (center) => stance(center).status },
      this.drill,
    );
    if (result.status !== "exited" || !result.exitPosition) return this.stop(result.status);
    const feet = stance(result.exitPosition).feet;
    if (!feet) return this.stop("no-safe-exit");
    this.drill = result.state;
    this.exitFeet = feet;
    this.scanner = null;
    return this.stop("exited");
  }
  scan(ready: Ready): ScannerField | null {
    if (this.busy || !this.drill.occupied) return null;
    const context = this.context(ready);
    this.scanner = context
      ? scanNearby(context.world, this.access(context, "drill"), this.drill.position)
      : null;
    return this.scanner;
  }
  handTargetAccess(ready: Ready): MiningHandTargetAccess | null {
    if (this.busy || this.drill.occupied) return null;
    const context = this.context(ready);
    return context
      ? {
          blockedCell: (cell) => context.blocked(cell, "hand"),
          protectedCell: (cell) =>
            context.protectedIds.has(this.session.authority.claimId(cell)) ||
            this.protectedSupport(cell, "hand"),
        }
      : null;
  }
  async dig(
    origin: CoordinateTuple,
    target: CellCoord,
    tool: MiningTool,
    ready: Ready,
  ): Promise<HandToolOutcome> {
    if (this.busy || this.drill.occupied) return failure("blocked");
    const context = this.context(ready);
    if (!context) return failure("waiting-chunks");
    this.busy = true;
    try {
      const result = await this.session.dig(
        origin,
        target,
        tool,
        context.ready,
        context.protectedIds,
        (cell) => context.blocked(cell, "hand"),
        (cell) => this.protectedSupport(cell, "hand"),
      );
      this.stop(result.status);
      if (result.committed) this.scanner = null;
      return result;
    } finally {
      this.busy = false;
    }
  }
  preview(
    origin: CoordinateTuple,
    target: CellCoord,
    selection: BuildSelection,
    ready: Ready,
  ): BuildPreview | null {
    if (this.drill.occupied || this.busy) return null;
    const context = this.context(ready);
    return context
      ? getBuildPreview(context.snapshot, this.buildAccess(context), origin, target, selection)
      : null;
  }
  async build(
    origin: CoordinateTuple,
    target: CellCoord,
    selection: BuildSelection,
    ready: Ready,
  ): Promise<MiningControllerStatus> {
    return this.objectAction(ready, (context) =>
      planBuild(context.snapshot, this.buildAccess(context), origin, target, selection),
    );
  }
  async removeBuild(
    origin: CoordinateTuple,
    entityId: string,
    ready: Ready,
  ): Promise<MiningControllerStatus> {
    return this.objectAction(ready, (context) => {
      const piece = context.snapshot.objects
        .map(decodeBuiltObject)
        .find((item) => item?.entityId === entityId);
      if (!piece) return { ok: false, reason: "not-found" };
      if (
        occupiedBuildCells(piece).some(
          (cell) =>
            context.ready[chunkKey(splitCell(cell).chunk)] !== context.world.journal.revision,
        )
      )
        return { ok: false, reason: "waiting-chunks" };
      // Never pull a construction support out from beneath an external actor,
      // parked toy or protected authored collider. Existing built-piece stack
      // dependencies are checked independently by the construction domain.
      if (
        occupiedBuildCells(piece).some((cell) => {
          const above: CellCoord = [cell[0], cell[1] + 1, cell[2]];
          return (
            this.bodyCells.has(key(cell)) ||
            this.bodyCells.has(key(above)) ||
            (this.obstacles.blockedCell?.(cell, "build") ?? false) ||
            (isCellCoord(above) && (this.obstacles.blockedCell?.(above, "build") ?? false))
          );
        })
      )
        return { ok: false, reason: "occupied" };
      return planRemoveBuild(context.snapshot, this.buildAccess(context), origin, entityId);
    });
  }
  async replant(
    origin: CoordinateTuple,
    entityId: string,
    ready: Ready,
  ): Promise<MiningControllerStatus> {
    const tree = this.obstacles.tree?.(entityId);
    if (!tree || tree.entityId !== entityId) return this.stop("not-found");
    return this.objectAction(ready, (context) =>
      planReplant(context.snapshot, this.buildAccess(context), origin, tree),
    );
  }
  private async objectAction(
    ready: Ready,
    plan: (ctx: Context) => BuildProposal<TerrainMaterial>,
  ): Promise<MiningControllerStatus> {
    if (this.busy || this.drill.occupied) return this.stop("blocked");
    const context = this.context(ready);
    if (!context) return this.stop("waiting-chunks");
    const proposal = plan(context);
    if (!proposal.ok) return this.stop(proposal.reason);
    this.busy = true;
    try {
      return this.stop((await this.session.commitObjectProposal(proposal.commit)).status);
    } finally {
      this.busy = false;
    }
  }
  async harvest(
    origin: CoordinateTuple,
    entityId: string,
    ready: Ready,
  ): Promise<MiningControllerStatus> {
    if (this.busy || this.drill.occupied) return this.stop("blocked");
    const context = this.context(ready);
    const tree = this.obstacles.tree?.(entityId);
    if (!context) return this.stop("waiting-chunks");
    if (!tree || tree.entityId !== entityId) return this.stop("not-found");
    // All actual tree footprint terrain rows must be visible/current, with
    // its original canonical support. A tombstone from full ledger wins.
    if (
      !tree.occupiedCells.length ||
      !tree.occupiedCells.every(
        (cell) =>
          isCellCoord(cell) &&
          context.ready[chunkKey(splitCell(cell).chunk)] === context.world.journal.revision,
      )
    )
      return this.stop("waiting-chunks");
    const removed = context.snapshot.objects.some(
      (item) => item.entityId === entityId && item.kind === "removed",
    );
    const result = planTreeHarvest(context.world, origin, { ...tree, removed });
    if (result.status !== "removed" || !result.objectTombstone) return this.stop(result.status);
    this.busy = true;
    try {
      return this.stop(
        (
          await this.session.commitObjectProposal({
            worldId: context.snapshot.header.worldId,
            expectedRevision: context.snapshot.header.revision,
            terrainRevision: context.snapshot.header.terrainRevision,
            chunks: [],
            objects: [{ entityId, value: result.objectTombstone }],
            resourceClaims: result.grants.map((item) => item.id),
          })
        ).status,
      );
    } finally {
      this.busy = false;
    }
  }
}
