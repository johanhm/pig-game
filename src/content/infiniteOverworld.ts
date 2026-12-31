import type {
  NavigationNode,
  Vector3Like,
  VehicleActorConfig,
  WorldBounds,
  WorldInteractable,
  WorldLevelConfig,
} from "../domain/model";

const overworldCellSize = 26;
const overworldFarmRadius = 4;
const overworldNavigationRadius = 5;
const overworldOriginStoryRadius = 1;

export const infiniteOverworldBounds: WorldBounds = {
  minX: -500_000,
  maxX: 500_000,
  minZ: -500_000,
  maxZ: 500_000,
};

const overworldVolvoInteractableId = "ow-vehicle-volvo";
const overworldVolvoNodeId = "ow-volvo";

const overworldVolvo: VehicleActorConfig = {
  id: "ow-volvo",
  label: "Landsvags-Volvon",
  model: "volvo240",
  position: { x: 0, y: 0, z: 12.8 },
  rotationY: Math.PI,
  interactableId: overworldVolvoInteractableId,
  navigationNodeId: overworldVolvoNodeId,
  bodyColor: "#8f8f93",
  trimColor: "#d8d6cf",
  seatOffset: { x: 0, y: 0.9, z: 0.05 },
  exitOffset: { x: -1.65, y: 0, z: 0.24 },
  physics: {
    maxForwardSpeed: 8.8,
    maxReverseSpeed: 3.3,
    acceleration: 8.2,
    reverseAcceleration: 4.8,
    brakePower: 11.8,
    turnRate: 2.54,
    drag: 2.92,
    grip: 6.05,
    handbrakeGrip: 0.92,
    handbrakeDrag: 4.05,
    driftTurnBoost: 1.88,
    steerResponse: 9.25,
  },
};

const farmPrefixes = [
  "Sol",
  "Gran",
  "Tall",
  "Ek",
  "Bjork",
  "Mellan",
  "Lill",
  "Stor",
  "Ler",
  "Ang",
  "Sjo",
  "Myr",
  "Rim",
  "Hassel",
  "Back",
  "Norr",
  "Soder",
  "Vaster",
  "Oster",
  "Kvarn",
] as const;

const farmSuffixes = [
  "lyckan",
  "hagen",
  "myra",
  "torp",
  "garden",
  "kroken",
  "asen",
  "bo",
  "nas",
  "viken",
  "dala",
  "sundet",
  "lunda",
  "faltet",
  "berga",
] as const;

const farmDescriptions = [
  "En ny gard vid landsvagen med ett misstankt stadigt lass fikabord och precis lagom mycket grus.",
  "Ett falurott stopp i ingenstans dar ladan ar rak och kafferasten ser planerad ut sedan generationer.",
  "En gard med ranglig silo, stadig veranda och precis den sortens infart som ber om Volvo-dack.",
  "En liten sidovagsgard dar staketet lutar charmigt och hela platsen ser ut att uppskatta en snabb avstickare.",
  "En vindpinad gard med bred infart, blek lada och ett kroppssprak som skriker svensk landsbygd.",
  "En gard i horisonten med lada, tradrad och exakt den sortens lugn som bara finns efter hundra meter grusvag.",
] as const;

interface ProceduralFarm {
  interactable: WorldInteractable;
  node: NavigationNode;
}

function deterministicNoise(x: number, z: number, seed = 0) {
  const value = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return value - Math.floor(value);
}

function getGridNodeId(cellX: number, cellZ: number) {
  return `ow-grid-${cellX}-${cellZ}`;
}

function getFarmNodeId(cellX: number, cellZ: number) {
  return `ow-farm-${cellX}-${cellZ}`;
}

function getFarmId(cellX: number, cellZ: number) {
  return `ow-teaser-${cellX}-${cellZ}`;
}

function getFarmName(cellX: number, cellZ: number) {
  const prefix =
    farmPrefixes[Math.floor(deterministicNoise(cellX, cellZ, 0.12) * farmPrefixes.length)];
  const suffix =
    farmSuffixes[Math.floor(deterministicNoise(cellX, cellZ, 0.64) * farmSuffixes.length)];
  return `${prefix}${suffix}`;
}

function getFarmDescription(cellX: number, cellZ: number) {
  return farmDescriptions[
    Math.floor(deterministicNoise(cellX, cellZ, 1.07) * farmDescriptions.length)
  ];
}

function shouldSpawnProceduralFarm(cellX: number, cellZ: number) {
  if (
    Math.abs(cellX) <= overworldOriginStoryRadius &&
    Math.abs(cellZ) <= overworldOriginStoryRadius
  ) {
    return false;
  }

  return deterministicNoise(cellX, cellZ, 0.31) > 0.4;
}

function getFarmOffset(cellX: number, cellZ: number) {
  const angle = deterministicNoise(cellX, cellZ, 1.41) * Math.PI * 2;
  const distance = 6.6 + deterministicNoise(cellX, cellZ, 2.06) * 3.1;
  return {
    x: Math.sin(angle) * distance,
    y: 0,
    z: Math.cos(angle) * distance,
  } satisfies Vector3Like;
}

