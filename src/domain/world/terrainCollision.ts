import {
  chunkKey,
  isCellCoord,
  parseChunkKey,
  splitCell,
  TerrainMaterial,
  type CellCoord,
  type TerrainJournal,
} from "../terrain";
import type { TerrainAuthority } from "./terrainAuthority";
import type { CoordinateTuple } from "./types";
export type TerrainRead = TerrainMaterial | "unready" | "outside";
export type TerrainReader = (cell: CellCoord) => TerrainRead;
const COLLISION_CAPACITY = 48;

/** Bounded local occupancy cache. Logical generation occurs only after the
 * queried sparse row and visible mesh both attest the same terrain revision. */
export class TerrainCollisionCache {
  private journal: TerrainJournal | null = null;
  private known: ReadonlySet<string> = new Set();
  private visual: Readonly<Record<string, number>> = {};
  private readonly cache = new Map<string, Uint8Array>();
  private readySnapshot: Readonly<Record<string, number>> | null = null;
  constructor(private readonly authority: TerrainAuthority) {}
  update(
    journal: TerrainJournal,
    known: ReadonlySet<string>,
    visual: Readonly<Record<string, number>>,
  ) {
    if (this.journal && journal.revision < this.journal.revision)
      throw Error("Older collision terrain revision");
    const previous = this.journal;
    if (previous?.revision !== journal.revision) this.readySnapshot = null;
    this.journal = journal;
    this.known = known;
    this.visual = visual;
    // A material chunk depends only on immutable base and its own sparse row.
    // Reuse it even after excavation elsewhere, but require that the new
    // authoritative window still knows the row and has current visual proof.
    for (const key of this.cache.keys()) {
      const oldRow = previous?.chunks[key],
        newRow = journal.chunks[key];
      const sameRow =
        oldRow === newRow ||
        (!!oldRow &&
          !!newRow &&
          oldRow.revision === newRow.revision &&
          Object.keys(oldRow.cells).length === Object.keys(newRow.cells).length &&
          Object.entries(oldRow.cells).every(
            ([index, material]) => newRow.cells[index] === material,
          ));
      if (!this.current(key) || !sameRow) {
        this.cache.delete(key);
        this.readySnapshot = null;
      }
    }
  }
  private current(key: string): boolean {
    return (
      this.journal !== null && this.known.has(key) && this.visual[key] === this.journal.revision
    );
  }
  private materialChunk(key: string): Uint8Array | null {
    if (!this.current(key) || !this.journal) return null;
    const existing = this.cache.get(key);
    if (existing) {
      this.cache.delete(key);
      this.cache.set(key, existing);
      return existing;
    }
    const coord = parseChunkKey(key);
    if (!coord) return null;
    const data = this.authority.generateChunk(coord, this.journal).materials;
    this.cache.set(key, data);
    this.readySnapshot = null;
    if (this.cache.size > COLLISION_CAPACITY) this.cache.delete(this.cache.keys().next().value!);
    return data;
  }
  readonly read: TerrainReader = (cell) => {
    if (!isCellCoord(cell)) return "outside";
    const { chunk, index } = splitCell(cell),
      data = this.materialChunk(chunkKey(chunk));
    return data ? (data[index] as TerrainMaterial) : "unready";
  };
  /** Prime a bounded region before hand-tool ray checks; ready map reflects
   * generated logical occupancy intersected with matching visible chunks. */
  prime(position: CoordinateTuple, radius = 3) {
    if (!Number.isFinite(radius) || radius < 0 || radius > 8 || !position.every(Number.isFinite))
      return;
    const min: CellCoord = [
        Math.floor(position[0] - radius),
        Math.floor(position[1] - radius),
        Math.floor(position[2] - radius),
      ],
      max: CellCoord = [
        Math.floor(position[0] + radius),
        Math.floor(position[1] + radius),
        Math.floor(position[2] + radius),
      ];
    if (!isCellCoord(min) || !isCellCoord(max)) return;
    const a = splitCell(min).chunk,
      b = splitCell(max).chunk;
    for (let x = a[0]; x <= b[0]; x++)
      for (let y = a[1]; y <= b[1]; y++)
        for (let z = a[2]; z <= b[2]; z++) this.materialChunk(chunkKey([x, y, z]));
  }
  get readyRevisions(): Readonly<Record<string, number>> {
    return (this.readySnapshot ??= Object.freeze(
      Object.fromEntries(
        [...this.cache.keys()]
          .filter((key) => this.current(key))
          .map((key) => [key, this.journal!.revision]),
      ),
    ));
  }
  get resident() {
    return this.cache.size;
  }
  clear() {
    this.cache.clear();
    this.readySnapshot = null;
    this.journal = null;
    this.known = new Set();
    this.visual = {};
  }
}

