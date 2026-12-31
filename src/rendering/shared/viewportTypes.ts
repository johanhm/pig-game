import type { ReactNode } from "react";
import type { RocketFlight } from "../../domain/rocket/flight";
import type { AnimalPopulationPlan } from "../../domain/world/animals";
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

export interface WorldViewportProps {
  worldView: OpenWorldRenderView;
  assets: readonly AssetManifestEntry[];
  animalPlan: AnimalPopulationPlan | null;
  rocketFlight?: RocketFlight | null;
  rocketHud?: ReactNode;
  onAnimalPopulation?: (count: number, walking: number) => void;
  controlsPaused: boolean;
  onUserGesture?: () => void;
  onFootstep?: (surface: "grass" | "gravel") => void;
  worldVehicle: WorldVehiclePose | null;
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
