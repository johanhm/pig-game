import {
  isCellCoord,
  sampleBaseCell,
  TerrainMaterial,
  terrainCellId,
  type CellCoord,
  type TerrainSpec,
} from "../terrain";
import {
  isWorldId,
  type TerrainSpecIdentity,
  type WorldCommit,
  type WorldObjectDelta,
  type WorldObjectMutation,
  type WorldSnapshot,
} from "../world/persistence";
import type { AssetId, CoordinateTuple } from "../world/types";

export const constructionPieces = [
  "wood-block",
  "stone-block",
  "shelter",
  "flower-stand",
  "garden-bench",
  "fence",
] as const;
export type PieceId = (typeof constructionPieces)[number];
export type BuildMaterial = "wood" | "stone";
export type BuildCost = Readonly<Record<BuildMaterial, number>>;
export type BuildRotation = 0 | 1 | 2 | 3;
interface PieceDefinition {
  readonly assetId: AssetId;
  /** Version 1 footprint in 1 m cells, X/Y/Z. Never change costs or geometry
   * meaning under these persisted IDs: new versions need new IDs/migration. */
  readonly size: CellCoord;
  readonly cost: BuildCost;
  readonly supportsStack: boolean;
}
export const pieceDefinitions: Readonly<Record<PieceId, PieceDefinition>> = {
  "wood-block": {
    assetId: "building.toy-wood-block-v1",
    size: [1, 1, 1],
    cost: { wood: 1, stone: 0 },
    supportsStack: true,
  },
  "stone-block": {
    assetId: "building.toy-stone-block-v1",
    size: [1, 1, 1],
    cost: { wood: 0, stone: 1 },
    supportsStack: true,
  },
  shelter: {
    assetId: "building.toy-shelter-v1",
    size: [3, 2, 2],
    cost: { wood: 4, stone: 2 },
    supportsStack: false,
  },
  "flower-stand": {
    assetId: "building.toy-flower-stand-v1",
    size: [2, 1, 1],
    cost: { wood: 2, stone: 1 },
    supportsStack: false,
  },
  "garden-bench": {
    assetId: "building.garden-bench-v1",
    size: [2, 1, 1],
    cost: { wood: 3, stone: 0 },
    supportsStack: false,
  },
  fence: {
    assetId: "building.garden-fence-v1",
    size: [2, 1, 1],
    cost: { wood: 2, stone: 0 },
    supportsStack: false,
  },
};

export interface BuildSelection {
  readonly piece: PieceId;
  readonly rotation: BuildRotation;
}
export type BuildBlockReason =
  | "invalid-world"
  | "invalid-target"
  | "out-of-reach"
  | "occupied"
  | "unsupported"
  | "waiting-chunks"
  | "insufficient-resources"
  | "supports-other-piece"
  | "not-found";
export type BuildStatus = "ready" | BuildBlockReason;
export interface BuiltPiece {
  readonly entityId: string;
  readonly piece: PieceId;
  readonly anchor: CellCoord;
  readonly rotation: BuildRotation;
}
export interface BuildInventory {
  readonly earned: BuildCost;
  readonly used: BuildCost;
  readonly available: BuildCost;
}
export interface BuildAccess<S extends TerrainSpecIdentity> {
  /** Authoritative loaded occupancy and quest/actor clearance, not render mesh hits.
   * solid = terrain support; blocked = protected/non-terrain collider/actor.
   * Existing constructed pieces are checked separately by this domain. */
  readCell(cell: CellCoord): "empty" | "solid" | "blocked" | "unready";
  /** Classify only already committed claims against the actual versioned base,
   * including composed site grade where applicable. No raw-generator assumption. */
  classifyClaim(spec: S, id: string): BuildMaterial | null;
}
export interface BuildPreview {
  readonly status: BuildStatus;
  readonly piece: PieceId;
  readonly rotation: BuildRotation;
  readonly anchor: CellCoord;
  readonly size: CellCoord;
  readonly cost: BuildCost;
  readonly available: BuildCost | null;
  readonly entityId: string | null;
  readonly placement: Extract<WorldObjectDelta, { kind: "placed" }> | null;
}
export type BuildProposal<M extends number> =
  | { readonly ok: true; readonly entityId: string; readonly commit: WorldCommit<M> }
  | { readonly ok: false; readonly reason: BuildBlockReason };

