import type { AirplaneFlight } from "../../domain/airplane/flight";
import type { WhistleTarget } from "../../domain/world/whistle";
import type { RocketParking } from "../../domain/model";
import type { PetCompanion } from "../../domain/petCompanion";
import type { TrainSoundCue } from "./trainSound";
import type { FarmhouseLayout } from "../../domain/world/farmhouse";
import type { DayPhase, Season } from "../../domain/season";
import type { MiningRuntimePort } from "../../domain/world/miningRuntimePort";
import type { TerrainReader } from "../../domain/world/terrainCollision";
import type { MapVisitObservation } from "../../domain/world/mapDiscovery";
import type { GameTerrainPort } from "../../domain/world/gameTerrainPort";
import type { ActivityRuntimeProps } from "../../domain/activities/world";
import type { FarmVehicleLayerPort } from "../../domain/farmActivity/worldSession";
import type { MutableRefObject, ReactNode } from "react";
import type { RocketFlight } from "../../domain/rocket/flight";
import type { AnimalPopulationPlan, AnimalSpecies } from "../../domain/world/animals";
import type {
  FarmCase,
  OnkiObservation,
  OnkiSoundCue,
  PlayerAvatarConfig,
  PlayerCharacter,
  SceneId,
  Vector3Like,
  VehicleEngineState,
  WorldInteractable,
  WorldLevelConfig,
  WorldVehiclePose,
} from "../../domain/model";

import type { AssetManifestEntry, OpenWorldRenderView } from "../../domain/world/types";

export interface WorldControlBridge {
  readonly direction: (direction: "up" | "down" | "left" | "right", held: boolean) => void;
  readonly jump: () => void;
  readonly interact: () => void;
  readonly nextTarget: () => void;
  readonly getPlayerPosition?: () => Vector3Like;
  readonly whistle?: (target: WhistleTarget) => void;
}
export interface WorldViewportProps {
  cameraPerspective?: "first" | "third";
  worldView: OpenWorldRenderView;
  terrain?: GameTerrainPort | null;
  miningPort?: MiningRuntimePort | null;
  miningInputPaused?: boolean;
  miningBoardId?: string;
  onControlBridge?: (bridge: WorldControlBridge | null) => void;
  renderVehicleHud?: (props: {
    label: string;
    setControl: (
      direction: "up" | "down" | "left" | "right" | "handbrake",
      active: boolean,
    ) => void;
    onHorn?: () => void;
    onExit: () => void;
    speed?: number;
    gear?: number;
    rpm?: number;
    automatic?: boolean;
    onShift?: (command: -1 | 1 | "automatic") => void;
  }) => ReactNode;
  onContextPrompt?: (label: string | null, hasAlternatives?: boolean) => void;
  canReachInteraction?: (
    read: TerrainReader,
    position: Vector3Like,
    target: WorldInteractable,
  ) => boolean;
  onAvailability?: (available: boolean) => void;
  onAcceptedMapPose?: (observation: {
    position: Vector3Like;
    surfaceY: number | null;
    movingMode: MapVisitObservation["movingMode"];
    yaw: number | null;
    read: TerrainReader | null;
    currentRegionId?: string | null;
  }) => void;
  assets: readonly AssetManifestEntry[];
  animalPlan: AnimalPopulationPlan | null;
  petCompanion?: PetCompanion;
  activityRuntime?: ActivityRuntimeProps | null;
  farmhouse?: FarmhouseLayout;
  tryStartNearestActivity?: (position: Vector3Like, occupied: boolean) => boolean;
  farmVehicle?: Omit<
    FarmVehicleLayerPort,
    "focusPosition" | "interaction" | "onInteractableClick" | "onLocalPose"
  >;
  rocketFlight?: RocketFlight | null;
  airplaneFlight?: AirplaneFlight | null;
  onParkRocket?: (parking: RocketParking) => void;
  rocketHud?: ReactNode;
  onTrafficPassBy?: () => void;
  onTrainSound?: (cue: TrainSoundCue) => void;
  onAnimalCall?: (species: AnimalSpecies) => void;
  onAnimalPopulation?: (count: number, walking: number) => void;
  controlsPaused: boolean;
  atmospherePaused?: boolean;
  onSeasonChange?: (season: Season) => void;
  onDayPhaseChange?: (phase: DayPhase) => void;
  onGameDayChange?: (day: number) => void;
  worldClock?: MutableRefObject<number>;
  onClockCheckpoint?: (seconds: number) => void;
  /** Synchronous App-root ownership, independent of deferred Canvas prop commits. */
  isWorldControlsPaused?: () => boolean;
  onUserGesture?: () => void;
  onFootstep?: (surface: "grass" | "gravel") => void;
  worldVehicle: WorldVehiclePose | null;
  onTrafficOccupiedChange?: (occupied: boolean) => void;
  onWorldVehicleChange: (position: Vector3Like, vehicle: WorldVehiclePose) => void;
  scene: WorldLevelConfig;
  character: PlayerCharacter;
  avatarConfig: PlayerAvatarConfig;
  activeCase: FarmCase | null;
  clueIds: string[];
  talkedNpcIds: string[];
  discoveredInteractableIds: string[];
  playerPosition: Vector3Like;
  magnifierEnabled: boolean;
  observedOnkiMomentIds: string[];
  onPlayerPositionChange: (sceneId: SceneId, position: Vector3Like) => void;
  onInteractable: (interactable: WorldInteractable, position?: Vector3Like) => void;
  onOnkiObservation: (observation: OnkiObservation) => void;
  onOnkiSoundCue: (soundCue: OnkiSoundCue) => void;
  onVehicleAudioChange?: (state: VehicleEngineState) => void;
  onVehicleHorn?: () => void;
  onRevealReady: () => void;
  onToggleMagnifier: () => void;
  cutsceneOverlayVisible: boolean;
  activeDialogueId: string | null;
  activeDialogueVersion: number;
}
