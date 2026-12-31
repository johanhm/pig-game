import { menuIcons } from "./menuIcons";
import { hudIcons } from "./hudIcons";
import { toolIcons } from "./toolIcons";
import { detectiveIcons } from "./detectiveIcons";
import { activityIcons } from "./activityIcons";
import { statusIcons } from "./statusIcons";
export const gameIcons = {
  ...menuIcons,
  ...hudIcons,
  ...toolIcons,
  ...detectiveIcons,
  ...statusIcons,
  ...activityIcons,
  "menu.play": menuIcons["menu.resume"],
  "status.warning": statusIcons["status.warn"],
} as const;
export type GameIconName = keyof typeof gameIcons;
export type { IconLayer, IconTone } from "./types";