const namespace = "construction.";
const prefix = `${namespace}v1:`;
export const BUILD_REACH = 5;
const noCost: BuildCost = { wood: 0, stone: 0 };
function isRotation(value: unknown): value is BuildRotation {
  return value === 0 || value === 1 || value === 2 || value === 3;
}
export function rotateBuildSelection(selection: BuildSelection): BuildSelection {
  const rotation: BuildRotation =
    selection.rotation === 3 ? 0 : selection.rotation === 0 ? 1 : selection.rotation === 1 ? 2 : 3;
  return { ...selection, rotation };
}
function isPiece(value: unknown): value is PieceId {
  return typeof value === "string" && (constructionPieces as readonly string[]).includes(value);
}
export function pieceFromAsset(assetId: AssetId): PieceId | null {
  return constructionPieces.find((piece) => pieceDefinitions[piece].assetId === assetId) ?? null;
}
function idFor(anchor: CellCoord): string {
  return prefix + anchor.join(":");
}
function parseId(id: string): CellCoord | null {
  if (!id.startsWith(prefix)) return null;
  const parts = id.slice(prefix.length).split(":");
  if (parts.length !== 3) return null;
  const cell: CellCoord = [Number(parts[0]), Number(parts[1]), Number(parts[2])];
  return isCellCoord(cell) && idFor(cell) === id ? cell : null;
}
export function rotatedSize(piece: PieceId, rotation: BuildRotation): CellCoord {
  const [x, y, z] = pieceDefinitions[piece].size;
  return rotation % 2 === 0 ? [x, y, z] : [z, y, x];
}
function footprint(anchor: CellCoord, size: CellCoord): CellCoord[] {
  const result: CellCoord[] = [];
  for (let x = 0; x < size[0]; x++)
    for (let y = 0; y < size[1]; y++)
      for (let z = 0; z < size[2]; z++) result.push([anchor[0] + x, anchor[1] + y, anchor[2] + z]);
  return result;
}
function supportsUnder(anchor: CellCoord, size: CellCoord): CellCoord[] {
  return footprint([anchor[0], anchor[1] - 1, anchor[2]], [size[0], 1, size[2]]);
}
function worldPlacement(
  piece: PieceId,
  anchor: CellCoord,
  rotation: BuildRotation,
): Extract<WorldObjectDelta, { kind: "placed" }> {
  const [x, , z] = rotatedSize(piece, rotation);
  return {
    entityId: idFor(anchor),
    kind: "placed",
    placement: {
      assetId: pieceDefinitions[piece].assetId,
      position: [anchor[0] + x / 2, anchor[1], anchor[2] + z / 2],
      yaw: (rotation * Math.PI) / 2,
      scale: [1, 1, 1],
    },
  };
}
function sameTuple(a: CoordinateTuple, b: CoordinateTuple): boolean {
  return a.every((value, index) => value === b[index]);
}
export function decodeBuiltObject(object: WorldObjectDelta): BuiltPiece | null {
  if (object.kind !== "placed") return null;
  const anchor = parseId(object.entityId),
    piece = pieceFromAsset(object.placement.assetId);
  const rotation = object.placement.yaw / (Math.PI / 2);
  if (!anchor || !piece || !isRotation(rotation)) return null;
  const expected = worldPlacement(piece, anchor, rotation);
  if (
    expected.kind !== "placed" ||
    !sameTuple(expected.placement.position, object.placement.position) ||
    !sameTuple(expected.placement.scale, object.placement.scale) ||
    !footprint(anchor, rotatedSize(piece, rotation)).every(isCellCoord)
  )
    return null;
  return { entityId: object.entityId, piece, anchor, rotation };
}
export function occupiedBuildCells(piece: BuiltPiece): readonly CellCoord[] {
  return footprint(piece.anchor, rotatedSize(piece.piece, piece.rotation));
}
function cellKey(cell: CellCoord): string {
  return cell.join(",");
}
interface BuildContext {
  readonly inventory: BuildInventory;
  readonly pieces: readonly BuiltPiece[];
  readonly occupied: ReadonlyMap<string, BuiltPiece>;
}
/** Inventory is a projection of the durable ledger, not partial terrain. */
type BuildLedger<S extends TerrainSpecIdentity> = Pick<
  WorldSnapshot<S, number>,
  "header" | "objects" | "resourceClaims"