function createProceduralFarm(cellX: number, cellZ: number): ProceduralFarm {
  const cellCenter = {
    x: cellX * overworldCellSize,
    y: 0,
    z: cellZ * overworldCellSize,
  } satisfies Vector3Like;
  const farmOffset = getFarmOffset(cellX, cellZ);
  const farmPosition = {
    x: Number((cellCenter.x + farmOffset.x).toFixed(2)),
    y: 0,
    z: Number((cellCenter.z + farmOffset.z).toFixed(2)),
  } satisfies Vector3Like;
  const label = getFarmName(cellX, cellZ);

  return {
    interactable: {
      id: getFarmId(cellX, cellZ),
      label,
      prompt: `Svanga in mot ${label}`,
      description: getFarmDescription(cellX, cellZ),
      position: farmPosition,
      navigationNodeId: getFarmNodeId(cellX, cellZ),
      radius: 3,
      interactionType: "teaser",
      sceneId: "overworld",
    },
    node: {
      id: getFarmNodeId(cellX, cellZ),
      position: farmPosition,
      links: [getGridNodeId(cellX, cellZ)],
    },
  };
}

function createGridNodes(centerCellX: number, centerCellZ: number) {
  const minCellX = centerCellX - overworldNavigationRadius;
  const maxCellX = centerCellX + overworldNavigationRadius;
  const minCellZ = centerCellZ - overworldNavigationRadius;
  const maxCellZ = centerCellZ + overworldNavigationRadius;
  const nodes: NavigationNode[] = [];

  for (let cellX = minCellX; cellX <= maxCellX; cellX += 1) {
    for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ += 1) {
      const links: string[] = [];

      if (cellX > minCellX) {
        links.push(getGridNodeId(cellX - 1, cellZ));
      }

      if (cellX < maxCellX) {
        links.push(getGridNodeId(cellX + 1, cellZ));
      }

      if (cellZ > minCellZ) {
        links.push(getGridNodeId(cellX, cellZ - 1));
      }

      if (cellZ < maxCellZ) {
        links.push(getGridNodeId(cellX, cellZ + 1));
      }

      nodes.push({
        id: getGridNodeId(cellX, cellZ),
        position: {
          x: cellX * overworldCellSize,
          y: 0,
          z: cellZ * overworldCellSize,
        },
        links,
      });
    }
  }

  return nodes;
}

function createStoryNodes(storyInteractables: WorldInteractable[]) {
  return [
    {
      id: "ow-start",
      position: { x: 0, y: 0, z: 9 },
      links: [getGridNodeId(0, 0), overworldVolvoNodeId],
    },
    {
      id: overworldVolvoNodeId,
      position: overworldVolvo.position,
      links: ["ow-start", getGridNodeId(0, 0)],
    },
    ...storyInteractables.map((interactable) => ({
      id: interactable.navigationNodeId,
      position: interactable.position,
      links: [getGridNodeId(0, 0)],
    })),
  ] satisfies NavigationNode[];
}

function createOverworldVolvoInteractable(): WorldInteractable {
  return {
    id: overworldVolvoInteractableId,
    label: overworldVolvo.label,
    prompt: "Hoppa in i Volvon",
    description:
      "En silvergra Volvo 240 star med nosen mot landsvagen och ser redo ut att forvandla overworlden till en grusig Sverigeresa.",
    position: overworldVolvo.position,
    navigationNodeId: overworldVolvoNodeId,
    radius: 2.4,
    interactionType: "vehicle",
    sceneId: "overworld",
  };
}

function getCenterCell(position: Vector3Like) {
  return {
    x: Math.round(position.x / overworldCellSize),
    z: Math.round(position.z / overworldCellSize),
  };
}

function getSafePlayerPosition(baseScene: WorldLevelConfig, playerPosition: Vector3Like) {
  return {
    x: Number.isFinite(playerPosition.x) ? playerPosition.x : baseScene.spawnPosition.x,
    y: 0,
    z: Number.isFinite(playerPosition.z) ? playerPosition.z : baseScene.spawnPosition.z,
  } satisfies Vector3Like;
}

export function buildInfiniteOverworldScene(
  baseScene: WorldLevelConfig,
  playerPosition: Vector3Like,
  unlockedCaseIds: string[],
) {
  const safePlayerPosition = getSafePlayerPosition(baseScene, playerPosition);
  const centerCell = getCenterCell(safePlayerPosition);
  const storyInteractables = baseScene.interactables.map((interactable) => {
    if (interactable.interactionType !== "travel" || !interactable.caseId) {
      return interactable;
    }

    return {
      ...interactable,
      locked: !unlockedCaseIds.includes(interactable.caseId),
    } satisfies WorldInteractable;
  });
  const proceduralFarms: ProceduralFarm[] = [];

  for (
    let cellX = centerCell.x - overworldFarmRadius;
    cellX <= centerCell.x + overworldFarmRadius;
    cellX += 1
  ) {
    for (
      let cellZ = centerCell.z - overworldFarmRadius;
      cellZ <= centerCell.z + overworldFarmRadius;
      cellZ += 1
    ) {
      if (!shouldSpawnProceduralFarm(cellX, cellZ)) {
        continue;
      }

      proceduralFarms.push(createProceduralFarm(cellX, cellZ));
    }
  }

  return {
    ...baseScene,
    title: "Oandliga Overworlden",
    subtitle: "Volvo, landsvag och gardar i alla riktningar",
    bounds: infiniteOverworldBounds,
    objective:
      "Hoppa in i Volvon och cruisa mellan mysteriegardarna och en oandlig rad procedurgenererade sidogardar.",
    interactables: [
      ...storyInteractables,
      createOverworldVolvoInteractable(),
      ...proceduralFarms.map((farm) => farm.interactable),
    ],
    vehicleActors: [overworldVolvo],
    navigationNodes: [
      ...createGridNodes(centerCell.x, centerCell.z),
      ...createStoryNodes(storyInteractables),
      ...proceduralFarms.map((farm) => farm.node),
    ],
  } satisfies WorldLevelConfig;
}
