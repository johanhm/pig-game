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
} from "../../domain/model";

export interface WorldViewportProps {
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
  onInteractable: (interactable: WorldInteractable) => void;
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