>;
function buildContext<S extends TerrainSpecIdentity>(
  world: BuildLedger<S>,
  access: BuildAccess<S>,
): BuildContext | null {
  const earned = { wood: 0, stone: 0 },
    used = { wood: 0, stone: 0 },
    occupied = new Map<string, BuiltPiece>(),
    pieces: BuiltPiece[] = [];
  const claims = new Set<string>();
  const entities = new Set<string>();
  for (const id of world.resourceClaims) {
    if (claims.has(id)) return null;
    claims.add(id);
    const material = access.classifyClaim(world.header.spec, id);
    if (material === "wood" || material === "stone") earned[material]++;
  }
  for (const object of world.objects) {
    if (entities.has(object.entityId)) return null;
    entities.add(object.entityId);
    const recognized =
      object.entityId.startsWith(namespace) ||
      (object.kind === "placed" && pieceFromAsset(object.placement.assetId) !== null);
    if (!recognized) continue;
    const piece = decodeBuiltObject(object);
    if (!piece) return null;
    for (const cell of footprint(piece.anchor, rotatedSize(piece.piece, piece.rotation))) {
      const key = cellKey(cell);
      if (occupied.has(key)) return null;
      occupied.set(key, piece);
    }
    const cost = pieceDefinitions[piece.piece].cost;
    used.wood += cost.wood;
    used.stone += cost.stone;
    pieces.push(piece);
  }
  const available = { wood: earned.wood - used.wood, stone: earned.stone - used.stone };
  return available.wood < 0 || available.stone < 0
    ? null
    : { inventory: { earned, used, available }, pieces, occupied };
}
export function getBuildInventory<S extends TerrainSpecIdentity>(
  world: BuildLedger<S>,
  access: BuildAccess<S>,
): BuildInventory | null {
  return buildContext(world, access)?.inventory ?? null;
}
/** Raw V1 mining classifier, only for ungraded V1 worlds. A site-composed world
 * must inject its own base-aware classifier, not quietly reuse this one. */
export function classifyRawBuildClaim(spec: TerrainSpec, id: string): BuildMaterial | null {
  if (id.startsWith("tree.") && isWorldId(id.slice(5))) return "wood";
  const expectedPrefix = `voxel.v1.${spec.seed}.`;
  if (!id.startsWith(expectedPrefix)) return null;
  const parts = id.slice(expectedPrefix.length).split(",");
  if (parts.length !== 3) return null;
  const cell: CellCoord = [Number(parts[0]), Number(parts[1]), Number(parts[2])];
  if (!isCellCoord(cell) || terrainCellId(spec, cell) !== id) return null;
  return sampleBaseCell(spec, cell) === TerrainMaterial.Stone ? "stone" : null;
}
function inReach(origin: CoordinateTuple, anchor: CoordinateTuple, size: CellCoord): boolean {
  if (!origin.every(Number.isFinite)) return false;
  const nearest = anchor.map((v, axis) => Math.max(v, Math.min(v + size[axis], origin[axis])));
  return origin.reduce((sum, v, axis) => sum + (v - nearest[axis]) ** 2, 0) <= BUILD_REACH ** 2;
}
function enough(available: BuildCost, cost: BuildCost): boolean {
  return available.wood >= cost.wood && available.stone >= cost.stone;
}
export function getBuildPreview<S extends TerrainSpecIdentity, M extends number>(
  world: WorldSnapshot<S, M>,
  access: BuildAccess<S>,
  origin: CoordinateTuple,
  anchor: CellCoord,
  selection: BuildSelection,
): BuildPreview {
  const { piece, rotation } = selection;
  const valid = isPiece(piece) && isRotation(rotation) && isCellCoord(anchor);
  const size = valid ? rotatedSize(piece, rotation) : ([1, 1, 1] as const);
  const cost = valid ? pieceDefinitions[piece].cost : noCost;
  const base = {
    piece,
    rotation,
    anchor,
    size,
    cost,
    available: null,
    entityId: null,
    placement: null,
  };
  if (!valid) return { ...base, status: "invalid-target" };
  const cells = footprint(anchor, size),
    support = supportsUnder(anchor, size);
  if (![...cells, ...support].every(isCellCoord)) return { ...base, status: "invalid-target" };
  const context = buildContext(world, access);
  if (!context) return { ...base, status: "invalid-world" };
  const placement = worldPlacement(piece, anchor, rotation);
  const result = {
    ...base,
    available: context.inventory.available,
    entityId: placement.entityId,
    placement,
  };
  if (!inReach(origin, anchor, size)) return { ...result, status: "out-of-reach" };
  if (!enough(context.inventory.available, cost))
    return { ...result, status: "insufficient-resources" };
  if (cells.some((cell) => context.occupied.has(cellKey(cell))))
    return { ...result, status: "occupied" };
  const space = cells.map((cell) => access.readCell(cell));
  if (space.includes("unready")) return { ...result, status: "waiting-chunks" };
  if (space.some((cell) => cell !== "empty")) return { ...result, status: "occupied" };
  for (const cell of support) {
    const below = context.occupied.get(cellKey(cell));
    if (below) {
      if (!pieceDefinitions[below.piece].supportsStack) return { ...result, status: "unsupported" };
      continue;
    }
    const material = access.readCell(cell);
    if (material === "unready") return { ...result, status: "waiting-chunks" };
    if (material !== "solid") return { ...result, status: "unsupported" };
  }
  return { ...result, status: "ready" };
}
function proposal<S extends TerrainSpecIdentity, M extends number>(
  world: WorldSnapshot<S, M>,
  mutation: WorldObjectMutation,
): BuildProposal<M> {
  return {
    ok: true,
    entityId: mutation.entityId,
    commit: {
      worldId: world.header.worldId,
      expectedRevision: world.header.revision,
      terrainRevision: world.header.terrainRevision,
      chunks: [],
      objects: [mutation],
      resourceClaims: [],
    },
  };
}
export function planBuild<S extends TerrainSpecIdentity, M extends number>(
  world: WorldSnapshot<S, M>,
  access: BuildAccess<S>,
  origin: CoordinateTuple,
  anchor: CellCoord,
  selection: BuildSelection,
): BuildProposal<M> {
  const preview = getBuildPreview(world, access, origin, anchor, selection);
  if (preview.status !== "ready") return { ok: false, reason: preview.status };
  const item = worldPlacement(selection.piece, anchor, selection.rotation);
  return proposal(world, { entityId: item.entityId, value: item });
}
/** Remove/undo only an existing construction. Its fixed reservation vanishes,
 * refunding materials by derivation, never adding a grant. No floating dependencies. */
