import type { WorldInteractable, WorldLevelConfig } from "../../domain/model";
import { seededNoise } from "../shared/math";

export function getSceneBaseColors(scene: WorldLevelConfig) {
  if (scene.sceneId === "tulpanfarmen-farm") {
    return {
      sky: "#b8e5ff",
      ground: "#78b85c",
      accent: "#e85d8d",
    };
  }

  if (scene.kind === "farm") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#a9d7ee",
        ground: "#6ea388",
        accent: "#48789c",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#c4d9cd",
        ground: "#6f8f58",
        accent: "#8b5f3f",
      };
    }
  }

  if (scene.kind === "toilet") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#bfd2e6",
        ground: "#6d8d7f",
        accent: "#8d6c53",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#d0dde0",
        ground: "#688454",
        accent: "#7f6043",
      };
    }
  }

  if (scene.kind === "reveal") {
    if (scene.farmCaseId === "kvallsviken") {
      return {
        sky: "#2e4052",
        ground: "#5e645d",
        accent: "#c9a86a",
      };
    }

    if (scene.farmCaseId === "granbacka") {
      return {
        sky: "#314237",
        ground: "#5f6252",
        accent: "#d9b66d",
      };
    }
  }

  switch (scene.kind) {
    case "overworld":
      return {
        sky: "#c9e9ff",
        ground: "#83b565",
        accent: "#d2a65b",
      };
    case "farm":
      return {
        sky: "#a9dfff",
        ground: "#8cbc66",
        accent: "#d56a46",
      };
    case "toilet":
      return {
        sky: "#c7d7f0",
        ground: "#7ca760",
        accent: "#a06f4a",
      };
    case "reveal":
      return {
        sky: "#3b3b46",
        ground: "#6d6557",
        accent: "#f2c96d",
      };
    default:
      return {
        sky: "#d9eef9",
        ground: "#88b567",
        accent: "#cb8d5b",
      };
  }
}

export function getInteractableSeed(interactable: WorldInteractable) {
  return interactable.id
    .split("")
    .reduce((total, character, index) => total + character.charCodeAt(0) * (index + 1), 0);
}

export function getOverworldTeaserPalette(interactable: WorldInteractable) {
  const seed = getInteractableSeed(interactable);
  const paletteIndex = Math.floor(seededNoise(seed + 1.3) * 5);
  const palettes = [
    { body: "#ab5f41", roof: "#6d3d30", trim: "#eadbc2", field: "#8fb768", scale: 0.5 },
    { body: "#8d6f58", roof: "#55453c", trim: "#e6dccd", field: "#84ad61", scale: 0.48 },
    { body: "#7a8f52", roof: "#4f5f38", trim: "#edf0db", field: "#90bb6c", scale: 0.52 },
    { body: "#b07a4d", roof: "#6f4f34", trim: "#f2e6cf", field: "#8aa962", scale: 0.47 },
    { body: "#4e7e96", roof: "#365565", trim: "#dbeaf1", field: "#85b067", scale: 0.49 },
  ] as const;

  return palettes[paletteIndex] ?? palettes[0];
}

export function getOverworldRoadStyle(startId: string, endId: string) {
  const isFarmDriveway = startId.includes("ow-farm-") || endId.includes("ow-farm-");
  const isHubLink =
    startId === "ow-start" ||
    endId === "ow-start" ||
    startId === "ow-volvo" ||
    endId === "ow-volvo" ||
    (startId.startsWith("ow-") && !startId.includes("grid") && !startId.includes("farm")) ||
    (endId.startsWith("ow-") && !endId.includes("grid") && !endId.includes("farm"));

  if (isFarmDriveway) {
    return {
      width: 1.5,
      color: "#d0bb90",
      shoulderColor: "#907655",
    };
  }

  if (isHubLink) {
    return {
      width: 2.4,
      color: "#ceb288",
      shoulderColor: "#8e7355",
    };
  }

  return {
    width: 2.05,
    color: "#c8ad83",
    shoulderColor: "#866d50",
  };
}
