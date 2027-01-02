import type { PetCompanion } from "./petCompanion";
import type { CarEngineProfile } from "./engineProfile";
import type {
  DetectiveProgress,
  DetectiveStageId,
  DeductionIssue,
  DeductionSubmission,
} from "./detectiveState";
export type DialogueVoiceId = "johan" | "jennie" | "hamna" | "henny";
export type PlayerCharacterId = DialogueVoiceId | "stella" | "ture";
export type PlayerOutfit = "work" | "indoor" | "kitchen" | "pajamas" | "spa";
export type WardrobeMode = "auto" | PlayerOutfit;
export type PlayerAvatarStyle = "human" | "hen" | "unicorn" | "trex";
export type Screen = "landing" | "overworld" | "farm" | "toilet" | "reveal" | "finale";
export type SceneId =
  | "overworld"
  | "solglantan-farm"
  | "solglantan-toilet"
  | "solglantan-reveal"
  | "kvallsviken-farm"
  | "kvallsviken-toilet"
  | "kvallsviken-reveal"
  | "granbacka-farm"
  | "granbacka-toilet"
  | "granbacka-reveal"
  | "tulpanfarmen-farm";
export type SoundtrackMood =
  | "landing"
  | "overworld"
  | "farm"
  | "solglantan"
  | "kvallsviken"
  | "granbacka"
  | "tulpanfarmen"
  | "toilet"
  | "reveal"
  | "finale";
export type WorldInteractionType =
  | "clue"
  | "track"
  | "npc"
  | "hideout"
  | "vehicle"
  | "rocket"
  | "airplane"
  | "travel"
  | "teaser"
  | "finishToilet";
export type CameraMode = "follow" | "cutscene";
export type TrackType = "hoof" | "snout";
export type TrackSurface = "ground" | "wall";
export type OnkiBehaviorState = "idle" | "sniff" | "wander" | "peek" | "startled" | "hide";
export type OnkiSoundCue = "pig-rustle" | "pig-reveal";
export type OnkiAppearance = "solid" | "blur" | "silhouette";

export interface Vector3Like {
  x: number;
  y: number;
  z: number;
}

export interface DialogueLine {
  speaker: string;
  text: string;
  tone: "npc" | "player" | "system";
}

export interface DialogueFollowUpOption {
  id: string;
  label: string;
  characterQuestions: Record<DialogueVoiceId, string>;
  npcLines: string[];
}

export interface NpcDialogueEnhancement {
  portraitImage: string;
  followUpTopics: DialogueFollowUpOption[];
}

export interface OnkiObservation {
  id: string;
  title: string;
  notebookText: string;
  lines: DialogueLine[];
}

export interface PlayerCharacter {
  id: PlayerCharacterId;
  dialogueVoiceId: DialogueVoiceId;
  avatarStyle: PlayerAvatarStyle;
  label: string;
  name: string;
  title: string;
  intro: string;
  portrait: string[];
  sprite: string[];
  accent: string;
  finaleLine: string;
}

export interface PlayerAvatarConfig {
  characterId: PlayerCharacterId;
  modelKey: string;
  outfit?: PlayerOutfit;
  scale: number;
  primaryColor: string;
  secondaryColor: string;
  animationClips: Array<"idle" | "walk" | "inspect" | "react">;
}

export interface Clue {
  id: string;
  title: string;
  text: string;
}

export interface NPCDialogue {
  id: string;
  name: string;
  role: string;
  introLines: string[];
  characterReplies: Record<DialogueVoiceId, string>;
  repeatLine: string;
  repeatReplies: Record<DialogueVoiceId, string>;
  revealClueIds: string[];
}

export interface HideoutOption {
  id: string;
  label: string;
  blurb: string;
  successResponse: string;
  errorResponse: string;
  ascii: string[];
}

export interface ToiletMinigameConfig {
  title: string;
  intro: string;
  buttonLabel: string;
  successText: string;
  failureText: string;
  targetTaps: number;
  seconds: number;
}

export interface FarmCase {
  id: string;
  name: string;
  tagline: string;
  intro: string;
  mapPosition: {
    x: number;
    y: number;
  };
  gradient: string;
  clues: Clue[];
  npcs: NPCDialogue[];
  hideouts: HideoutOption[];
  correctHideoutId: string;
  successText: string;
  toiletConfig: ToiletMinigameConfig;
  defaultSceneId?: SceneId;
}

export interface NavigationNode {
  id: string;
  position: Vector3Like;
  links: string[];
  label?: string;
}