export function planRemoveBuild<S extends TerrainSpecIdentity, M extends number>(
  world: WorldSnapshot<S, M>,
  access: BuildAccess<S>,
  origin: CoordinateTuple,
  entityId: string,
): BuildProposal<M> {
  const context = buildContext(world, access);
  if (!context) return { ok: false, reason: "invalid-world" };
  const item = context.pieces.find((piece) => piece.entityId === entityId);
  if (!item) return { ok: false, reason: "not-found" };
  if (!inReach(origin, item.anchor, rotatedSize(item.piece, item.rotation)))
    return { ok: false, reason: "out-of-reach" };
  for (const other of context.pieces) {
    if (other.entityId === entityId) continue;
    if (
      supportsUnder(other.anchor, rotatedSize(other.piece, other.rotation)).some(
        (cell) => context.occupied.get(cellKey(cell))?.entityId === entityId,
      )
    )
      return { ok: false, reason: "supports-other-piece" };
  }
  return proposal(world, { entityId, value: null });
}
export interface ReplantTree {
  readonly entityId: string;
  readonly anchor: CellCoord;
  readonly occupiedCells: readonly CellCoord[];
  readonly protected: boolean;
}
/** Application supplies original authoritative tree descriptor. Removing its
 * tombstone restores that tree; old grant remains spent/available as before. */
export function planReplant<S extends TerrainSpecIdentity, M extends number>(
  world: WorldSnapshot<S, M>,
  access: BuildAccess<S>,
  origin: CoordinateTuple,
  tree: ReplantTree,
): BuildProposal<M> {
  if (
    !isWorldId(tree.entityId) ||
    tree.entityId.startsWith(namespace) ||
    tree.protected ||
    !isCellCoord(tree.anchor) ||
    tree.occupiedCells.length === 0 ||
    tree.occupiedCells.length > 128 ||
    !tree.occupiedCells.every(isCellCoord) ||
    !tree.occupiedCells.some((cell) => cellKey(cell) === cellKey(tree.anchor))
  )
    return { ok: false, reason: "invalid-target" };
  if (!inReach(origin, tree.anchor, [1, 1, 1])) return { ok: false, reason: "out-of-reach" };
  if (
    !world.objects.some(
      (object) => object.entityId === tree.entityId && object.kind === "removed",
    ) ||
    !world.resourceClaims.includes(`tree.${tree.entityId}`)
  )
    return { ok: false, reason: "not-found" };
  const context = buildContext(world, access);
  if (!context) return { ok: false, reason: "invalid-world" };
  if (tree.occupiedCells.some((cell) => context.occupied.has(cellKey(cell))))
    return { ok: false, reason: "occupied" };
  const space = tree.occupiedCells.map((cell) => access.readCell(cell));
  if (space.includes("unready")) return { ok: false, reason: "waiting-chunks" };
  if (space.some((cell) => cell !== "empty")) return { ok: false, reason: "occupied" };
  const ground: CellCoord = [tree.anchor[0], tree.anchor[1] - 1, tree.anchor[2]];
  if (!isCellCoord(ground)) return { ok: false, reason: "invalid-target" };
  const support = access.readCell(ground);
  if (support === "unready") return { ok: false, reason: "waiting-chunks" };
  if (support !== "solid") return { ok: false, reason: "unsupported" };
  return proposal(world, { entityId: tree.entityId, value: null });
}
