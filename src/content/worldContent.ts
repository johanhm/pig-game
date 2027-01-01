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
    primaryColor: "#435d64",
    secondaryColor: "#34484b",
    animationClips: ["idle", "walk", "inspect", "react"],
  },
  {
    characterId: "jennie",
    modelKey: "jennie-lowpoly",
    scale: 1,
    primaryColor: "#bd8275",
    secondaryColor: "#a26459",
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
      title: "Leriga klövspår",
      text: "De leriga klövspåren svänger bort från röda lagården och fortsätter ned mot äppelkällaren.",
    },
    {
      id: "sol-snout-mark",
      title: "Trynmärke i äppelkladd",
      text: "Ett runt trynmärke med äppelkladd sitter precis vid källardörren. Önki har varit här med hela nosen först.",
    },
  ],
  kvallsviken: [
    {
      id: "kva-hoofprints",
      title: "Blöta klövspår",
      text: "Blöta klövspår halkar förbi dansladan och fortsätter i stället mot båthallen.",
    },
    {
      id: "kva-snout-mark",
      title: "Salt trynmärke",
      text: "Ett trynmärke på båthallsdörren luktar salt och sillspad. Det är inte dansgolvet som lockat mest i kväll.",
    },
  ],
  granbacka: [
    {
      id: "gra-hoofprints",
      title: "Ångfuktiga klövspår",
      text: "Fuktiga klövspår ligger kvar i mossan och pekar förbi vedskjulet mot bastulagården.",
    },
    {
      id: "gra-snout-mark",
      title: "Trynmärke i björkris",
      text: "Ett nersmort trynmärke i björkriset vid bastudörren avslöjar en gris som tagit spakvällen på stort allvar.",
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
        label: "Dassdörren",
        prompt: config.buttonLabel,
        description: "Tillbaka till mysteriet så fort det bara går.",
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
  label: "Önki",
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
          "En rosa skymt stack fram bakom halmen, nosade på ett äpple och smet ned mot källaren innan någon hann reagera.",
        lines: [
          {
            speaker: "Spaning",
            text: "Något rosa flimrar bakom halmen och ett äpple får en snabb nosstöt.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Önki är inte bara nära. Hon utforskar gården som om allt redan tillhör henne.",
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
      title: "Äppelkällarens vinnare",
      notebookText:
        "Önki gjorde hela äppelkällaren till en privat buffé och tittade upp med ett uttryck som sa att det var du som kom sent.",
      lines: [
        {
          speaker: "Avslöjande",
          text: "Önki vecklar ut sig ur skuggan med mungipan full av äppelseger.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Äppelkällaren var inte ett gömställe. Det var en kuraterad grisfest.",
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
  label: "Önki",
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
        title: "Silhuett över bryggplankor",
        notebookText:
          "En pigg silhuett smet förbi båthallen med saltstänk efter sig och försvann bakom rep och plankor.",
        lines: [
          {
            speaker: "Spaning",
            text: "En kompakt grissilhuett skar förbi båthallen innan vinden hann blinka.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Önki rör sig som om bryggplankorna är en privat flyktväg med sillbonus.",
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
      title: "Båthallens smyggris",
      notebookText:
        "Önki gled fram mellan flytvästar och rep som om hela båthallen var byggd för en elegant sillkupp.",
      lines: [
        {
          speaker: "Avslöjande",
          text: "Önki glider fram mellan flytvästar med exakt den pondus man får av att ha hittat sill och skugga samtidigt.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Detta är inte en panikgömma. Det är bryggsmyg på professionell nivå.",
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
  label: "Önki",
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
        title: "Nöjt nöff i ångan",
        notebookText:
          "Något varmt och rosa rörde sig vid bastun, nosade på björkriset och gled tillbaka in bland träden med storslagen belåtenhet.",
        lines: [
          {
            speaker: "Spaning",
            text: "Ångan delar sig och en rosa rygg syns under ett hjärtslag vid bastun.",
            tone: "system",
          },
          {
            speaker: "Anteckning",
            text: "Önki ser ut att behandla Granbacka som spa, skafferi och privat klubb i ett.",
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
      title: "Bastuns smyggris",
      notebookText:
        "Önki reste sig ur ångan med basturo och ett uttryck som sa att det var fullt rimligt att boka hela kvällen i hemlighet.",
      lines: [
        {
          speaker: "Avslöjande",
          text: "Önki lyfter blicken ur ångan som en självbelåten spagäst som just fått in temperaturen perfekt.",
          tone: "system",
        },
        {
          speaker: "Anteckning",
          text: "Bastulagården blev ett tempel för bekväm grisgenialitet.",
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
  label: "Saltstänkig Volvo",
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
  label: "Skogsgrön Volvo",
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
  title: "Önkis landsväg",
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
      label: "Solgläntan",
      description: "Den varma gården med äppelkällare och prassliga spår.",
      farmCaseId: "solglantan",
      sceneId: caseSceneIds.solglantan.farm,
      position: { x: 0, y: 0, z: -7 },
      locked: false,
    },
    {
      id: "dest-kvallsviken",
      label: "Kvällsviken",
      description: "Bryggor, sillburkar och en misstänkt nöjd gris.",
      farmCaseId: "kvallsviken",
      sceneId: caseSceneIds.kvallsviken.farm,
      position: { x: -8, y: 0, z: 5 },
      locked: true,
    },
    {
      id: "dest-granbacka",
      label: "Granbacka",
      description: "Bastuånga, grantoppar och ett skamlöst avslappnat nöff.",
      farmCaseId: "granbacka",
      sceneId: caseSceneIds.granbacka.farm,
      position: { x: 8, y: 0, z: 5 },
      locked: false,
    },
    {
      id: "dest-tulpanfarmen",
      label: "Tulpanfarmen",
      description: "Ett stort fält med tulpaner i alla möjliga färger.",
      sceneId: "tulpanfarmen-farm",
      position: { x: 7.2, y: 0, z: -8.2 },
      locked: false,
    },
  ],
};

const solglantanFarmLevel: WorldLevelConfig = {
  sceneId: "solglantan-farm",
  title: "Solgläntan i 3D",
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
  objective: "Utforska gården, hitta dolda ledtrådar och lista ut var Önki gömmer sig.",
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
    "sol-blue-bag": "Något prasslar i vinden bakom gården.",
    "sol-apple": "Någon har slarvat med ett äpple nära den svala delen av gården.",
    "sol-straw": "Den prydligt räfsade halmen kanske säger mer än vad den tror.",
    "sol-hoofprints": "Leriga klövspår glänser svagt i marken.",
    "sol-snout-mark": "Någon har tryckt nosen mot en kall dörryta.",
  },
  npcActors: [
    createNpcActor(
      "marta",
      "Märta Mjölk",
      "Mjolkdrottning",
      { x: -7, y: 0, z: 4 },
      "sol-marta",
      "#d56a46",
      "#fff0d0",
    ),
    createNpcActor(
      "rune",
      "Rune Räfsa",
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
      prompt: "Gå genom grinden",
      description: "Tillbaka till spelvärlden när du vill byta gård.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "sol-entry",
      sceneId: "solglantan-farm",
    }),
    createVehicleInteractable({
      id: "sol-vehicle-volvo",
      label: "Volvo 240",
      description:
        "En röd Volvo 240 står där som om den väntat hela dagen på att få hosta igång och leka grusvägsrally.",
      position: solglantanVolvo.position,
      navigationNodeId: "sol-volvo",
      sceneId: "solglantan-farm",
      caseId: "solglantan",
      radius: 2.25,
    }),
    {
      id: "sol-clue-bag",
      label: "Prasslig påse",
      prompt: "Undersök den prassliga påsen",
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
      label: "Halvtuggat äpple",
      prompt: "Undersök äppelresterna",
      description: "Något rosa verkar ha varit här alldeles nyss.",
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
      prompt: "Kolla den misstänkt ordnade halmen",
      description: "För välstädad för att kallas grisbesökt.",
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
      label: "Leriga klövspår",
      prompt: "Granska de leriga klövspåren",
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
      label: "Trynmärke vid källaren",
      prompt: "Granska trynmärket vid källardörren",
      description: "Ett kladdigt nosavtryck sitter på den svala dörren.",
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
      label: "Märta Mjölk",
      prompt: "Prata med Märta",
      description: "Hon verkar ha hört mer än hon låtsas om.",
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
      label: "Rune Räfsa",
      prompt: "Prata med Rune",
      description: "Han bryr sig alldeles för mycket om halmens ordning.",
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
      description: "Fika avslöjar mer än folk tror.",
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
      label: "Röda lagården",
      prompt: "Undersök röda lagården",
      description: "Praktisk, stor och förvånansvärt prydlig.",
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
      prompt: "Undersök redskapsboden",
      description: "Lite för mycket damm och för lite grisenergi.",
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
      label: "Äppelkällaren",
      prompt: "Gå till äppelkällaren",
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
      prompt: "Undersök regnskjulet",
      description: "Mest ett platt tak och dolda missförstånd.",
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
  title: "Kvällsviken i 3D",
  subtitle: "Bryggor, sillspår och vind",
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
  objective: "Utforska Kvällsviken, följ fiskdoften och lista ut var Önki har tagit skydd.",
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
    "kva-sill": "Det luktar sill på fel sida om bryggan.",
    "kva-salt": "Saltstänk brukar inte hamna på den dörren av sig självt.",
    "kva-dance": "Ett alltför rent dansgolv kan vara ett alibi i sig.",
    "kva-hoofprints": "Blöta klövspår blänker på plankorna.",
    "kva-snout-mark": "Ett runt märke sitter på en salt dörryta.",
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
      prompt: "Gå genom grinden",
      description: "Lämna Kvällsviken och åka tillbaka till spelvärlden.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "kva-entry",
      sceneId: "kvallsviken-farm",
    }),
    createVehicleInteractable({
      id: "kva-vehicle-volvo",
      label: "Saltstänkig Volvo",
      description:
        "En kustnött Volvo står parkerad ovanför bryggorna och ser ut att bli lycklig av lite grus, lite ratt och alldeles för mycket gas.",
      position: kvallsvikenVolvo.position,
      navigationNodeId: "kva-volvo",
      sceneId: "kvallsviken-farm",
      caseId: "kvallsviken",
      radius: 2.25,
    }),
    {
      id: "kva-clue-sill",
      label: "Sillburken",
      prompt: "Undersök sillburken",
      description: "Lite för diskret placerad för att vara oskyldig.",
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
      label: "Saltstänk",
      prompt: "Undersök saltstänken",
      description: "Nytt salt på fel plats ser alltid lite skyldig ut.",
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
      prompt: "Kolla det misstänkt rena dansgolvet",
      description: "För välputsat för att ha hyst en gris i kväll.",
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
      label: "Blöta klövspår",
      prompt: "Granska de blöta klövspåren",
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
      label: "Salt trynmärke",
      prompt: "Granska trynmärket på båthallen",
      description: "En salt ring med två tydliga nospunkter sitter på dörren.",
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
      description: "Hon luktar rök, fisk och tillförlitlighet.",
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
      description: "Dansgolvet är hans stolthet och dagens alibi.",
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
      prompt: "Undersök dansladan",
      description: "Nybonat och misstänkt fritt från kluvna klövar.",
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
      label: "Båthallen",
      prompt: "Gå till båthallen",
      description: "Salt, rep och för mycket lugn för att vara oskyldigt.",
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
      label: "Nätskjulet",
      prompt: "Undersök nätskjulet",
      description: "Ett trådigt trassel med misstänkt lite grisglädje.",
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
      label: "Tångkällaren",
      prompt: "Undersök tångkällaren",
      description: "Svalt, mörkt och för mycket hav på ett och samma ställe.",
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
  subtitle: "Skog, bastu och ett mycket nöjt nöff",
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
  objective: "Utforska Granbacka, läs av ånga, ved och skogsspår innan Önki hittar mer avkoppling.",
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
    "gra-steam": "Fukt sparar sig sällan på kall mark.",
    "gra-birch": "Någon har gnagt på björkris med stor närvaro.",
    "gra-lantern": "En varm lykta utan ägare vill bli upptäckt.",
    "gra-hoofprints": "Fuktiga klövspår sitter kvar i mossan.",
    "gra-snout-mark": "Björkriset bjuder på ett runt nosavtryck.",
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
      prompt: "Gå genom grinden",
      description: "Tillbaka till spelvärlden genom grantoppsgrinden.",
      position: { x: 0, y: 0, z: 13.1 },
      navigationNodeId: "gra-entry",
      sceneId: "granbacka-farm",
    }),
    createVehicleInteractable({
      id: "gra-vehicle-volvo",
      label: "Skogsgrön Volvo",
      description:
        "En skogsgrön Volvo 240 står varm i själen och lite kall i lacken, redo att förvandla Granbacka till svensk grusvägsfantasi.",
      position: granbackaVolvo.position,
      navigationNodeId: "gra-volvo",
      sceneId: "granbacka-farm",
      caseId: "granbacka",
      radius: 2.25,
    }),
    {
      id: "gra-clue-steam",
      label: "Ångspåret",
      prompt: "Undersök ångspåret",
      description: "Några fuktiga avtryck som inte borde vara där.",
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
      label: "Björkriset",
      prompt: "Undersök björkriset",
      description: "Någon har smakat på det med full övertygelse.",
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
      description: "En lykta brinner sällan för sig själv.",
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
      label: "Ångfuktiga klövspår",
      prompt: "Granska de ångfuktiga klövspåren",
      description: "Fuktiga avtryck ligger kvar i mossan trots kvällskylan.",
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
      label: "Trynmärke i björkris",
      prompt: "Granska trynmärket vid bastun",
      description: "Björkriset är tillplattat av ett mycket bestämt trynne.",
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
      description: "Hon vakar över varenda pust ånga.",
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
      description: "Foderförvaltning är hans konstform.",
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
      description: "Hon tänder ljus där mysterier vill synas.",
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
      prompt: "Undersök foderboden",
      description: "Dammig, stadig och för ordnad för dagens grisenergi.",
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
      label: "Bastulagården",
      prompt: "Gå till bastulagården",
      description: "Varm, dov och lite för harmonisk för att vara tom.",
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
      prompt: "Undersök vedskjulet",
      description: "Praktiskt, torrt och helt utan semesterkänsla.",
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
      label: "Höloftet",
      prompt: "Undersök höloftet",
      description: "Luftigt och lite för högtidligt för en avkopplad gris.",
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
  subtitle: "Ett hav av tulpaner och noll drama för en stund",
  kind: "farm",
  soundtrack: "tulpanfarmen",
  spawnPosition: { x: 0, y: 0, z: 8.5 },
  bounds: {
    minX: -14,
    maxX: 14,
    minZ: -12,
    maxZ: 12,
  },
  objective: "Strosa runt i tulpanfältet, njut av färgerna och ta en paus från all grisutredning.",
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
      prompt: "Gå genom grinden",
      description: "Lämna Tulpanfarmen och res tillbaka till spelvärlden.",
      position: { x: 0, y: 0, z: 11.2 },
      navigationNodeId: "tulip-entry",
      sceneId: "tulpanfarmen-farm",
      radius: 2.1,
    }),
    createTeaserWorldInteractable({
      id: "tulip-fountain-fun",
      label: "Önskefontänen",
      prompt: "Kasta ett mynt i fontanen",
      description:
        "Vattnet glittrar, tulpanerna speglar sig och ett litet nöffeko låter som om hela parken applåderar.",
      position: { x: 0, y: 0, z: -1.4 },
      navigationNodeId: "tulip-mid",
      sceneId: "tulpanfarmen-farm",
      radius: 1.8,
    }),
    createTeaserWorldInteractable({
      id: "tulip-bench-fun",
      label: "Fotobänken",
      prompt: "Satt dig på fotobänken",
      description:
        "Du får den klassiska vykortsvyn: huset framför dig, tulpanfälten runtomkring och precis lagom mycket Amsterdamfantasi.",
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
        "En enorm Sommarskugga tornar upp sig bland tulpanerna, svart som natten med gula ögon, vita morrhår och vita ögonfransar. Den kan inte prata tillbaka.",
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
    title: "Spelvärlden",
    subtitle: "Tre gårdar, ett försvunnet nöff",
    kind: "overworld",
    soundtrack: "overworld",
    spawnPosition: worldRoute.startingPosition,
    navigationNodes: overworldNodes,
    bounds: worldRoute.bounds,
    objective: "Res mellan gårdarna och läs upp nästa plats när Önki hittas.",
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
        "Solgläntan",
        "Res till Solgläntan",
        "Starta den första gården.",
        { x: 0, y: 0, z: -7 },
        "ow-sol",
        "solglantan",
      ),
      createTravelInteractable(
        "ow-travel-kva",
        "Kvällsviken",
        "Res till Kvällsviken",
        "En kustgård med bryggor, sill och mycket vind.",
        { x: -8, y: 0, z: 5 },
        "ow-kva",
        "kvallsviken",
      ),
      createTravelInteractable(
        "ow-travel-gra",
        "Granbacka",
        "Res till Granbacka",
        "Skog, ved och en bastu som luktar grislyx.",
        { x: 8, y: 0, z: 5 },
        "ow-gra",
        "granbacka",
      ),
      createSceneTravelInteractable({
        id: "ow-travel-tulpanfarmen",
        label: "Tulpanfarmen",
        prompt: "Besök Tulpanfarmen",
        description:
          "Ett stort fält med tulpaner i massor av färger. Bara tulpaner, så långt ögat ser.",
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
    objective: "Ta dig snabbt till dassdörren och återta värdigheten.",
    doorPosition: { x: 0, y: 0, z: -3 },
    doorNodeId: "sol-toilet-door",
    buttonLabel: "Ryck upp dassdörren",
  }),
  createToiletScene({
    sceneId: "kvallsviken-toilet",
    title: "Bryggdasset",
    subtitle: "Blåst, plankor och panik",
    farmCaseId: "kvallsviken",
    spawnPosition: { x: 1, y: 0, z: 5 },
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 7 },
    sunPosition: { x: -3, y: 7, z: 1 },
    objective: "Håll kursen till bryggdasset och försök se oberörd ut på väg tillbaka.",
    doorPosition: { x: -1, y: 0, z: -3 },
    doorNodeId: "kva-toilet-door",
    buttonLabel: "Spring till bryggdasset",
  }),
  createToiletScene({
    sceneId: "granbacka-toilet",
    title: "Grantoppsdasset",
    subtitle: "Kyla, skog och väldigt dålig tajming",
    farmCaseId: "granbacka",
    spawnPosition: { x: 0, y: 0, z: 5 },
    bounds: { minX: -7, maxX: 7, minZ: -6, maxZ: 7 },
    sunPosition: { x: 2, y: 7, z: -1 },
    objective: "Ta dig till dasset innan skogens lugn blir alltför ironiskt.",
    doorPosition: { x: 0, y: 0, z: -3 },
    doorNodeId: "gra-toilet-door",
    buttonLabel: "Rusa mot dasset",
  }),
  createRevealScene({
    sceneId: "solglantan-reveal",
    title: "Önki hittad",
    subtitle: "Äppelkällaren är avslöjad",
    farmCaseId: "solglantan",
    objective: "Se avslöjande-sekvensen och fånga Önkis stora oink-ögonblick.",
    sunPosition: { x: 2, y: 6, z: -4 },
    cameraStart: { x: 3.8, y: 3.1, z: 0.9 },
    cameraEnd: { x: 1.45, y: 2.35, z: -3.45 },
    focusStart: { x: -0.2, y: 0.9, z: -5.95 },
    focusEnd: { x: 0.42, y: 1.02, z: -4.98 },
    overlayTitle: "Önki är hittad i äppelkällaren",
    overlayText:
      "Kameran glider förbi äppellådorna medan Önki nosar, vrider sig fram och landar i ett självbelåtet dubbeloink.",
    soundTriggerProgress: 0.68,
    onkiActor: solglantanOnkiActor,
  }),
  createRevealScene({
    sceneId: "kvallsviken-reveal",
    title: "Önki i båthallen",
    subtitle: "Sillyx i kustmörkret",
    farmCaseId: "kvallsviken",
    objective: "Se avslöjande-sekvensen när Önki hittas mellan flytvästar och sillvibbar.",
    sunPosition: { x: -2, y: 6, z: -4 },
    cameraStart: { x: 3.2, y: 2.95, z: 0.55 },
    cameraEnd: { x: -1.1, y: 2.2, z: -3.95 },
    focusStart: { x: -0.95, y: 0.86, z: -5.55 },
    focusEnd: { x: 0.08, y: 1.04, z: -4.72 },
    overlayTitle: "Önki är hittad i båthallen",
    overlayText:
      "Rep, flytvästar och salt luft ramar in en pigg liten smyggris som glider fram, halkar till och återtar all värdighet direkt.",
    soundTriggerProgress: 0.62,
    onkiActor: kvallsvikenOnkiActor,
  }),
  createRevealScene({
    sceneId: "granbacka-reveal",
    title: "Önki i bastulagården",
    subtitle: "Björkris, ånga och full frid",
    farmCaseId: "granbacka",
    objective: "Se avslöjande-sekvensen när Önki hittas mitt i sin bastudröm.",
    sunPosition: { x: 1, y: 6, z: -4 },
    cameraStart: { x: -2.9, y: 3.05, z: 0.72 },
    cameraEnd: { x: 0.92, y: 2.28, z: -3.82 },
    focusStart: { x: -0.22, y: 0.92, z: -5.65 },
    focusEnd: { x: 0.88, y: 1.08, z: -4.74 },
    overlayTitle: "Önki är hittad i bastulagården",
    overlayText:
      "Ångan ligger tung, björkriset får en sista nosning och Önki vänder sig om med det där självbelåtna leendet som bara en bastunöjd gris kan ha.",
    soundTriggerProgress: 0.66,
    onkiActor: granbackaOnkiActor,
  }),
];