export interface NavigationPath {
  nodeIds: string[];
  distance: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CameraProfile {
  mode: CameraMode;
  distance: number;
  height: number;
  tilt: number;
  lerp: number;
  targetOffset?: Vector3Like;
}

export interface WorldInteractable {
  id: string;
  label: string;
  prompt: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  radius: number;
  interactionType: WorldInteractionType;
  sceneId: SceneId;
  caseId?: string;
  clueId?: string;
  trackType?: TrackType;
  trackSurface?: TrackSurface;
  requiresMagnifier?: boolean;
  npcId?: string;
  hideoutId?: string;
  destinationSceneId?: SceneId;
  locked?: boolean;
}

export interface NpcActorConfig {
  npcId: string;
  displayName: string;
  role: string;
  position: Vector3Like;
  navigationNodeId: string;
  bubbleOffsetY: number;
  primaryColor: string;
  secondaryColor: string;
  animationClips: Array<"idle" | "walk" | "inspect" | "react">;
}

export interface VehiclePhysicsConfig {
  maxForwardSpeed: number;
  maxReverseSpeed: number;
  acceleration: number;
  reverseAcceleration: number;
  brakePower: number;
  turnRate: number;
  drag: number;
  grip: number;
  handbrakeGrip: number;
  handbrakeDrag: number;
  driftTurnBoost: number;
  steerResponse: number;
}

export interface VehicleActorConfig {
  id: string;
  label: string;
  model: "volvo240" | "volvo-amazon" | "cadillac-eldorado" | "scania-v8";
  engineProfile?: CarEngineProfile;
  clearanceHeight?: number;
  position: Vector3Like;
  rotationY: number;
  interactableId: string;
  navigationNodeId: string;
  bodyColor: string;
  trimColor: string;
  seatOffset: Vector3Like;
  exitOffset: Vector3Like;
  physics: VehiclePhysicsConfig;
}

export interface VehicleEngineState {
  active: boolean;
  soundMode?: "toy-flight";
  gear?: number;
  rpm?: number;
  engineProfile?: CarEngineProfile;
  speedNormalized: number;
  throttleAmount: number;
  slipAmount: number;
  handbrake: boolean;
  reversing: boolean;
  brakeAmount: number;
}

export interface OnkiBehaviorBeat {
  state: OnkiBehaviorState;
  durationMs: number;
  position: Vector3Like;
  facing: number;
  visibility?: number;
  soundCue?: OnkiSoundCue;
}

export interface OnkiSightingConfig {
  id: string;
  triggerPosition: Vector3Like;
  triggerRadius: number;
  cooldownMs: number;
  appearance?: OnkiAppearance;
  observation: OnkiObservation;
  beats: OnkiBehaviorBeat[];
}

export interface OnkiRevealConfig {
  appearance?: OnkiAppearance;
  observation: OnkiObservation;
  beats: OnkiBehaviorBeat[];
}

export interface OnkiActorConfig {
  actorId: "onki";
  label: string;
  scale: number;
  sightings?: OnkiSightingConfig[];
  reveal?: OnkiRevealConfig;
}

export interface CutsceneConfig {
  id: string;
  durationMs: number;
  overlayTitle: string;
  overlayText: string;
  cameraStart: Vector3Like;
  cameraEnd: Vector3Like;
  focusStart: Vector3Like;
  focusEnd: Vector3Like;
  soundTrigger: "oink-reveal";
  soundTriggerProgress?: number;
}

export interface WorldRouteDestination {
  id: string;
  label: string;
  description: string;
  farmCaseId?: string;
  sceneId: SceneId;
  position: Vector3Like;
  locked: boolean;
}

export interface WorldRoute {
  sceneId: "overworld";
  title: string;
  startNodeId: string;
  startingPosition: Vector3Like;
  navigationNodes: NavigationNode[];
  destinations: WorldRouteDestination[];
  bounds: WorldBounds;
}

export interface WorldLevelConfig {
  sceneId: SceneId;
  title: string;
  subtitle: string;
  kind: "overworld" | "farm" | "toilet" | "reveal";
  soundtrack: SoundtrackMood;
  farmCaseId?: string;
  spawnPosition: Vector3Like;
  navigationNodes: NavigationNode[];
  interactables: WorldInteractable[];
  npcActors: NpcActorConfig[];
  vehicleActors?: VehicleActorConfig[];
  bounds: WorldBounds;
  camera: CameraProfile;
  ambientIntensity: number;
  sunIntensity: number;
  sunPosition: Vector3Like;
  clueHints?: Record<string, string>;
  cutscene?: CutsceneConfig;
  onkiActor?: OnkiActorConfig;
  objective: string;
}

export interface GameStats {
  wrongGuesses: number;
  toiletTrips: number;
}

export type WorldRegionId = "solglantan" | "kvallsviken" | "granbacka" | "tulpanfarmen";
export interface RocketParking {
  readonly position: Vector3Like;
  readonly exitPosition: Vector3Like;
  readonly yaw: number;
}
export interface AirplaneParking {
  readonly position: Vector3Like;
  readonly exitPosition: Vector3Like;
  readonly yaw: number;
}
export type RoadFleetId = "ow-volvo" | "ow-volvo-amazon" | "ow-cadillac-eldorado" | "ow-scania-v8";
export interface WorldVehiclePose {
  vehicleId?: RoadFleetId;
  position: Vector3Like;
  rotationY: number;
  occupied: boolean;
}

export interface SaveData {
  version: 2 | 3;
  /** Optional, backward-compatible identity of this playthrough. */
  gameIdentity?: string | null;
  worldPosition?: Vector3Like;
  worldVehicle?: WorldVehiclePose | null;
  worldVehicles?: Partial<Record<RoadFleetId, WorldVehiclePose>>;
  worldRocket?: RocketParking;
  worldAirplane?: AirplaneParking;
  detective?: DetectiveProgress;
  pendingStoryStageId?: DetectiveStageId | null;
  selectedCharacterId: PlayerCharacterId | null;
  wardrobeMode?: WardrobeMode;
  petCompanion?: PetCompanion;
  unlockedCaseIds: string[];
  solvedCaseIds: string[];
  cluesByCase: Record<string, string[]>;
  talkedToByCase: Record<string, string[]>;
  observedOnkiMomentsByCase: Record<string, string[]>;
  discoveredInteractablesByScene: Record<string, string[]>;
  playerPositionsByScene: Record<string, Vector3Like>;
  seenCutsceneIds: string[];
  checkpoint: {
    screen: Screen | "landing";
    currentCaseId: string | null;
    activeSceneId: SceneId | null;
  };
  /** Optional for existing v2 saves. Missing legacy toilet state resumes the farm. */
  pendingToilet?: { caseId: string; hideoutId: string } | null;
  stats: GameStats;
  audioEnabled: boolean;
  magnifierEnabled: boolean;
}

export interface GameState {
  gameIdentity: string | null;
  worldPosition: Vector3Like;
  worldRegionId: WorldRegionId | null;
  worldVehicle: WorldVehiclePose | null;
  worldVehicles?: Partial<Record<RoadFleetId, WorldVehiclePose>>;
  worldRocket?: RocketParking;
  worldAirplane?: AirplaneParking;
  detective: DetectiveProgress;
  deductionIssues: readonly DeductionIssue[];
  pendingStoryStageId: DetectiveStageId | null;
  screen: Screen;
  activeSceneId: SceneId | null;
  selectedCharacterId: PlayerCharacterId | null;
  wardrobeMode: WardrobeMode;
  petCompanion?: PetCompanion;
  currentCaseId: string | null;
  unlockedCaseIds: string[];
  solvedCaseIds: string[];
  cluesByCase: Record<string, string[]>;
  talkedToByCase: Record<string, string[]>;
  observedOnkiMomentsByCase: Record<string, string[]>;
  discoveredInteractablesByScene: Record<string, string[]>;
  playerPositionsByScene: Record<string, Vector3Like>;
  seenCutsceneIds: string[];
  lastDialogue: {
    caseId: string | null;
    npcId: string;
    lines: DialogueLine[];
  } | null;
  pendingToilet: {
    caseId: string;
    hideoutId: string;
  } | null;
  recentSolvedCaseId: string | null;
  stats: GameStats;
  audioEnabled: boolean;
  magnifierEnabled: boolean;
}

export type GameAction =
  | { type: "startGame"; characterId: PlayerCharacterId; gameIdentity?: string }
  | { type: "restartGame" }
  | { type: "inspectEvidence"; sceneId: SceneId; targetId: string; interactableId: string }
  | { type: "openInterview"; sceneId: SceneId; npcId: string; interactableId: string }
  | { type: "interviewEvidence"; sceneId: SceneId; npcId: string; interviewId: string }
  | { type: "submitDeduction"; submission: DeductionSubmission }
  | { type: "dismissStoryReveal" }
  | { type: "moveInWorld"; position: Vector3Like; vehicle?: WorldVehiclePose }
  | { type: "parkRocket"; parking: RocketParking }
  | { type: "parkAirplane"; parking: AirplaneParking }
  | {
      type: "showSystemDialogue";
      sceneId: SceneId;
      dialogueId: string;
      lines: DialogueLine[];
    }
  | {
      type: "recordOnkiObservation";
      caseId: string;
      observationId: string;
      lines: DialogueLine[];
    }
  | { type: "finishToiletSequence" }
  | { type: "completeRevealCutscene"; cutsceneId: string }
  | { type: "setWardrobeMode"; mode: WardrobeMode }
  | { type: "setPetCompanion"; pet?: PetCompanion }
  | { type: "toggleAudio" }
  | { type: "toggleMagnifier" };

export type SoundEffect =
  | "click"
  | "success"
  | "error"
  | "talk"
  | "travel"
  | "engine"
  | "horn"
  | "shadowRustle"
  | "pigRustle"
  | "pigReveal"
  | "clueFound"
  | "trackFound";