export interface TerrainAvatar {
  readonly feet: CoordinateTuple;
  readonly verticalSpeed: number;
  readonly grounded: boolean;
  readonly lastSafe: CoordinateTuple;
  readonly fallingTicks: number;
}
export interface AvatarInput {
  readonly x: number;
  readonly z: number;
  readonly jump: boolean;
}
export type AvatarStatus = "ready" | "waiting" | "blocked" | "recall-available";
const RADIUS = 0.28,
  HEIGHT = 1.48,
  EPS = 1e-5,
  MAX_STEP = 1 / 60,
  WALK_SPEED = 4,
  GRAVITY = 14,
  JUMP_SPEED = 5.1,
  MAX_FALL_TICKS = 360;
function at(feet: CoordinateTuple, x: number, y: number, z: number): CoordinateTuple {
  return [feet[0] + x, feet[1] + y, feet[2] + z];
}
function validFeet(feet: CoordinateTuple): boolean {
  return (
    feet.every(Number.isFinite) &&
    isCellCoord([Math.floor(feet[0]), Math.floor(feet[1]), Math.floor(feet[2])])
  );
}
function inspect(
  read: TerrainReader,
  feet: CoordinateTuple,
  height = HEIGHT,
): "clear" | "solid" | "unready" {
  if (!validFeet(feet)) return "solid";
  let blocked = false,
    unknown = false;
  for (let x = Math.floor(feet[0] - RADIUS + EPS); x <= Math.floor(feet[0] + RADIUS - EPS); x++)
    for (let y = Math.floor(feet[1] + EPS); y <= Math.floor(feet[1] + height - EPS); y++)
      for (
        let z = Math.floor(feet[2] - RADIUS + EPS);
        z <= Math.floor(feet[2] + RADIUS - EPS);
        z++
      ) {
        const material = read([x, y, z]);
        if (material === "unready") unknown = true;
        else if (material !== TerrainMaterial.Air) blocked = true;
      }
  return unknown ? "unready" : blocked ? "solid" : "clear";
}
function support(read: TerrainReader, feet: CoordinateTuple): "supported" | "air" | "unready" {
  const result = inspect(read, at(feet, 0, -0.06, 0), 0.05);
  return result === "solid" ? "supported" : result === "unready" ? "unready" : "air";
}
export function avatarStandStatus(
  read: TerrainReader,
  feet: CoordinateTuple,
): "safe" | "blocked" | "unready" {
  const clearance = inspect(read, feet),
    ground = support(read, feet);
  return clearance === "unready" || ground === "unready"
    ? "unready"
    : clearance === "clear" && ground === "supported"
      ? "safe"
      : "blocked";
}
export function createTerrainAvatar(feet: CoordinateTuple): TerrainAvatar {
  if (!validFeet(feet)) throw RangeError("Invalid avatar feet");
  return { feet, verticalSpeed: 0, grounded: false, lastSafe: feet, fallingTicks: 0 };
}
function sweepY(
  read: TerrainReader,
  feet: CoordinateTuple,
  delta: number,
): { feet: CoordinateTuple; hit: boolean; waiting: boolean } {
  const wanted = at(feet, 0, delta, 0),
    check = inspect(read, wanted);
  if (check === "unready") return { feet, hit: false, waiting: true };
  if (check === "clear") return { feet: wanted, hit: false, waiting: false };
  let low = 0,
    high = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (low + high) / 2,
      result = inspect(read, at(feet, 0, delta * mid, 0));
    if (result === "unready") return { feet, hit: false, waiting: true };
    if (result === "clear") low = mid;
    else high = mid;
  }
  return { feet: at(feet, 0, delta * low, 0), hit: true, waiting: false };
}
function horizontal(
  read: TerrainReader,
  feet: CoordinateTuple,
  dx: number,
  dz: number,
  grounded: boolean,
): { feet: CoordinateTuple; waiting: boolean } {
  let next = feet;
  for (const [x, z] of [
    [dx, 0],
    [0, dz],
  ] as const) {
    if (x === 0 && z === 0) continue;
    const wanted = at(next, x, 0, z),
      check = inspect(read, wanted);
    if (check === "unready") return { feet, waiting: true };
    if (check === "clear") {
      next = wanted;
      continue;
    }
    if (!grounded) continue;
    // One voxel step-up: require full clearance above current and destination,
    // a supported landing, and no contact with unloaded terrain.
    const raised = at(next, 0, 1.001, 0),
      step = at(wanted, 0, 1.001, 0);
    const a = inspect(read, raised),
      b = inspect(read, step),
      c = support(read, step);
    if (a === "unready" || b === "unready" || c === "unready") return { feet, waiting: true };
    if (a === "clear" && b === "clear" && c === "supported") next = step;
  }
  return { feet: next, waiting: false };
}
/** Bounded substeps, actual voxel support and collision. Unknown terrain freezes
 * movement/velocity rather than letting an avatar fall through unloaded chunks. */
