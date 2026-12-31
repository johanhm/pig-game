import type {
  Clue,
  NavigationNode,
  NpcActorConfig,
  OnkiActorConfig,
  PlayerAvatarConfig,
  SceneId,
  Vector3Like,
  VehicleActorConfig,
  WorldInteractable,
  WorldLevelConfig,
  WorldRoute,
} from "../domain/model";

type FarmCaseId = "solglantan" | "kvallsviken" | "granbacka";
type CaseSceneSet = {
  farm: SceneId;
  toilet: SceneId;
  reveal: SceneId;
};

const caseSceneIds: Record<FarmCaseId, CaseSceneSet> = {
  solglantan: {
    farm: "solglantan-farm",
    toilet: "solglantan-toilet",
    reveal: "solglantan-reveal",
  },
  kvallsviken: {
    farm: "kvallsviken-farm",
    toilet: "kvallsviken-toilet",
    reveal: "kvallsviken-reveal",
  },
  granbacka: {
    farm: "granbacka-farm",
    toilet: "granbacka-toilet",
    reveal: "granbacka-reveal",
  },
};

export function getCaseSceneIds(caseId: string | null): CaseSceneSet | null {
  if (!caseId) {
    return null;
  }

  return caseSceneIds[caseId as FarmCaseId] ?? null;
}

