import type { RocketDock } from "../rocket/flight";
import type { DetectiveStageId } from "../detective";
import type {
  AirplaneParking,
  NavigationNode,
  SceneId,
  Vector3Like,
  WorldBounds,
  WorldLevelConfig,
  OnkiActorConfig,
} from "../model";

import type { WorldRegionId } from "../model";
export type { WorldRegionId } from "../model";
export type AssetId =
  `${"prop" | "building" | "nature" | "actor" | "vehicle" | "terrain"}.${string}`;
export type CoordinateTuple = readonly [number, number, number];

/** Stable, nominal game-metre units; +Y up, canonical authored forward +Z. */
export interface AssetManifestEntry {
  readonly assetId: AssetId;
  readonly version: string;
  readonly label: string;
  readonly category?: string;
  readonly repeatable?: boolean;
  readonly placementNotes?: string;
  readonly provenance: {
    readonly kind: "original-procedural" | "original-authored" | "licensed";
    /** Project-relative source, not a remote URL. */
    readonly source: string;
    readonly license: string;
    readonly authorship?: string;
  };
  readonly origin: {
    readonly pivot: "ground-center" | "display-center" | "custom";
    readonly units: "nominal-m";
    readonly up: "+Y";
    /** Native model direction; adapt to canonical authored direction exactly once. */
    readonly forward: "+Z" | "+X" | "-Z" | "-X";
  };
  readonly localBounds: { readonly min: CoordinateTuple; readonly max: CoordinateTuple };
  readonly colliderOwner: "world" | "simulation" | "none";
  readonly colliders: readonly (
    | {
        readonly kind: "box";
        readonly center: CoordinateTuple;
        readonly halfExtents: CoordinateTuple;
      }
    | {
        readonly kind: "disc";
        readonly center: CoordinateTuple;
        readonly radius: number;
        readonly height: number;
      }
  )[];
  readonly lods: readonly {
    readonly level: "high" | "medium" | "low";
    readonly sourceKind: "glb" | "generator";
    readonly source: string;
    readonly maxDistance: number;
    readonly triangleBudget: number;
    readonly maxDrawCalls: number;
    readonly bytes?: number;
    readonly sha256?: string;
    readonly bounds?: { readonly min: CoordinateTuple; readonly max: CoordinateTuple };
  }[];
  readonly materials: readonly string[];
  readonly rig?: {
    readonly nodes: readonly string[];
    readonly sockets?: Readonly<Record<string, CoordinateTuple>>;
  };
}

export interface AssetManifest {
  readonly schemaVersion: 1;
  readonly library: string;
  readonly assetUnits: "nominal-m";
  readonly entries: readonly AssetManifestEntry[];
}

export interface WorldPlacement {
  /** Independent of its asset, chunk, coordinates or draw order. */
  readonly entityId: string;
  readonly assetId: AssetId;
  /** Legacy scenic meshes retain ownership until migrated; registry skips these. */
  readonly renderOwnership?: "registry" | "legacy-bridge";
  readonly pose: {
    readonly position: CoordinateTuple;
    readonly yaw: number;
    readonly scale: CoordinateTuple;
  };
  readonly regionId?: WorldRegionId;
  readonly interactionId?: string;
  readonly navNodeId?: string;
  readonly materialOverrides?: Readonly<Record<string, string>>;
  /** Optional concise local landmark label, never deduction text. */
  readonly displayLabel?: string;
}

/** Visual landmark metadata while full asset-placed region geometry is migrated. Position local. */
export interface WorldLandmark {
  readonly id: string;
  readonly kind: "barn" | "garden-house" | "spruce";
  readonly position: CoordinateTuple;
  readonly scale: number;
  readonly color?: string;
  readonly roofColor?: string;
}

/** Authored region descriptor, independent from scene transitions. */
export interface AuthoredWorldRegion {
  readonly id: WorldRegionId;
  readonly legacySceneId: SceneId;
  readonly origin: Vector3Like;
  readonly localBounds: WorldBounds;
  /** Additional authored land outside the unchanged legacy scene geometry. */
  readonly localExtensionBounds?: WorldBounds;
  readonly entryNodeId: string;
  readonly gateInteractableId: string;
  readonly landmarks: readonly WorldLandmark[];
}