export function advanceTerrainAvatar(
  read: TerrainReader,
  state: TerrainAvatar,
  input: AvatarInput,
  delta: number,
): { avatar: TerrainAvatar; status: AvatarStatus } {
  if (!Number.isFinite(delta) || delta < 0 || ![input.x, input.z].every(Number.isFinite))
    return { avatar: state, status: "blocked" };
  const current = inspect(read, state.feet);
  if (current === "unready") return { avatar: state, status: "waiting" };
  if (current === "solid") return { avatar: state, status: "recall-available" };
  const count = Math.max(1, Math.ceil(Math.min(delta, 0.1) / MAX_STEP)),
    dt = Math.min(delta, 0.1) / count;
  let avatar = state;
  const length = Math.max(1, Math.hypot(input.x, input.z));
  for (let step = 0; step < count; step++) {
    const ground = support(read, avatar.feet);
    if (ground === "unready") return { avatar, status: "waiting" };
    const grounded = ground === "supported" && avatar.verticalSpeed <= 0;
    const moved = horizontal(
      read,
      avatar.feet,
      (input.x / length) * WALK_SPEED * dt,
      (input.z / length) * WALK_SPEED * dt,
      grounded,
    );
    if (moved.waiting) return { avatar, status: "waiting" };
    let speed = grounded ? 0 : avatar.verticalSpeed;
    if (input.jump && step === 0 && grounded) speed = JUMP_SPEED;
    else speed = Math.max(-12, speed - GRAVITY * dt);
    const vertical = sweepY(read, moved.feet, speed * dt);
    if (vertical.waiting) return { avatar, status: "waiting" };
    const nowGround = support(read, vertical.feet);
    if (nowGround === "unready") return { avatar, status: "waiting" };
    const landed = nowGround === "supported" && speed <= 0;
    if (vertical.hit || landed) speed = 0;
    avatar = {
      feet: vertical.feet,
      verticalSpeed: speed,
      grounded: landed,
      lastSafe: landed ? vertical.feet : avatar.lastSafe,
      fallingTicks: landed ? 0 : avatar.fallingTicks + 1,
    };
    if (avatar.fallingTicks > MAX_FALL_TICKS) return { avatar, status: "recall-available" };
  }
  return { avatar, status: "ready" };
}
export function recallTerrainAvatar(
  read: TerrainReader,
  state: TerrainAvatar,
): TerrainAvatar | null {
  const candidates: CoordinateTuple[] = [state.lastSafe];
  for (const distance of [1, 2])
    for (const dy of [0, 1, -1])
      for (const [x, z] of [
        [distance, 0],
        [-distance, 0],
        [0, distance],
        [0, -distance],
      ] as const)
        candidates.push(at(state.lastSafe, x, dy, z));
  const safe = candidates.find((feet) => avatarStandStatus(read, feet) === "safe");
  return safe ? { ...createTerrainAvatar(safe), grounded: true } : null;
}
/** Click/ray group coordinates are absolute once the render origin is applied. */
export function terrainCellFromFace(
  point: CoordinateTuple,
  normal: CoordinateTuple,
): CellCoord | null {
  if (
    !point.every(Number.isFinite) ||
    !normal.every(Number.isFinite) ||
    normal.filter((v) => Math.abs(v) > 0.99).length !== 1
  )
    return null;
  const cell: CellCoord = [
    Math.floor(point[0] - normal[0] * 0.001),
    Math.floor(point[1] - normal[1] * 0.001),
    Math.floor(point[2] - normal[2] * 0.001),
  ];
  return isCellCoord(cell) ? cell : null;
}
