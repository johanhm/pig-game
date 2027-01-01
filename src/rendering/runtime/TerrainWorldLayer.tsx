import type { ThreeEvent } from "@react-three/fiber";
import { Group } from "three";
import type { WorldBounds } from "../../domain/model";
import { CHUNK_SIZE } from "../../domain/terrain";
import { createDistantTerrainReliefFromBuffers } from "../scenery/terrain/distantTerrainRelief";
import {
  retainedReliefColumns,
  VisualTerrainCoverageTracker,
  type TerrainVisualCoverage,
} from "../scenery/terrain/visualTerrainCoverage";
import { BrowserDistantTerrainWorker } from "../scenery/terrain/browserDistantTerrainWorker";
import type { TerrainAuthority } from "../../domain/world/terrainAuthority";
import { TerrainCollisionCache } from "../../domain/world/terrainCollision";
import type { TerrainDescriptor } from "../../domain/world/terrainDescriptor";
import type { LoadedTerrainSubset } from "../../domain/world/terrainMutation";
import type { CoordinateTuple } from "../../domain/world/types";
import {
  setTerrainSeasonVisual,
  type TerrainSeasonVisual,
} from "../scenery/terrain/terrainVisualMaterial";
import { TerrainStream } from "../scenery/terrain/TerrainStream";
import {
  createTerrainVisualDetailLayer,
  planTerrainVisualDetails,
} from "../scenery/terrain/terrainVisualDetails";

export interface TerrainVisualKnowledge {
  readonly complete: boolean;
  readonly editedColumns: ReadonlySet<string>;
  readonly excludedBounds?: readonly WorldBounds[];
}
/** Renderer-owned controller shared by the standalone proof and real
 * SceneRenderer integration. No storage, actor, App or alternate game state. */