export interface WorldRegionRenderData {
  readonly id: WorldRegionId;
  readonly yaw?: number;
  readonly origin: Vector3Like;
  /** World-space bounds, not local. */
  readonly bounds: WorldBounds;
  readonly reservedBounds: WorldBounds;
  /** Existing authored local geometry bridge; use global interaction ID resolution for clicks. */
  readonly localScene: WorldLevelConfig;
  readonly landmarks: readonly WorldLandmark[];
  /** Entire actor's observation trigger and behavior beats translated to world coordinates. */
  readonly worldOnkiActor?: OnkiActorConfig;
}

export interface WorldInteractionBinding {
  readonly interactableId: string;
  readonly regionId: WorldRegionId | null;
  /** Preserve old discovery keys and case bindings across migration. */
  readonly legacySceneId: SceneId;
  readonly caseId?: string;
}

/** Physical evidence target with stable clue identity and explicit walk-up point.
 * Existing evidence uses existing authored interaction IDs instead. Documents,
 * cloth and tracks may use a neutral visual inspection marker until exact assets exist. */
export interface WorldEvidenceTarget {
  readonly targetId: string;
  readonly stageId: DetectiveStageId;
  readonly label: string;
  readonly legacySceneId: SceneId;
  readonly regionId: WorldRegionId | null;
  readonly placementId: string;
  readonly visualRepresentation: "asset" | "inspection-marker";
  /** Neutral marker grants the actual inspect interaction, but literal clue art is not yet modeled. */
  readonly pendingArt?: string;
  readonly position: CoordinateTuple;
  readonly standoff: CoordinateTuple;
  readonly anchorNodeId: string;
  readonly marker?: WorldPlacement;
}

export interface WorldFootpath {
  readonly id: string;
  readonly start: Vector3Like;
  readonly end: Vector3Like;
  readonly width: number;
  readonly surface: "gravel" | "packed-earth";
}

/** Scenic only: never participates in the terrain identity or durable actor state. */
export interface RailwayPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly ground: number;
  readonly supportY: number;
}
export interface RailwayStation {
  readonly name: string;
  readonly distance: number;
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly ground: number;
}
export interface RailwayLake {
  readonly center: Vector3Like;
  readonly cells: readonly { readonly x: number; readonly z: number; readonly ground: number }[];
  readonly banks: readonly {
    readonly x: number;
    readonly z: number;
    readonly dx: number;
    readonly dz: number;
    readonly ground: number;
  }[];
  readonly spruces: readonly { readonly position: Vector3Like; readonly scale: number }[];
}
export interface ScenicRailway {
  readonly stations: readonly RailwayStation[];
  readonly lake: RailwayLake;
  readonly viaductSegments: readonly number[];
  readonly points: readonly RailwayPoint[];
  readonly center: Vector3Like;
  readonly bounds: WorldBounds;
}
export interface PlannedTerrainScenery {
  readonly scenicRailway?: ScenicRailway;
  readonly hubOrigin: Vector3Like;
  readonly hubYaw: number;
  readonly roadCells: readonly { readonly x: number; readonly z: number; readonly y: number }[];
  readonly trees: readonly {
    readonly id: string;
    readonly position: CoordinateTuple;
    readonly scale: number;
  }[];
  readonly regionalFarms: readonly {
    readonly id: string;
    readonly position: Vector3Like;
    readonly yaw: number;
  }[];
}
export interface OpenWorldRenderView {
  readonly plannedTerrain?: PlannedTerrainScenery;
  /** Aggregate compatibility view; never use its sceneId as a changing physical area. */
  readonly worldScene: WorldLevelConfig;
  readonly rocketDock?: { dock: RocketDock; yaw: number; interactionId: string };
  readonly airplane?: { parking: AirplaneParking; strip: AirplaneParking; interactionId: string };
  /** External world roads and spurs up to gates, no internal farm paths. */
  readonly roadNavigationNodes: readonly NavigationNode[];
  /** Explicit visual walking trails, separate from vehicle roads and clue standoffs. */
  readonly footpaths: readonly WorldFootpath[];
  readonly regions: readonly WorldRegionRenderData[];
  readonly reservedBounds: readonly WorldBounds[];
  /** Conservative authored prop clearings for procedural scatter; not road reservations. */
  readonly placementReservedBounds: readonly WorldBounds[];
  readonly interactionBindings: readonly WorldInteractionBinding[];
  /** Registry placements plus legacy bridge metadata, with only active-stage markers. */
  readonly placements: readonly WorldPlacement[];
  /** Authored geometry/discovery references; not unlocked evidence or UI spoilers. */
  readonly evidenceTargets: readonly WorldEvidenceTarget[];
  readonly worldPosition: Vector3Like;
  readonly currentRegionId: WorldRegionId | null;
}