export const playerAvatarConfigs: PlayerAvatarConfig[] = [
  {
    characterId: "johan",
    modelKey: "johan-lowpoly",
    scale: 1,
    primaryColor: "#b85c38",
    secondaryColor: "#304d60",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "jennie",
    modelKey: "jennie-lowpoly",
    scale: 1,
    primaryColor: "#587da8",
    secondaryColor: "#d8c4b5",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "hamna",
    modelKey: "hamna-lowpoly",
    scale: 1.08,
    primaryColor: "#5c7dff",
    secondaryColor: "#f3d46b",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "henny",
    modelKey: "henny-lowpoly",
    scale: 0.9,
    primaryColor: "#cc8b2f",
    secondaryColor: "#fff3dc",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "stella",
    modelKey: "stella-lowpoly",
    scale: 1.04,
    primaryColor: "#f4f1ff",
    secondaryColor: "#ff83b7",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "ture",
    modelKey: "ture-lowpoly",
    scale: 1.08,
    primaryColor: "#6f9644",
    secondaryColor: "#f3d977",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
];

export const extraTrackCluesByCase: Record<FarmCaseId, Clue[]> = {
  solglantan: [
    {
      id: "sol-hoofprints",
      title: "Leriga klovspar",
      text: "De leriga klovsparen svanger bort fran roda lagarden och fortsatter ned mot appelkallaren.",
    },
    {
      id: "sol-snout-mark",
      title: "Trynmarke i appelkladd",
      text: "Ett runt trynmarke med appelkladd sitter precis vid kallardorren. Onki har varit har med hela nosen forst.",
    },
  ],
  kvallsviken: [
    {
      id: "kva-hoofprints",
      title: "Blota klovspar",
      text: "Blota klovspar halkar forbi dansladan och fortsatter i stallet mot bathallen.",
    },
    {
      id: "kva-snout-mark",
      title: "Salt trynmarke",
      text: "Ett trynmarke pa bathallsdorren luktar salt och sillspad. Det ar inte dansgolvet som lockat mest i kvall.",
    },
  ],
  granbacka: [
    {
      id: "gra-hoofprints",
      title: "Angfuktiga klovspar",
      text: "Fuktiga klovspar ligger kvar i mossan och pekar forbi vedskjulet mot bastulagarden.",
    },
    {
      id: "gra-snout-mark",
      title: "Trynmarke i bjorkris",
      text: "Ett nersmort trynmarke i bjorkriset vid bastudorren avslorar en gris som tagit spa-kvallen pa stort allvar.",
    },
  ],
};

function createNpcActor(
  npcId: string,
  displayName: string,
  role: string,
  position: Vector3Like,
  navigationNodeId: string,
  primaryColor: string,
  secondaryColor: string,
): NpcActorConfig {
  return {
    npcId,
    displayName,
    role,
    position,
    navigationNodeId,
    bubbleOffsetY: 2.5,
    primaryColor,
    secondaryColor,
    animationClips: ["idle", "walk", "inspect", "react"],
  };
}

function createTravelInteractable(
  id: string,
  label: string,
  prompt: string,
  description: string,
  position: Vector3Like,
  navigationNodeId: string,
  caseId: FarmCaseId,
  locked = false,
): WorldInteractable {
  return {
    id,
    label,
    prompt,
    description,
    position,
    navigationNodeId,
    radius: 1.5,
    interactionType: "travel",
    sceneId: "overworld",
    destinationSceneId: caseSceneIds[caseId].farm,
    caseId,
    locked,
  };
}

function createSceneTravelInteractable(config: {
  id: string;
  label: string;
  prompt: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  destinationSceneId: SceneId;
  radius?: number;
}) {
  return {
    id: config.id,
    label: config.label,
    prompt: config.prompt,
    description: config.description,
    position: config.position,
    navigationNodeId: config.navigationNodeId,
    radius: config.radius ?? 2,
    interactionType: "travel",
    sceneId: "overworld",
    destinationSceneId: config.destinationSceneId,
  } satisfies WorldInteractable;
}

function createReturnGateInteractable(config: {
  id: string;
  label: string;
  prompt: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  sceneId: SceneId;
  radius?: number;
}) {
  return {
    id: config.id,
    label: config.label,
    prompt: config.prompt,
    description: config.description,
    position: config.position,
    navigationNodeId: config.navigationNodeId,
    radius: config.radius ?? 1.9,
    interactionType: "travel",
    sceneId: config.sceneId,
    destinationSceneId: "overworld",
  } satisfies WorldInteractable;
}

function createTeaserWorldInteractable(config: {
  id: string;
  label: string;
  prompt: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  sceneId: SceneId;
  radius?: number;
}) {
  return {
    id: config.id,
    label: config.label,
    prompt: config.prompt,
    description: config.description,
    position: config.position,
    navigationNodeId: config.navigationNodeId,
    radius: config.radius ?? 1.6,
    interactionType: "teaser",
    sceneId: config.sceneId,
  } satisfies WorldInteractable;
}

function createTrackInteractable(config: {
  id: string;
  label: string;
  prompt: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  sceneId: SceneId;
  caseId: FarmCaseId;
  clueId: string;
  trackType: "hoof" | "snout";
  trackSurface: "ground" | "wall";
  radius?: number;
}) {
  return {
    id: config.id,
    label: config.label,
    prompt: config.prompt,
    description: config.description,
    position: config.position,
    navigationNodeId: config.navigationNodeId,
    radius: config.radius ?? 1.25,
    interactionType: "track",
    sceneId: config.sceneId,
    caseId: config.caseId,
    clueId: config.clueId,
    trackType: config.trackType,
    trackSurface: config.trackSurface,
    requiresMagnifier: true,
  } satisfies WorldInteractable;
}

function createVehicleInteractable(config: {
  id: string;
  label: string;
  description: string;
  position: Vector3Like;
  navigationNodeId: string;
  sceneId: SceneId;
  caseId: FarmCaseId;
  radius?: number;
}) {
  return {
    id: config.id,
    label: config.label,
    prompt: "Hoppa in i Volvon",
    description: config.description,
    position: config.position,
    navigationNodeId: config.navigationNodeId,
    radius: config.radius ?? 2.1,
    interactionType: "vehicle",
    sceneId: config.sceneId,
    caseId: config.caseId,
  } satisfies WorldInteractable;
}

function createToiletScene(config: {
  sceneId: SceneId;
  title: string;
  subtitle: string;
  farmCaseId: FarmCaseId;
  spawnPosition: Vector3Like;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  sunPosition: Vector3Like;
  objective: string;
  doorPosition: Vector3Like;
  doorNodeId: string;
  buttonLabel: string;
}) {
  const startNodeId = `${config.farmCaseId}-toilet-start`;
  const midNodeId = `${config.farmCaseId}-toilet-mid`;

  return {
    sceneId: config.sceneId,
    title: config.title,
    subtitle: config.subtitle,
    kind: "toilet",
    soundtrack: "toilet",
    farmCaseId: config.farmCaseId,
    spawnPosition: config.spawnPosition,
    bounds: config.bounds,
    objective: config.objective,
    ambientIntensity: 0.82,
    sunIntensity: 1.08,
    sunPosition: config.sunPosition,
    camera: {
      mode: "follow",
      distance: 8,
      height: 7,
      tilt: 0.88,
      lerp: 0.1,
    },
    navigationNodes: [
      { id: startNodeId, position: config.spawnPosition, links: [midNodeId] },
      {
        id: midNodeId,
        position: {
          x: (config.spawnPosition.x + config.doorPosition.x) / 2,
          y: 0,
          z: (config.spawnPosition.z + config.doorPosition.z) / 2,
        },
        links: [startNodeId, config.doorNodeId],
      },
      { id: config.doorNodeId, position: config.doorPosition, links: [midNodeId] },
    ],
    npcActors: [],
    interactables: [
      {
        id: `${config.farmCaseId}-toilet-door`,
        label: "Dassdorren",
        prompt: config.buttonLabel,
        description: "Tillbaka till mysteriet sa fort det bara gar.",
        position: config.doorPosition,
        navigationNodeId: config.doorNodeId,
        radius: 1.6,
        interactionType: "finishToilet",
        sceneId: config.sceneId,
        caseId: config.farmCaseId,
      },
    ],
  } satisfies WorldLevelConfig;
}

function createRevealScene(config: {
  sceneId: SceneId;
  title: string;
  subtitle: string;
  farmCaseId: FarmCaseId;
  objective: string;
  sunPosition: Vector3Like;
  cameraStart: Vector3Like;
  cameraEnd: Vector3Like;
  focusStart: Vector3Like;
  focusEnd: Vector3Like;
  overlayTitle: string;
  overlayText: string;
  soundTriggerProgress?: number;
  onkiActor: OnkiActorConfig;
}) {
  return {
    sceneId: config.sceneId,
    title: config.title,
    subtitle: config.subtitle,
    kind: "reveal",
    soundtrack: "reveal",
    farmCaseId: config.farmCaseId,
    spawnPosition: { x: 0, y: 0, z: 2 },
    bounds: {
      minX: -6,
      maxX: 6,
      minZ: -8,
      maxZ: 4,
    },
    objective: config.objective,
    ambientIntensity: 0.62,
    sunIntensity: 0.92,
    sunPosition: config.sunPosition,
    camera: {
      mode: "cutscene",
      distance: 7.5,
      height: 5.5,
      tilt: 0.95,
      lerp: 0.06,
      targetOffset: { x: 0, y: 1.2, z: -2 },
    },
    navigationNodes: [
      {
        id: `${config.farmCaseId}-reveal-start`,
        position: { x: 0, y: 0, z: 2 },
        links: [],
      },
    ],
    npcActors: [],
    interactables: [],
    onkiActor: config.onkiActor,
    cutscene: {
      id: `${config.farmCaseId}-onki-reveal`,
      durationMs:
        config.onkiActor.reveal?.beats.reduce((total, beat) => total + beat.durationMs, 0) ?? 3400,
      overlayTitle: config.overlayTitle,
      overlayText: config.overlayText,
      cameraStart: config.cameraStart,
      cameraEnd: config.cameraEnd,
      focusStart: config.focusStart,
      focusEnd: config.focusEnd,
      soundTrigger: "oink-reveal",
      soundTriggerProgress: config.soundTriggerProgress ?? 0.62,
    },
  } satisfies WorldLevelConfig;
}

const solglantanOnkiActor = {
  actorId: "onki",
  label: "Onki",
  scale: 1,
  sightings: [
    {
      id: "sol-hay-sighting",
      triggerPosition: { x: -1.8, y: 0, z: -4.1 },
      triggerRadius: 4.4,
      cooldownMs: 14000,
      appearance: "blur",
      observation: {
        id: "sol-hay-sighting",
        title: "Rosa skymt vid halmen",
        notebookText:
          "En rosa skymt stack fram bakom halmen, nosade pa ett apple och smet ned mot kallaren innan nagon hann reagera.",
        lines: [
          {
            speaker: "Spaning",
            text: "Nagot rosa flimrar bakom halmen och ett apple far en snabb nosstot.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Onki ar inte bara nara. Den provar garden som om allt redan tillhor den.",
            tone: "system",
          },
        ],
      },
      beats: [
        {
          state: "peek",
          durationMs: 650,
          position: { x: -2.2, y: 0, z: -4.9 },
          facing: 0.55,
          visibility: 0.28,
        },
        {
          state: "sniff",
          durationMs: 900,
          position: { x: -1.2, y: 0, z: -4.7 },
          facing: 0.15,
          visibility: 0.84,
          soundCue: "pig-rustle",
        },
        {
          state: "startled",
          durationMs: 520,
          position: { x: -0.45, y: 0, z: -5.2 },
          facing: -0.1,
          visibility: 0.92,
        },
        {
          state: "hide",
          durationMs: 760,
          position: { x: 0.7, y: 0, z: -7.6 },
          facing: -0.55,
          visibility: 0.06,
        },
      ],
    },
  ],
  reveal: {
    appearance: "solid",
    observation: {
      id: "sol-cellar-reveal",
      title: "Appelkallarens vinnare",
      notebookText:
        "Onki gjorde hela appelkallaren till privat buffe och tittade upp med ett uttryck som sa att det var du som kom sent.",
      lines: [
        {
          speaker: "Reveal",
          text: "Onki vecklar ut sig ur skuggan med mungipan full av appleseger.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Appelkallaren var inte ett gomstalle. Det var en kuraterad grisfest.",
          tone: "system",
        },
      ],
    },
    beats: [
      {
        state: "hide",
        durationMs: 560,
        position: { x: -1.0, y: 0, z: -6.3 },
        facing: 0.5,
        visibility: 0.08,
      },
      {
        state: "peek",
        durationMs: 840,
        position: { x: -0.4, y: 0, z: -5.9 },
        facing: 0.35,
        visibility: 0.78,
      },
      {
        state: "sniff",
        durationMs: 920,
        position: { x: 0.12, y: 0, z: -5.45 },
        facing: 0.12,
        visibility: 1,
        soundCue: "pig-rustle",
      },
      {
        state: "wander",
        durationMs: 1120,
        position: { x: 0.62, y: 0, z: -4.85 },
        facing: -0.16,
        visibility: 1,
      },
      {
        state: "idle",
        durationMs: 900,
        position: { x: 0.46, y: 0, z: -4.95 },
        facing: -0.22,
        visibility: 1,
      },
    ],
  },
} satisfies OnkiActorConfig;

const kvallsvikenOnkiActor = {
  actorId: "onki",
  label: "Onki",
  scale: 1,
  sightings: [
    {
      id: "kva-dock-sighting",
      triggerPosition: { x: -4.8, y: 0, z: -4.6 },
      triggerRadius: 4.8,
      cooldownMs: 14500,
      appearance: "silhouette",
      observation: {
        id: "kva-dock-sighting",
        title: "Silhuett over bryggplankor",
        notebookText:
          "En pigg silhuett smet forbi bathallen med saltstank efter sig och forsvann bakom rep och plankor.",
        lines: [
          {
            speaker: "Spaning",
            text: "En kompakt gris-silhuett skar forbi bathallen innan vinden hann blinka.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Onki ror sig som om bryggplankorna ar en privat flyktvag med sillbonus.",
            tone: "system",
          },
        ],
      },
      beats: [
        {
          state: "peek",
          durationMs: 520,
          position: { x: -6.7, y: 0, z: -6.7 },
          facing: -0.1,
          visibility: 0.32,
        },
        {
          state: "wander",
          durationMs: 920,
          position: { x: -5.2, y: 0, z: -6.45 },
          facing: 0.22,
          visibility: 0.8,
          soundCue: "pig-rustle",
        },
        {
          state: "startled",
          durationMs: 520,
          position: { x: -4.55, y: 0, z: -7.15 },
          facing: 0.55,
          visibility: 0.86,
        },
        {
          state: "hide",
          durationMs: 760,
          position: { x: -7.95, y: 0, z: -8.5 },
          facing: 0.8,
          visibility: 0.05,
        },
      ],
    },
  ],
  reveal: {
    appearance: "solid",
    observation: {
      id: "kva-boat-reveal",
      title: "Bathallens smyggris",
      notebookText:
        "Onki gled fram mellan flytvastar och rep som om hela bathallen var byggd for en elegant sillkupp.",
      lines: [
        {
          speaker: "Reveal",
          text: "Onki glider fram mellan flytvastar med exakt den pondus man far av att ha hittat sill och skugga samtidigt.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Detta ar inte panikgomme. Det ar bryggsmyg pa professionell niva.",
          tone: "system",
        },
      ],
    },
    beats: [
      {
        state: "hide",
        durationMs: 520,
        position: { x: -1.9, y: 0, z: -5.8 },
        facing: 0.2,
        visibility: 0.06,
      },
      {
        state: "peek",
        durationMs: 760,
        position: { x: -1.15, y: 0, z: -5.45 },
        facing: 0.42,
        visibility: 0.74,
      },
      {
        state: "wander",
        durationMs: 980,
        position: { x: -0.15, y: 0, z: -4.95 },
        facing: 0.12,
        visibility: 1,
        soundCue: "pig-rustle",
      },
      {
        state: "startled",
        durationMs: 640,
        position: { x: 0.55, y: 0, z: -4.7 },
        facing: -0.18,
        visibility: 1,
      },
      {
        state: "idle",
        durationMs: 1080,
        position: { x: 0.32, y: 0, z: -4.78 },
        facing: -0.34,
        visibility: 1,
      },
    ],
  },
} satisfies OnkiActorConfig;

const granbackaOnkiActor = {
  actorId: "onki",
  label: "Onki",
  scale: 1,
  sightings: [
    {
      id: "gra-bastu-sighting",
      triggerPosition: { x: 1.8, y: 0, z: -6.9 },
      triggerRadius: 4.6,
      cooldownMs: 15000,
      appearance: "solid",
      observation: {
        id: "gra-bastu-sighting",
        title: "Smugt noff i angan",
        notebookText:
          "Nagot varmt och rosa rorde sig vid bastun, nosade pa bjorkriset och gled tillbaka in bland traden med storslagen belatenhet.",
        lines: [
          {
            speaker: "Spaning",
            text: "Angan delar sig och en rosa rygg syns ett hjartslag vid bastun.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Onki ser ut att behandla Granbacka som spa, skafferi och privat klubb i ett.",
            tone: "system",
          },
        ],
      },
      beats: [
        {
          state: "idle",
          durationMs: 620,
          position: { x: 2.85, y: 0, z: -8.35 },
          facing: -0.5,
          visibility: 0.54,
        },
        {
          state: "sniff",
          durationMs: 880,
          position: { x: 2.3, y: 0, z: -8.0 },
          facing: -0.35,
          visibility: 0.92,
          soundCue: "pig-rustle",
        },
        {
          state: "startled",
          durationMs: 520,
          position: { x: 3.1, y: 0, z: -7.55 },
          facing: 0.05,
          visibility: 0.9,
        },
        {
          state: "hide",
          durationMs: 780,
          position: { x: 4.7, y: 0, z: -6.95 },
          facing: 0.28,
          visibility: 0.08,
        },
      ],
    },
  ],
  reveal: {
    appearance: "solid",
    observation: {
      id: "gra-bastu-reveal",
      title: "Bastuns smuggris",
      notebookText:
        "Onki reste sig ur angan med basturo och ett uttryck som sa att det var fullt rimligt att boka hela kvallen i hemlighet.",
      lines: [
        {
          speaker: "Reveal",
          text: "Onki lyfter blicken ur angan som en smug spa-gast som just fatt in temperaturen perfekt.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Bastulagarden blev ett tempel for bekvam grisgenialitet.",
          tone: "system",
        },
      ],
    },
    beats: [
      {
        state: "hide",
        durationMs: 480,
        position: { x: -0.5, y: 0, z: -5.95 },
        facing: 0.24,
        visibility: 0.06,
      },
      {
        state: "idle",
        durationMs: 820,
        position: { x: -0.1, y: 0, z: -5.45 },
        facing: 0.06,
        visibility: 0.88,
      },
      {
        state: "sniff",
        durationMs: 960,
        position: { x: 0.35, y: 0, z: -5.05 },
        facing: -0.08,
        visibility: 1,
        soundCue: "pig-rustle",
      },
      {
        state: "wander",
        durationMs: 860,
        position: { x: 0.84, y: 0, z: -4.76 },
        facing: -0.26,
        visibility: 1,
      },
      {
        state: "peek",
        durationMs: 620,
        position: { x: 0.94, y: 0, z: -4.7 },
        facing: -0.45,
        visibility: 1,
      },
      {
        state: "idle",
        durationMs: 760,
        position: { x: 0.9, y: 0, z: -4.72 },
        facing: -0.4,
        visibility: 1,
      },
    ],
  },
} satisfies OnkiActorConfig;

const solglantanVolvo = {
  id: "sol-volvo",
  label: "Volvo 240",
  model: "volvo240",
  position: { x: 4.4, y: 0, z: 7.2 },
  rotationY: Math.PI,
  interactableId: "sol-vehicle-volvo",
  navigationNodeId: "sol-volvo",
  bodyColor: "#8f2f2f",
  trimColor: "#d9d3c3",
  seatOffset: { x: 0, y: 0.9, z: 0.05 },
  exitOffset: { x: -1.55, y: 0, z: 0.35 },
  physics: {
    maxForwardSpeed: 11.5,
    maxReverseSpeed: 4.2,
    acceleration: 11,
    reverseAcceleration: 7.5,
    brakePower: 16.8,
    turnRate: 2.52,
    drag: 2.9,
    grip: 6.4,
    handbrakeGrip: 0.98,
    handbrakeDrag: 4.2,
    driftTurnBoost: 1.82,
    steerResponse: 9.4,
  },
} satisfies VehicleActorConfig;

const kvallsvikenVolvo = {
  id: "kva-volvo",
  label: "Saltstankig Volvo",
  model: "volvo240",
  position: { x: 3.8, y: 0, z: 7.1 },
  rotationY: 2.86,
  interactableId: "kva-vehicle-volvo",
  navigationNodeId: "kva-volvo",
  bodyColor: "#41708c",
  trimColor: "#d8d6c9",
  seatOffset: { x: 0, y: 0.9, z: 0.05 },
  exitOffset: { x: -1.55, y: 0, z: 0.35 },
  physics: {
    maxForwardSpeed: 10.8,
    maxReverseSpeed: 4,
    acceleration: 10.2,
    reverseAcceleration: 7,
    brakePower: 16.1,
    turnRate: 2.42,
    drag: 2.8,
    grip: 5.5,
    handbrakeGrip: 0.86,
    handbrakeDrag: 3.75,
    driftTurnBoost: 1.94,
    steerResponse: 9.1,
  },
} satisfies VehicleActorConfig;

const granbackaVolvo = {
  id: "gra-volvo",
  label: "Skogsgron Volvo",
  model: "volvo240",
  position: { x: 4.9, y: 0, z: 7.15 },
  rotationY: 3.05,
  interactableId: "gra-vehicle-volvo",
  navigationNodeId: "gra-volvo",
  bodyColor: "#486146",
  trimColor: "#d7d1c3",
  seatOffset: { x: 0, y: 0.9, z: 0.05 },
  exitOffset: { x: -1.55, y: 0, z: 0.35 },
  physics: {
    maxForwardSpeed: 10.9,
    maxReverseSpeed: 4,
    acceleration: 10.4,
    reverseAcceleration: 7.2,
    brakePower: 17.2,
    turnRate: 2.48,
    drag: 2.95,
    grip: 6.9,
    handbrakeGrip: 1.08,
    handbrakeDrag: 4.4,
    driftTurnBoost: 1.74,
    steerResponse: 9.35,
  },
} satisfies VehicleActorConfig;

const overworldNodes: NavigationNode[] = [
  { id: "ow-start", position: { x: 0, y: 0, z: 9 }, links: ["ow-mid"] },
  {
    id: "ow-mid",
    position: { x: 0, y: 0, z: 2 },
    links: ["ow-start", "ow-sol", "ow-kva", "ow-gra", "ow-tulip"],
  },
  { id: "ow-sol", position: { x: 0, y: 0, z: -7 }, links: ["ow-mid"] },
  { id: "ow-kva", position: { x: -8, y: 0, z: 5 }, links: ["ow-mid"] },
  { id: "ow-gra", position: { x: 8, y: 0, z: 5 }, links: ["ow-mid"] },
  { id: "ow-tulip", position: { x: 7.2, y: 0, z: -8.2 }, links: ["ow-mid"] },
];

export const worldRoute: WorldRoute = {
  sceneId: "overworld",
  title: "Onkis landsvag",
  startNodeId: "ow-start",
  startingPosition: { x: 0, y: 0, z: 9 },
  bounds: {
    minX: -12,
    maxX: 12,
    minZ: -12,
    maxZ: 12,
  },
  navigationNodes: overworldNodes,
  destinations: [
    {
      id: "dest-solglantan",
      label: "Solglantan",
      description: "Den varma garden med appelkallare och prassliga spar.",
      farmCaseId: "solglantan",
      sceneId: caseSceneIds.solglantan.farm,
      position: { x: 0, y: 0, z: -7 },
      locked: false,
    },
    {
      id: "dest-kvallsviken",
      label: "Kvallsviken",
      description: "Bryggor, sillburkar och en misstankt nojd gris.",
      farmCaseId: "kvallsviken",
      sceneId: caseSceneIds.kvallsviken.farm,
      position: { x: -8, y: 0, z: 5 },
      locked: true,
    },
    {
      id: "dest-granbacka",
      label: "Granbacka",
      description: "Bastuanga, grantoppar och ett skamlost avslappnat noff.",
      farmCaseId: "granbacka",
      sceneId: caseSceneIds.granbacka.farm,
      position: { x: 8, y: 0, z: 5 },
      locked: false,
    },
    {
      id: "dest-tulpanfarmen",
      label: "Tulpanfarmen",
      description: "Ett stort falt med tulpaner i alla mojliga farger.",
      sceneId: "tulpanfarmen-farm",
      position: { x: 7.2, y: 0, z: -8.2 },
      locked: false,
    },
  ],
};

const solglantanFarmLevel: WorldLevelConfig = {
  sceneId: "solglantan-farm",
  title: "Solglantan i 3D",
  subtitle: "Utforska, prata och dra slutsatser",
  kind: "farm",
  soundtrack: "solglantan",
  farmCaseId: "solglantan",
  spawnPosition: { x: 0, y: 0, z: 8 },
  bounds: {
    minX: -18,
    maxX: 18,
    minZ: -17,
    maxZ: 14,
  },
  objective: "Utforska garden, hitta dolda ledtradar och lista ut var Onki gommer sig.",
  ambientIntensity: 1,
  sunIntensity: 1.5,
  sunPosition: { x: 5, y: 8, z: 1 },
  onkiActor: solglantanOnkiActor,
  camera: {
    mode: "follow",
    distance: 10.2,
    height: 8.4,
    tilt: 0.9,
    lerp: 0.09,
  },
  navigationNodes: [
    { id: "sol-entry", position: { x: 0, y: 0, z: 8 }, links: ["sol-mid", "sol-volvo"] },
    {
      id: "sol-mid",
      position: { x: 0, y: 0, z: 2 },
      links: ["sol-entry", "sol-left", "sol-right", "sol-lower"],
    },
    { id: "sol-volvo", position: { x: 4.4, y: 0, z: 7.2 }, links: ["sol-entry", "sol-right"] },
    {
      id: "sol-left",
      position: { x: -6, y: 0, z: 2 },
      links: ["sol-mid", "sol-bag", "sol-rune", "sol-red-barn", "sol-marta"],
    },
    {
      id: "sol-right",
      position: { x: 6, y: 0, z: 2 },
      links: ["sol-mid", "sol-volvo", "sol-kim", "sol-apple", "sol-tool-shed"],
    },
    {
      id: "sol-lower",
      position: { x: 0, y: 0, z: -4 },
      links: ["sol-mid", "sol-straw", "sol-cellar", "sol-rain"],
    },
    { id: "sol-bag", position: { x: -9, y: 0, z: 0 }, links: ["sol-left"] },
    { id: "sol-rune", position: { x: -5, y: 0, z: -1 }, links: ["sol-left"] },
    { id: "sol-red-barn", position: { x: -9, y: 0, z: -8 }, links: ["sol-left"] },
    { id: "sol-kim", position: { x: 6, y: 0, z: 4 }, links: ["sol-right"] },
    { id: "sol-apple", position: { x: 8, y: 0, z: 0 }, links: ["sol-right"] },
    { id: "sol-tool-shed", position: { x: 7, y: 0, z: -6 }, links: ["sol-right"] },
    { id: "sol-straw", position: { x: -2, y: 0, z: -4 }, links: ["sol-lower"] },
    { id: "sol-cellar", position: { x: 1, y: 0, z: -9 }, links: ["sol-lower"] },
    { id: "sol-rain", position: { x: 10, y: 0, z: -8 }, links: ["sol-lower"] },
    { id: "sol-marta", position: { x: -7, y: 0, z: 4 }, links: ["sol-left"] },
  ],
  clueHints: {
    "sol-blue-bag": "Nagot prasslar i vinden bakom garden.",
    "sol-apple": "Nagon har slarvat med ett apple nara den svala delen av garden.",
    "sol-straw": "Den vackert rakade halmen kanske sager mer an vad den tror.",
    "sol-hoofprints": "Leriga klovspar glansar svagt i marken.",
    "sol-snout-mark": "Nagon har tryckt nosen mot en kall dorryta.",
  },
  npcActors: [
    createNpcActor(
      "marta",
      "Marta Mjolk",
      "Mjolkdrottning",
      { x: -7, y: 0, z: 4 },
      "sol-marta",
      "#d56a46",
      "#fff0d0",
    ),
    createNpcActor(
      "rune",
      "Rune Rafsa",
      "Halmkritiker",
      { x: -5, y: 0, z: -1 },
      "sol-rune",
      "#7f8f4e",
      "#efe0b0",
    ),
    createNpcActor(
      "kim",
      "Kim Kiosk",
      "Fikaforsaljare",
      { x: 6, y: 0, z: 4 },
      "sol-kim",
      "#4e6e8f",
      "#f4d08d",
    ),
  ],
  vehicleActors: [solglantanVolvo],
  interactables: [
    createReturnGateInteractable({
      id: "sol-return-gate",
      label: "Grinden",
      prompt: "Ga genom grinden",
      description: "Tillbaka till overworlden nar du vill byta gard.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "sol-entry",
      sceneId: "solglantan-farm",
    }),
    createVehicleInteractable({
      id: "sol-vehicle-volvo",
      label: "Volvo 240",
      description:
        "En rod Volvo 240 star dar som om den vantat hela dagen pa att fa hosta igang och leka grusvagsrally.",
      position: solglantanVolvo.position,
      navigationNodeId: "sol-volvo",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      radius: 2.25,
    }),
    {
      id: "sol-clue-bag",
      label: "Prasslig pase",
      prompt: "Undersok den prassliga pasen",
      description: "Lite dold bland staketet och vinden.",
      position: { x: -9, y: 0, z: 0 },
      navigationNodeId: "sol-bag",
      radius: 1.3,
      interactionType: "clue",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      clueId: "sol-blue-bag",
    },
    {
      id: "sol-clue-apple",
      label: "Halvtuggat apple",
      prompt: "Undersok appleresterna",
      description: "Nagot rosa verkar ha varit har alldeles nyss.",
      position: { x: 8, y: 0, z: 0 },
      navigationNodeId: "sol-apple",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      clueId: "sol-apple",
    },
    {
      id: "sol-clue-straw",
      label: "Perfekt halm",
      prompt: "Kolla den misstankt ordnade halmen",
      description: "For valstadad for att kallas grisbesokt.",
      position: { x: -2, y: 0, z: -4 },
      navigationNodeId: "sol-straw",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      clueId: "sol-straw",
    },
    createTrackInteractable({
      id: "sol-track-hoof",
      label: "Leriga klovspar",
      prompt: "Granska de leriga klovsparen",
      description: "Djupa avtryck i leran som ser nya ut.",
      position: { x: -2.2, y: 0, z: -4.4 },
      navigationNodeId: "sol-straw",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      clueId: "sol-hoofprints",
      trackType: "hoof",
      trackSurface: "ground",
    }),
    createTrackInteractable({
      id: "sol-track-snout",
      label: "Trynmarke vid kallaren",
      prompt: "Granska trynmarket vid kallardorren",
      description: "Ett kladdigt nosavtryck sitter pa den svala dorren.",
      position: { x: 1.25, y: 0.72, z: -8.1 },
      navigationNodeId: "sol-cellar",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      clueId: "sol-snout-mark",
      trackType: "snout",
      trackSurface: "wall",
      radius: 1.4,
    }),
    {
      id: "sol-npc-marta",
      label: "Marta Mjolk",
      prompt: "Prata med Marta",
      description: "Hon verkar ha hort mer an hon later pa.",
      position: { x: -7, y: 0, z: 4 },
      navigationNodeId: "sol-marta",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      npcId: "marta",
    },
    {
      id: "sol-npc-rune",
      label: "Rune Rafsa",
      prompt: "Prata med Rune",
      description: "Han bryr sig alldeles for mycket om halmens ordning.",
      position: { x: -5, y: 0, z: -1 },
      navigationNodeId: "sol-rune",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      npcId: "rune",
    },
    {
      id: "sol-npc-kim",
      label: "Kim Kiosk",
      prompt: "Prata med Kim",
      description: "Fika avslajar mer an folk tror.",
      position: { x: 6, y: 0, z: 4 },
      navigationNodeId: "sol-kim",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      npcId: "kim",
    },
    {
      id: "sol-hideout-red",
      label: "Roda lagarden",
      prompt: "Undersok roda lagarden",
      description: "Praktisk, stor och forvanansvart prydlig.",
      position: { x: -9, y: 0, z: -8 },
      navigationNodeId: "sol-red-barn",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      hideoutId: "sol-red-barn",
    },
    {
      id: "sol-hideout-tools",
      label: "Redskapsboden",
      prompt: "Undersok redskapsboden",
      description: "Lite for mycket damm och for lite grisenergi.",
      position: { x: 7, y: 0, z: -6 },
      navigationNodeId: "sol-tool-shed",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      hideoutId: "sol-tool-shed",
    },
    {
      id: "sol-hideout-cellar",
      label: "Appelkallaren",
      prompt: "Ga till appelkallaren",
      description: "Sval, jordig och precis lagom hemlig.",
      position: { x: 1, y: 0, z: -9 },
      navigationNodeId: "sol-cellar",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      hideoutId: "sol-cellar",
    },
    {
      id: "sol-hideout-rain",
      label: "Regnskjulet",
      prompt: "Undersok regnskjulet",
      description: "Mest ett platt tak och dolda missforstand.",
      position: { x: 10, y: 0, z: -8 },
      navigationNodeId: "sol-rain",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      hideoutId: "sol-rain-shelter",
    },
  ],
};

const kvallsvikenFarmLevel: WorldLevelConfig = {
  sceneId: "kvallsviken-farm",
  title: "Kvallsviken i 3D",
  subtitle: "Bryggor, sillspar och vind",
  kind: "farm",
  soundtrack: "kvallsviken",
  farmCaseId: "kvallsviken",
  spawnPosition: { x: 0, y: 0, z: 8 },
  bounds: {
    minX: -18,
    maxX: 18,
    minZ: -17,
    maxZ: 14,
  },
  objective: "Utforska Kvallsviken, las av fiskdoft och lista ut var Onki har tagit skydd.",
  ambientIntensity: 0.98,
  sunIntensity: 1.38,
  sunPosition: { x: -4, y: 9, z: 2 },
  onkiActor: kvallsvikenOnkiActor,
  camera: {
    mode: "follow",
    distance: 10.4,
    height: 8.5,
    tilt: 0.9,
    lerp: 0.09,
  },
  navigationNodes: [
    { id: "kva-entry", position: { x: 0, y: 0, z: 8 }, links: ["kva-mid", "kva-volvo"] },
    {
      id: "kva-mid",
      position: { x: 0, y: 0, z: 2 },
      links: ["kva-entry", "kva-left", "kva-right", "kva-lower"],
    },
    { id: "kva-volvo", position: { x: 3.8, y: 0, z: 7.1 }, links: ["kva-entry", "kva-right"] },
    {
      id: "kva-left",
      position: { x: -6, y: 0, z: 2 },
      links: ["kva-mid", "kva-berta", "kva-sill", "kva-boat"],
    },
    {
      id: "kva-right",
      position: { x: 6, y: 0, z: 2 },
      links: ["kva-mid", "kva-volvo", "kva-stig", "kva-dance", "kva-net", "kva-dance-barn"],
    },
    {
      id: "kva-lower",
      position: { x: 0, y: 0, z: -4 },
      links: ["kva-mid", "kva-lollo", "kva-salt", "kva-kelp"],
    },
    { id: "kva-berta", position: { x: -8, y: 0, z: 4 }, links: ["kva-left"] },
    { id: "kva-sill", position: { x: -9, y: 0, z: 0 }, links: ["kva-left"] },
    { id: "kva-boat", position: { x: -8, y: 0, z: -8 }, links: ["kva-left"] },
    { id: "kva-stig", position: { x: 8, y: 0, z: 4 }, links: ["kva-right"] },
    { id: "kva-dance", position: { x: 8, y: 0, z: 0 }, links: ["kva-right"] },
    { id: "kva-net", position: { x: 8, y: 0, z: -6 }, links: ["kva-right"] },
    { id: "kva-lollo", position: { x: -1, y: 0, z: -1 }, links: ["kva-lower"] },
    { id: "kva-salt", position: { x: -2, y: 0, z: -7 }, links: ["kva-lower"] },
    { id: "kva-kelp", position: { x: 2, y: 0, z: -9 }, links: ["kva-lower"] },
    { id: "kva-dance-barn", position: { x: 10, y: 0, z: -8 }, links: ["kva-right"] },
  ],
  clueHints: {
    "kva-sill": "Det luktar sill pa fel sida om bryggan.",
    "kva-salt": "Saltstank brukar inte hamna pa den doren av sig sjalvt.",
    "kva-dance": "Ett altfor rent dansgolv kan vara ett alibi i sig.",
    "kva-hoofprints": "Blota klovspar blanker pa plankorna.",
    "kva-snout-mark": "Ett runt marke sitter pa en salt dorryta.",
  },
  npcActors: [
    createNpcActor(
      "berta",
      "Berta Brygga",
      "Fiskrokare",
      { x: -8, y: 0, z: 4 },
      "kva-berta",
      "#4f7a96",
      "#f2d39e",
    ),
    createNpcActor(
      "stig",
      "Stig Staket",
      "Dansvard",
      { x: 8, y: 0, z: 4 },
      "kva-stig",
      "#c68a4e",
      "#f5edd2",
    ),
    createNpcActor(
      "lollo",
      "Lollo Lanterna",
      "Bryggvakt",
      { x: -1, y: 0, z: -1 },
      "kva-lollo",
      "#627a4a",
      "#f2d48a",
    ),
  ],
  vehicleActors: [kvallsvikenVolvo],
  interactables: [
    createReturnGateInteractable({
      id: "kva-return-gate",
      label: "Brygggrinden",
      prompt: "Ga genom grinden",
      description: "Lamna Kvallsviken och aka tillbaka till overworlden.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "kva-entry",
      sceneId: "kvallsviken-farm",
    }),
    createVehicleInteractable({
      id: "kva-vehicle-volvo",
      label: "Saltstankig Volvo",
      description:
        "En kustnott Volvo star parkerad ovanfor bryggorna och ser ut att bli lycklig av lite grus, lite ratt och alldeles for mycket gas.",
      position: kvallsvikenVolvo.position,
      navigationNodeId: "kva-volvo",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      radius: 2.25,
    }),
    {
      id: "kva-clue-sill",
      label: "Sillburken",
      prompt: "Undersok sillburken",
      description: "Lite for diskret placerad for att vara oskyldig.",
      position: { x: -9, y: 0, z: 0 },
      navigationNodeId: "kva-sill",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      clueId: "kva-sill",
    },
    {
      id: "kva-clue-salt",
      label: "Saltstank",
      prompt: "Undersok saltstanken",
      description: "Nytt salt pa fel plats ser alltid lite skyldig ut.",
      position: { x: -2, y: 0, z: -7 },
      navigationNodeId: "kva-salt",
      radius: 1.25,
      interactionType: "clue",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      clueId: "kva-salt",
    },
    {
      id: "kva-clue-dance",
      label: "Dansgolvet",
      prompt: "Kolla det misstankt rena dansgolvet",
      description: "For valputsat for att ha hyst en gris i kvall.",
      position: { x: 8, y: 0, z: 0 },
      navigationNodeId: "kva-dance",
      radius: 1.25,
      interactionType: "clue",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      clueId: "kva-dance",
    },
    createTrackInteractable({
      id: "kva-track-hoof",
      label: "Blota klovspar",
      prompt: "Granska de blota klovsparen",
      description: "Vatten och lera ligger kvar mellan bryggplankorna.",
      position: { x: 7.6, y: 0, z: -0.4 },
      navigationNodeId: "kva-dance",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      clueId: "kva-hoofprints",
      trackType: "hoof",
      trackSurface: "ground",
    }),
    createTrackInteractable({
      id: "kva-track-snout",
      label: "Salt trynmarke",
      prompt: "Granska trynmarket pa bathallen",
      description: "En salt ring med tva tydliga nospunkter sitter pa dorren.",
      position: { x: -7.45, y: 0.82, z: -7.1 },
      navigationNodeId: "kva-boat",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      clueId: "kva-snout-mark",
      trackType: "snout",
      trackSurface: "wall",
      radius: 1.4,
    }),
    {
      id: "kva-npc-berta",
      label: "Berta Brygga",
      prompt: "Prata med Berta",
      description: "Hon luktar rok, fisk och tillforlitlighet.",
      position: { x: -8, y: 0, z: 4 },
      navigationNodeId: "kva-berta",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      npcId: "berta",
    },
    {
      id: "kva-npc-stig",
      label: "Stig Staket",
      prompt: "Prata med Stig",
      description: "Dansgolvet ar hans stolthet och dagens alibi.",
      position: { x: 8, y: 0, z: 4 },
      navigationNodeId: "kva-stig",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      npcId: "stig",
    },
    {
      id: "kva-npc-lollo",
      label: "Lollo Lanterna",
      prompt: "Prata med Lollo",
      description: "Bryggvakten ser allt som reflekteras i vattnet.",
      position: { x: -1, y: 0, z: -1 },
      navigationNodeId: "kva-lollo",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      npcId: "lollo",
    },
    {
      id: "kva-hideout-dance",
      label: "Dansladan",
      prompt: "Undersok dansladan",
      description: "Nybonat och misstankt fritt fran kluvna klovar.",
      position: { x: 10, y: 0, z: -8 },
      navigationNodeId: "kva-dance-barn",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-dance-barn",
    },
    {
      id: "kva-hideout-boat",
      label: "Bathallen",
      prompt: "Ga till bathallen",
      description: "Salt, rep och for mycket lugn for att vara oskyldigt.",
      position: { x: -8, y: 0, z: -8 },
      navigationNodeId: "kva-boat",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-boat-hall",
    },
    {
      id: "kva-hideout-net",
      label: "Natskjulet",
      prompt: "Undersok natskjulet",
      description: "Ett tradigt trassel med misstankt lite grisgladje.",
      position: { x: 8, y: 0, z: -6 },
      navigationNodeId: "kva-net",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-net-shed",
    },
    {
      id: "kva-hideout-kelp",
      label: "Tangkallaren",
      prompt: "Undersok tangkallaren",
      description: "Svalt, morkt och for mycket hav pa ett och samma stalle.",
      position: { x: 2, y: 0, z: -9 },
      navigationNodeId: "kva-kelp",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      hideoutId: "kva-kelp-cellar",
    },
  ],
};

const granbackaFarmLevel: WorldLevelConfig = {
  sceneId: "granbacka-farm",
  title: "Granbacka i 3D",
  subtitle: "Skog, basta och ett mycket nojt noff",
  kind: "farm",
  soundtrack: "granbacka",
  farmCaseId: "granbacka",
  spawnPosition: { x: 0, y: 0, z: 8 },
  bounds: {
    minX: -18,
    maxX: 18,
    minZ: -17,
    maxZ: 14,
  },
  objective: "Utforska Granbacka, las av anga, ved och skogsspar innan Onki hittar mer avkoppling.",
  ambientIntensity: 0.92,
  sunIntensity: 1.28,
  sunPosition: { x: 3, y: 8, z: -1 },
  onkiActor: granbackaOnkiActor,
  camera: {
    mode: "follow",
    distance: 10.3,
    height: 8.5,
    tilt: 0.9,
    lerp: 0.09,
  },
  navigationNodes: [
    { id: "gra-entry", position: { x: 0, y: 0, z: 8 }, links: ["gra-mid", "gra-volvo"] },
    {
      id: "gra-mid",
      position: { x: 0, y: 0, z: 2 },
      links: ["gra-entry", "gra-left", "gra-right", "gra-lower"],
    },
    { id: "gra-volvo", position: { x: 4.9, y: 0, z: 7.15 }, links: ["gra-entry", "gra-right"] },
    {
      id: "gra-left",
      position: { x: -6, y: 0, z: 2 },
      links: ["gra-mid", "gra-ulla", "gra-steam", "gra-feed"],
    },
    {
      id: "gra-right",
      position: { x: 6, y: 0, z: 2 },
      links: ["gra-mid", "gra-volvo", "gra-per", "gra-birch", "gra-log"],
    },
    {
      id: "gra-lower",
      position: { x: 0, y: 0, z: -4 },
      links: ["gra-mid", "gra-signe", "gra-lantern", "gra-bastu", "gra-hay"],
    },
    { id: "gra-ulla", position: { x: -8, y: 0, z: 4 }, links: ["gra-left"] },
    { id: "gra-steam", position: { x: -9, y: 0, z: 0 }, links: ["gra-left"] },
    { id: "gra-feed", position: { x: -8, y: 0, z: -8 }, links: ["gra-left"] },
    { id: "gra-per", position: { x: 8, y: 0, z: 4 }, links: ["gra-right"] },
    { id: "gra-birch", position: { x: 8, y: 0, z: 0 }, links: ["gra-right"] },
    { id: "gra-log", position: { x: 8, y: 0, z: -6 }, links: ["gra-right"] },
    { id: "gra-signe", position: { x: -1, y: 0, z: -1 }, links: ["gra-lower"] },
    { id: "gra-lantern", position: { x: 0, y: 0, z: -7 }, links: ["gra-lower"] },
    { id: "gra-bastu", position: { x: 2, y: 0, z: -9 }, links: ["gra-lower"] },
    { id: "gra-hay", position: { x: 10, y: 0, z: -8 }, links: ["gra-lower"] },
  ],
  clueHints: {
    "gra-steam": "Fukt sparar sig sallan pa kall mark.",
    "gra-birch": "Nagon har gnagt pa bjorkris med stor narvaro.",
    "gra-lantern": "En varm lykta utan agare vill bli upptackt.",
    "gra-hoofprints": "Fuktiga klovspar sitter kvar i mossan.",
    "gra-snout-mark": "Bjorkriset bjuder pa ett runt nosavtryck.",
  },
  npcActors: [
    createNpcActor(
      "ulla",
      "Ulla Ugn",
      "Bastumastare",
      { x: -8, y: 0, z: 4 },
      "gra-ulla",
      "#8d6a44",
      "#f0ddb7",
    ),
    createNpcActor(
      "per",
      "Per Pall",
      "Foderforvaltare",
      { x: 8, y: 0, z: 4 },
      "gra-per",
      "#556c44",
      "#ead8ab",
    ),
    createNpcActor(
      "signe",
      "Signe Signal",
      "Lykttandare",
      { x: -1, y: 0, z: -1 },
      "gra-signe",
      "#ba7a49",
      "#f4d48a",
    ),
  ],
  vehicleActors: [granbackaVolvo],
  interactables: [
    createReturnGateInteractable({
      id: "gra-return-gate",
      label: "Skogsgrinden",
      prompt: "Ga genom grinden",
      description: "Tillbaka till overworlden genom grantoppsgrinden.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "gra-entry",
      sceneId: "granbacka-farm",
    }),
    createVehicleInteractable({
      id: "gra-vehicle-volvo",
      label: "Skogsgron Volvo",
      description:
        "En skogsgron Volvo 240 star varm i sjalen och lite kall i lacken, redo att forvandla Granbacka till svensk grusvagsfantasi.",
      position: granbackaVolvo.position,
      navigationNodeId: "gra-volvo",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      radius: 2.25,
    }),
    {
      id: "gra-clue-steam",
      label: "Angsparet",
      prompt: "Undersok angsparet",
      description: "Nagra fuktiga avtryck som inte borde vara dar.",
      position: { x: -9, y: 0, z: 0 },
      navigationNodeId: "gra-steam",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      clueId: "gra-steam",
    },
    {
      id: "gra-clue-birch",
      label: "Bjorkriset",
      prompt: "Undersok bjorkriset",
      description: "Nagon har smakat pa det med full overtygelse.",
      position: { x: 8, y: 0, z: 0 },
      navigationNodeId: "gra-birch",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      clueId: "gra-birch",
    },
    {
      id: "gra-clue-lantern",
      label: "Varma lyktan",
      prompt: "Kolla den varma lyktan",
      description: "En lykta brinner sallan for sig sjalv.",
      position: { x: 0, y: 0, z: -7 },
      navigationNodeId: "gra-lantern",
      radius: 1.2,
      interactionType: "clue",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      clueId: "gra-lantern",
    },
    createTrackInteractable({
      id: "gra-track-hoof",
      label: "Angfuktiga klovspar",
      prompt: "Granska de angfuktiga klovsparen",
      description: "Fuktiga avtryck ligger kvar i mossan trots kvallskylan.",
      position: { x: 0.1, y: 0, z: -7.3 },
      navigationNodeId: "gra-lantern",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      clueId: "gra-hoofprints",
      trackType: "hoof",
      trackSurface: "ground",
    }),
    createTrackInteractable({
      id: "gra-track-snout",
      label: "Trynmarke i bjorkris",
      prompt: "Granska trynmarket vid bastun",
      description: "Bjorkriset ar tillplattat av ett mycket bestamt trynne.",
      position: { x: 2.05, y: 0.86, z: -8.2 },
      navigationNodeId: "gra-bastu",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      clueId: "gra-snout-mark",
      trackType: "snout",
      trackSurface: "wall",
      radius: 1.4,
    }),
    {
      id: "gra-npc-ulla",
      label: "Ulla Ugn",
      prompt: "Prata med Ulla",
      description: "Hon vakar over varenda pust anga.",
      position: { x: -8, y: 0, z: 4 },
      navigationNodeId: "gra-ulla",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      npcId: "ulla",
    },
    {
      id: "gra-npc-per",
      label: "Per Pall",
      prompt: "Prata med Per",
      description: "Foderforvaltning ar hans konstform.",
      position: { x: 8, y: 0, z: 4 },
      navigationNodeId: "gra-per",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      npcId: "per",
    },
    {
      id: "gra-npc-signe",
      label: "Signe Signal",
      prompt: "Prata med Signe",
      description: "Hon tandar ljus dar mysterier vill synas.",
      position: { x: -1, y: 0, z: -1 },
      navigationNodeId: "gra-signe",
      radius: 1.5,
      interactionType: "npc",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      npcId: "signe",
    },
    {
      id: "gra-hideout-feed",
      label: "Foderboden",
      prompt: "Undersok foderboden",
      description: "Dammig, stadig och for ordnad for dagens grisenergi.",
      position: { x: -8, y: 0, z: -8 },
      navigationNodeId: "gra-feed",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      hideoutId: "gra-feed-barn",
    },
    {
      id: "gra-hideout-bastu",
      label: "Bastulagarden",
      prompt: "Ga till bastulagarden",
      description: "Varm, dov och lite for harmonisk for att vara tom.",
      position: { x: 2, y: 0, z: -9 },
      navigationNodeId: "gra-bastu",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      hideoutId: "gra-bastu-barn",
    },
    {
      id: "gra-hideout-log",
      label: "Vedskjulet",
      prompt: "Undersok vedskjulet",
      description: "Praktiskt, torrt och helt utan semesterkansla.",
      position: { x: 8, y: 0, z: -6 },
      navigationNodeId: "gra-log",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      hideoutId: "gra-log-stack",
    },
    {
      id: "gra-hideout-hay",
      label: "Holoftet",
      prompt: "Undersok holoftet",
      description: "Luftigt och lite for hogtidligt for en avkopplad gris.",
      position: { x: 10, y: 0, z: -8 },
      navigationNodeId: "gra-hay",
      radius: 1.7,
      interactionType: "hideout",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      hideoutId: "gra-hay-loft",
    },
  ],
};

const tulpanfarmenFarmLevel: WorldLevelConfig = {
  sceneId: "tulpanfarmen-farm",
  title: "Tulpanfarmen",
  subtitle: "Ett hav av tulpaner och noll drama for en stund",
  kind: "farm",
  soundtrack: "tulpanfarmen",
  spawnPosition: { x: 0, y: 0, z: 8.5 },
  bounds: {
    minX: -14,
    maxX: 14,
    minZ: -12,
    maxZ: 12,
  },
  objective: "Strosa runt i tulpanfaltet, njut av fargerna och ta en paus fran all grisutredning.",
  ambientIntensity: 1.02,
  sunIntensity: 1.46,
  sunPosition: { x: 4, y: 8, z: 2 },
  camera: {
    mode: "follow",
    distance: 9.4,
    height: 7.2,
    tilt: 0.86,
    lerp: 0.08,
    targetOffset: { x: 0, y: 0.9, z: -8.2 },
  },
  navigationNodes: [
    { id: "tulip-entry", position: { x: 0, y: 0, z: 8.5 }, links: ["tulip-mid"] },
    {
      id: "tulip-mid",
      position: { x: 0, y: 0, z: 2.6 },
      links: ["tulip-entry", "tulip-left", "tulip-right", "tulip-lower"],
    },
    {
      id: "tulip-left",
      position: { x: -7.2, y: 0, z: 1.8 },
      links: ["tulip-mid", "tulip-far-left"],
    },
    {
      id: "tulip-right",
      position: { x: 7.2, y: 0, z: 1.8 },
      links: ["tulip-mid", "tulip-far-right"],
    },
    {
      id: "tulip-lower",
      position: { x: 0, y: 0, z: -4.6 },
      links: ["tulip-mid", "tulip-lower-left", "tulip-lower-right"],
    },
    { id: "tulip-far-left", position: { x: -10.8, y: 0, z: -4.8 }, links: ["tulip-left"] },
    { id: "tulip-far-right", position: { x: 10.8, y: 0, z: -4.8 }, links: ["tulip-right"] },
    { id: "tulip-lower-left", position: { x: -5.8, y: 0, z: -8.8 }, links: ["tulip-lower"] },
    { id: "tulip-lower-right", position: { x: 5.8, y: 0, z: -8.8 }, links: ["tulip-lower"] },
  ],
  npcActors: [],
  interactables: [
    createReturnGateInteractable({
      id: "tulip-return-gate",
      label: "Parkgrinden",
      prompt: "Ga genom grinden",
      description: "Lamna Tulpanfarmen och res tillbaka till overworlden.",
      position: { x: 0, y: 0, z: 11.2 },
      navigationNodeId: "tulip-entry",
      sceneId: "tulpanfarmen-farm",
      radius: 2.1,
    }),
    createTeaserWorldInteractable({
      id: "tulip-fountain-fun",
      label: "Onskefontanen",
      prompt: "Kasta ett mynt i fontanen",
      description:
        "Vattnet glittrar, tulpanerna speglar sig och ett litet noffeko later som om hela parken appladerar.",
      position: { x: 0, y: 0, z: -1.4 },
      navigationNodeId: "tulip-mid",
      sceneId: "tulpanfarmen-farm",
      radius: 1.8,
    }),
    createTeaserWorldInteractable({
      id: "tulip-bench-fun",
      label: "Fotobanken",
      prompt: "Satt dig pa fotobanken",
      description:
        "Du far den klassiska vykortsvyn: huset framfor dig, tulpanfalten runtomkring och precis lagom mycket Amsterdamfantasi.",
      position: { x: 0, y: 0, z: 6.8 },
      navigationNodeId: "tulip-entry",
      sceneId: "tulpanfarmen-farm",
      radius: 1.7,
    }),
    createTeaserWorldInteractable({
      id: "tulip-sommarskuggan-fun",
      label: "Sommarskuggan",
      prompt: "Prata med Sommarskuggan",
      description:
        "En enorm Sommarskugga tornar upp sig bland tulpanerna, svart som natten med gula ogon, vita morrhar och vita ogonfransar. Den kan inte prata tillbaka.",
      position: { x: -4.9, y: 0, z: -7.4 },
      navigationNodeId: "tulip-lower-left",
      sceneId: "tulpanfarmen-farm",
      radius: 2.2,
    }),
  ],
};

export const worldLevels: WorldLevelConfig[] = [
  {
    sceneId: "overworld",
    title: "Overworld",
    subtitle: "Tre gardar, ett forsvunnet noff",
    kind: "overworld",
    soundtrack: "overworld",
    spawnPosition: worldRoute.startingPosition,
    navigationNodes: overworldNodes,
    bounds: worldRoute.bounds,
    objective: "Res mellan gardarna och las upp nasta plats nar Onki hittas.",
    ambientIntensity: 0.9,
    sunIntensity: 1.4,
    sunPosition: { x: 6, y: 10, z: 2 },
    camera: {
      mode: "follow",
      distance: 10,
      height: 9,
      tilt: 0.85,
      lerp: 0.08,
    },
    npcActors: [],
    interactables: [
      createTravelInteractable(
        "ow-travel-sol",
        "Solglantan",
        "Res till Solglantan",
        "Starta den forsta garden.",
        { x: 0, y: 0, z: -7 },
        "ow-sol",
        "solglantan",
      ),
      createTravelInteractable(
        "ow-travel-kva",
        "Kvallsviken",
        "Res till Kvallsviken",
        "En kustgard med bryggor, sill och mycket vind.",
        { x: -8, y: 0, z: 5 },
        "ow-kva",
        "kvallsviken",
      ),
      createTravelInteractable(
        "ow-travel-gra",
        "Granbacka",
        "Res till Granbacka",
        "Skog, ved och en basta som luktar grislyx.",
        { x: 8, y: 0, z: 5 },
        "ow-gra",
        "granbacka",
      ),
      createSceneTravelInteractable({
        id: "ow-travel-tulpanfarmen",
        label: "Tulpanfarmen",
        prompt: "Besok Tulpanfarmen",
        description:
          "Ett stort falt med tulpaner i massor av farger. Bara tulpaner, sa langt ogat ser.",
        position: { x: 7.2, y: 0, z: -8.2 },
        navigationNodeId: "ow-tulip",
        destinationSceneId: "tulpanfarmen-farm",
        radius: 2.5,
      }),
    ],
  },
  solglantanFarmLevel,
  kvallsvikenFarmLevel,
  granbackaFarmLevel,
  tulpanfarmenFarmLevel,
  createToiletScene({
    sceneId: "solglantan-toilet",
    title: "Dasspanik",
    subtitle: "Bakom redskapsboden",
    farmCaseId: "solglantan",
    spawnPosition: { x: 0, y: 0, z: 5 },
    bounds: { minX: -6, maxX: 6, minZ: -6, maxZ: 7 },
    sunPosition: { x: 4, y: 7, z: 0 },
    objective: "Ta dig snabbt till dassdorren och aterta vardigheten.",
    doorPosition: { x: 0, y: 0, z: -3 },
    doorNodeId: "sol-toilet-door",
    buttonLabel: "Ryck upp dassdorren",
  }),
  createToiletScene({
    sceneId: "kvallsviken-toilet",
    title: "Bryggdasset",
    subtitle: "Blast, plankor och panik",
    farmCaseId: "kvallsviken",
    spawnPosition: { x: 1, y: 0, z: 5 },
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 7 },
    sunPosition: { x: -3, y: 7, z: 1 },
    objective: "Hall kursen till bryggdasset och forsok se oberord ut pa vag tillbaka.",
    doorPosition: { x: -1, y: 0, z: -3 },
    doorNodeId: "kva-toilet-door",
    buttonLabel: "Spring till bryggdasset",
  }),
  createToiletScene({
    sceneId: "granbacka-toilet",
    title: "Grantoppsdasset",
    subtitle: "Kyla, skog och mycket daligt timing",
    farmCaseId: "granbacka",
    spawnPosition: { x: 0, y: 0, z: 5 },
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 7 },
    sunPosition: { x: 2, y: 7, z: -1 },
    objective: "Ta dig till dasset innan skogens lugn blir alltfor ironiskt.",
    doorPosition: { x: 0, y: 0, z: -3 },
    doorNodeId: "gra-toilet-door",
    buttonLabel: "Rusa mot dasset",
  }),
  createRevealScene({
    sceneId: "solglantan-reveal",
    title: "Onki hittad",
    subtitle: "Appelkallaren ar avslöjad",
    farmCaseId: "solglantan",
    objective: "Se reveal-sekvensen och fanga Onkis stora oink-ogonblick.",
    sunPosition: { x: 2, y: 6, z: -4 },
    cameraStart: { x: 3.8, y: 3.1, z: 0.9 },
    cameraEnd: { x: 1.45, y: 2.35, z: -3.45 },
    focusStart: { x: -0.2, y: 0.9, z: -5.95 },
    focusEnd: { x: 0.42, y: 1.02, z: -4.98 },
    overlayTitle: "Onki ar hittad i appelkallaren",
    overlayText:
      "Kameran glider forbi appladorna medan Onki nosar, vrider sig fram och landar i ett sjalvbelatet dubbeloink.",
    soundTriggerProgress: 0.68,
    onkiActor: solglantanOnkiActor,
  }),
  createRevealScene({
    sceneId: "kvallsviken-reveal",
    title: "Onki i bathallen",
    subtitle: "Silllyx i kustmorkret",
    farmCaseId: "kvallsviken",
    objective: "Se reveal-sekvensen nar Onki hittas mellan flytvastar och sillvibbar.",
    sunPosition: { x: -2, y: 6, z: -4 },
    cameraStart: { x: 3.2, y: 2.95, z: 0.55 },
    cameraEnd: { x: -1.1, y: 2.2, z: -3.95 },
    focusStart: { x: -0.95, y: 0.86, z: -5.55 },
    focusEnd: { x: 0.08, y: 1.04, z: -4.72 },
    overlayTitle: "Onki ar hittad i bathallen",
    overlayText:
      "Rep, flytvastar och salt luft ramar in en pigg liten smyggris som glider fram, halkar till och atertar all vardighet direkt.",
    soundTriggerProgress: 0.62,
    onkiActor: kvallsvikenOnkiActor,
  }),
  createRevealScene({
    sceneId: "granbacka-reveal",
    title: "Onki i bastulagarden",
    subtitle: "Bjorkris, anga och full frid",
    farmCaseId: "granbacka",
    objective: "Se reveal-sekvensen nar Onki hittas mitt i sin bastudrom.",
    sunPosition: { x: 1, y: 6, z: -4 },
    cameraStart: { x: -2.9, y: 3.05, z: 0.72 },
    cameraEnd: { x: 0.92, y: 2.28, z: -3.82 },
    focusStart: { x: -0.22, y: 0.92, z: -5.65 },
    focusEnd: { x: 0.88, y: 1.08, z: -4.74 },
    overlayTitle: "Onki ar hittad i bastulagarden",
    overlayText:
      "Angan ligger tung, bjorkriset far en sista nosning och Onki vander sig om med det dar smuga leendet som bara en bastunojd gris kan ha.",
    soundTriggerProgress: 0.66,
    onkiActor: granbackaOnkiActor,
  }),
];