export class TerrainWorldRenderController {
  private readonly stream: TerrainStream;
  private readonly collision: TerrainCollisionCache;
  private readonly coverageTracker: VisualTerrainCoverageTracker;
  get visualCoverage(): TerrainVisualCoverage {
    return this.coverageTracker;
  }
  private readonly surfaceSamples = new Map<string, number>();
  private detailLayer: ReturnType<typeof createTerrainVisualDetailLayer> | null = null;
  private detailSignature = "";
  private detailRevision = -1;
  private detailOwnership = "";
  private relief: ReturnType<typeof createDistantTerrainReliefFromBuffers> | null = null;
  private readonly reliefWorker: BrowserDistantTerrainWorker | null;
  private reliefFailure: string | null = null;
  private reliefSignature = "";
  private reliefElevation: { min: number; max: number } | null = null;
  private editedReference: ReadonlySet<string> | null = null;
  private editFocus = "";
  private localEdits: readonly string[] = [];
  private currentEdits: ReadonlySet<string> = new Set();
  readonly distantGroup = new Group();
  readonly cosmeticGroup = new Group();
  constructor(
    private readonly authority: TerrainAuthority,
    descriptor: TerrainDescriptor,
    capacity?: number,
  ) {
    const sample = (x: number, z: number) => {
      const key = `${x},${z}`,
        cached = this.surfaceSamples.get(key);
      if (cached !== undefined) return cached;
      const height = authority.surfaceHeight(x, z);
      this.surfaceSamples.set(key, height);
      if (this.surfaceSamples.size > 2048)
        this.surfaceSamples.delete(this.surfaceSamples.keys().next().value!);
      return height;
    };
    this.stream = new TerrainStream(
      descriptor,
      capacity,
      undefined,
      authority.identity.generatorVersion >= 3 ? sample : undefined,
    );
    this.collision = new TerrainCollisionCache(authority);
    this.coverageTracker = new VisualTerrainCoverageTracker(this.collision.read);
    this.reliefWorker =
      authority.identity.generatorVersion === 4
        ? new BrowserDistantTerrainWorker(
            descriptor,
            (signature, data) => {
              if (signature !== this.reliefSignature) return;
              const replacement = createDistantTerrainReliefFromBuffers(
                data,
                [0, 0],
                this.stream.surfaceMaterial,
              );
              replacement.retainColumns(
                retainedReliefColumns(data, this.stream.nearColumns, this.currentEdits),
              );
              const previous = this.relief;
              this.relief = replacement;
              this.distantGroup.add(replacement.mesh);
              previous?.dispose();
              this.publishReliefCoverage();
              this.reliefFailure = null;
            },
            (message) => {
              this.reliefFailure = message;
            },
          )
        : null;
  }
  get group() {
    return this.stream.group;
  }
  get nearColumns() {
    return this.stream.nearColumns;
  }
  get read() {
    return this.collision.read;
  }
  get readyRevisions() {
    return this.collision.readyRevisions;
  }
  get status() {
    return {
      ...this.stream.status,
      logicalResident: this.collision.resident,
      distantColumns: this.relief?.visibleColumns.size ?? 0,
      distantTriangles:
        this.relief?.data.columns.reduce(
          (sum, key, i) =>
            sum +
            (this.relief?.visibleColumns.has(key)
              ? (this.relief.data.columnIndexOffsets[i + 1] -
                  this.relief.data.columnIndexOffsets[i]) /
                3
              : 0),
          0,
        ) ?? 0,
      distantMinY: this.reliefElevation?.min ?? null,
      distantMaxY: this.reliefElevation?.max ?? null,
      distantPending: this.reliefWorker?.busy ?? false,
      distantFailed: this.reliefFailure !== null,
    };
  }
  setSeasonVisual(season: TerrainSeasonVisual) {
    setTerrainSeasonVisual(this.stream.surfaceMaterial, season);
    this.cosmeticGroup.visible = season.cover < 0.78;
  }
  requiredKeys(focus: CoordinateTuple) {
    return this.stream.requiredKeys(focus);
  }
  private clearDetails() {
    if (this.detailLayer) {
      this.cosmeticGroup.remove(this.detailLayer.group);
      this.detailLayer.dispose();
      this.detailLayer = null;
    }
    this.detailSignature = "";
  }
  private publishReliefCoverage() {
    const relief = this.relief;
    if (!relief) {
      this.reliefElevation = null;
      this.coverageTracker.updateRelief(null, new Set());
      return;
    }
    const { data, visibleColumns } = relief;
    let min = Infinity,
      max = -Infinity;
    for (let column = 0; column < data.columns.length; column++) {
      if (!visibleColumns.has(data.columns[column])) continue;
      for (let i = data.columnIndexOffsets[column]; i < data.columnIndexOffsets[column + 1]; i++) {
        const y = data.position[data.index[i] * 3 + 1];
        min = Math.min(min, y);
        max = Math.max(max, y);
      }
    }
    this.reliefElevation = Number.isFinite(min) ? { min, max } : null;
    this.coverageTracker.updateRelief(data, visibleColumns);
  }
  private clearRelief() {
    this.relief?.dispose();
    this.relief = null;
    this.publishReliefCoverage();
    if (this.reliefSignature) this.reliefWorker?.clear();
    this.reliefSignature = "";
  }
  private updateRelief(focus: CoordinateTuple, knowledge?: TerrainVisualKnowledge) {
    if (!this.reliefWorker || !knowledge?.complete) {
      this.clearRelief();
      return;
    }
    const editedChanged = this.currentEdits !== knowledge.editedColumns;
    this.currentEdits = knowledge.editedColumns;
    const cx = Math.floor(focus[0] / CHUNK_SIZE),
      cz = Math.floor(focus[2] / CHUNK_SIZE),
      focusKey = `${cx},${cz}`;
    if (this.editedReference !== knowledge.editedColumns || this.editFocus !== focusKey) {
      this.editedReference = knowledge.editedColumns;
      this.editFocus = focusKey;
      this.localEdits = [...knowledge.editedColumns]
        .filter((key) => {
          const parts = key.split(","),
            x = Number(parts[0]),
            z = Number(parts[1]);
          return (
            Number.isInteger(x) &&
            Number.isInteger(z) &&
            Math.abs(x - cx) <= 14 &&
            Math.abs(z - cz) <= 14
          );
        })
        .sort();
    }
    const near = [...this.stream.nearColumns].sort();
    // Base is immutable and distant edited tiles are omitted. An edit within
    // an already omitted column does not need another full relief computation.
    const signature = [focusKey, ...near, "edited", ...this.localEdits].join("|");
    if (signature === this.reliefSignature && !editedChanged) return;
    // Keep valid old distant tiles during worker latency; immediately remove
    // selected near ownership and edited shoulders, then swap complete meshes.
    if (this.relief) {
      this.relief.retainColumns(
        retainedReliefColumns(this.relief.data, new Set(near), knowledge.editedColumns),
      );
      this.publishReliefCoverage();
    }
    if (signature === this.reliefSignature) return;
    this.reliefSignature = signature;
    if (
      !this.reliefWorker.request({
        signature,
        focus: [cx * CHUNK_SIZE + CHUNK_SIZE / 2, cz * CHUNK_SIZE + CHUNK_SIZE / 2],
        nearOwnedColumns: near,
        editedColumns: this.localEdits,
        radius: 192,
        mobile: true,
      })
    ) {
      this.reliefFailure = "Distant worker unavailable";
    }
  }
  update(
    focus: CoordinateTuple,
    subset: LoadedTerrainSubset | null,
    dirtyKeys?: readonly string[],
    knowledge?: TerrainVisualKnowledge,
  ) {
    this.group.visible = subset !== null;
    if (!subset) {
      this.collision.clear();
      this.coverageTracker.updateNear("", new Set());
      this.clearDetails();
      this.clearRelief();
      return;
    }
    this.stream.refresh(focus, subset.journal, dirtyKeys, subset.knownKeys);
    const ready = this.stream.visualReadyRevisions;
    this.collision.update(subset.journal, subset.knownKeys, ready);
    const selected = this.stream.nearColumns;
    const readyKeys = Object.keys(ready)
      .filter((key) => ready[key] === subset.journal.revision && subset.knownKeys.has(key))
      .sort();
    this.coverageTracker.updateNear(
      [subset.journal.revision, ...[...selected].sort(), "ready", ...readyKeys].join("|"),
      selected,
    );
    this.collision.prime([focus[0], focus[1] + 1.08, focus[2]], 3);
    this.updateRelief(focus, knowledge);
    const ownership = [...this.stream.nearColumns].sort().join("|");
    if (ownership !== this.detailOwnership) {
      this.clearDetails();
      this.detailOwnership = ownership;
    }
    if (this.detailRevision !== subset.journal.revision) {
      this.clearDetails();
      this.detailRevision = subset.journal.revision;
    }
    // Grass must come from accepted visible top faces, never guessed height.
    // Rebuild only on meaningful focus/coverage changes and stable worker queue.
    if (this.stream.status.pending === 0 && this.stream.status.inFlight === 0) {
      const signature = [
        subset.journal.revision,
        Math.floor(focus[0] / 4),
        Math.floor(focus[2] / 4),
        ...this.stream.nearColumns,
      ].join("|");
      if (signature !== this.detailSignature) {
        this.clearDetails();
        const items = planTerrainVisualDetails(this.stream.visualSamples(focus, 20), {
          focus,
          seed: this.authority.identity.seed,
          exclusions: knowledge?.excludedBounds,
        });
        this.detailLayer = createTerrainVisualDetailLayer(items);
        this.cosmeticGroup.add(this.detailLayer.group);
        this.detailSignature = signature;
      }
    }
  }
  dispose() {
    this.clearDetails();
    this.clearRelief();
    this.reliefWorker?.dispose();
    this.stream.dispose();
    this.collision.clear();
    this.coverageTracker.updateNear("", new Set());
    this.surfaceSamples.clear();
  }
}
/** Mount under the existing world Canvas, alongside actors/site scenery. */
export function TerrainWorldLayer({
  controller,
  onClick,
}: {
  controller: TerrainWorldRenderController;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <>
      <primitive
        object={controller.group}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          if (event.delta <= 6) onClick?.(event);
        }}
      />
      <primitive object={controller.cosmeticGroup} />
      <primitive object={controller.distantGroup} />
    </>
  );
}
