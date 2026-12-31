import { defineIcons, enamel as fill, line as path } from "./types";

// The rounded, split hoof ends and feather curves are part of these outlines.
export const menuIcons = defineIcons({
  "menu.close": [path("M6 6Q7 5 8 7L18 17Q19 19 17 18L6 8M18 6Q17 5 16 7L6 17Q5 19 7 18L18 7")],
  "menu.back": [path("M10 5 3 12l7 7M4 12h10q5 0 6-5M20 7q-2 .2-3-1.6")],
  "menu.resume": [
    fill("M7 4q-1 0-1 2v12q0 2 2 1l12-6q1.5-1 0-2Z", "brass"),
    path("M7 20 6 22M8 3 7 1", 1.25),
  ],
  "menu.new": [
    path("M5 4h8l5 5v11H5zM13 4v5h5M8 15q4-3 5-7M10 13q-4 0-4-4 4 0 4 4M13 10q5-2 4-5"),
    path("M18 14v6m-3-3h6", 2),
  ],
  "menu.continue": [
    path("M4 20q12-2 8-7t7-7M15 5l4-2 1 4M4 20l-1-3m4 1-1-3"),
    fill("M9 5a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z", "brass"),
  ],
  "menu.pause": [
    path("M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z"),
    fill(
      "M7.4 7q1.3-1.3 2.6.1v10q-1.3 1.4-2.6 0Z M13.7 7q1.3-1.3 2.6.1v10q-1.3 1.4-2.6 0Z",
      "brass",
    ),
  ],
  "menu.settings": [
    path(
      "M10 2h4l.7 3 2 .8 2.7-1.6 2 3.4-2.1 2 .3 2.4 2.4 1.9-1.8 3.5-3-.8-1.9 1.4-.2 3H10l-.6-3-2-.9-2.7 1.5-2-3.4 2.2-2-.4-2.4L2 9l2-3.4 3 .8L9 5Z",
    ),
    fill("M8.5 10q3.5-3 7 0l-1 4-2.5-.8-2.5.8Z", "brass"),
    path("M12 10v3", 1.4),
  ],
  "menu.controls": [
    path("M7 7q-3 .2-4 4L1.8 17q0 3 3 2 3-1 4-4h6q1 3 4 4 3 1 3-2l-1.2-6q-1-4-4-4-4-2-9.6 0Z"),
    path("M7 10v5M4.5 12.5h5"),
    fill(
      "M17 10a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM20 13a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z",
      "brass",
    ),
    path("M10 7q2-3 4 0", 1.2),
  ],
  "menu.fullscreen.enter": [
    path("M4 10V4h6M14 4h6v6M20 14v6h-6M10 20H4v-6"),
    path("M4 4q1.8.8 2 3M20 4q-1.8.8-2 3M20 20q-1.8-.8-2-3M4 20q1.8-.8 2-3", 1.3),
  ],
  "menu.fullscreen.exit": [
    path("M4 8h4V4M20 8h-4V4M20 16h-4v4M4 16h4v4"),
    path("M8 8q-2-.6-2-2m10 2q2-.6 2-2m-2 10q2 .6 2 2m-10-2q-2 .6-2 2", 1.3),
  ],
  "menu.sound.on": [
    fill("M3 9h4l5-4v14l-5-4H3Z", "wood"),
    path("M16 8q4 4 0 8m3-11q6 7 0 14M7 9q-1 3 0 6"),
  ],
  "menu.sound.off": [fill("M3 9h4l5-4v14l-5-4H3Z", "wood"), path("M16 9l5 6m0-6-5 6M2 3l20 18")],
  "menu.music": [
    path("M9 17V5l10-2v11M9 7l10-2"),
    fill("M9 17q-3-3-6 0-2 4 3 4 3 0 3-4ZM19 14q-3-3-6 0-2 4 3 4 3 0 3-4Z", "brass"),
    path("M4 16q1-2 3-1", 1.3),
  ],
  "menu.effects": [
    fill("M7 9q0-5 5-6 5 1 5 6l1 5 2 2H4l2-2Z", "brass"),
    path("M10 19q2 3 4 0M12 3q-2-2-3 0m3 0q2-2 3 0M2 6l3 2m14 0 3-2"),
  ],
  "menu.accessibility": [
    path("M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Z"),
    fill("M14 7a2 2 0 1 0-4 0 2 2 0 0 0 4 0Z", "brass"),
    path("M6.5 11 12 10l5.5 1M12 10v4l-3.5 5m3.5-5 3.5 5M6 11l-1.5-1M18 11l1.5-1"),
  ],
  "menu.textsize": [path("M2.5 18 7 6l4.5 12M4 14h6m4 4 3-8 3 8m-5-3h4M15 5l3-2 3 2", 1.7)],
  "menu.motion": [path("M3 14q3-10 6 0t6 0M3 10q3-4 5 0M17 7v10m4-10v10M5 22q3 0 5-2", 1.8)],
  "menu.returntitle": [path("M3 11 12 3l9 8M6 10v11h12V10M10 21v-6h4v6M4 3h5L6 6M5 7q-2-2-2-4")],
  "menu.restart": [
    path("M4 8a9 9 0 1 1 1 10M4 8l-1-5m1 5 5-2"),
    fill("M12 9q2-3 4 0-1 4-4 5-4-1-4-4 2-3 4-1Z", "spruce"),
    path("M12 14q2 4-1 7", 1.3),
  ],
  "menu.seed": [
    fill("M5 17Q3 10 12 5q10 3 7 10-3 6-12 5Z", "wood"),
    path("M7 18q3-7 8-11m-2 3q-1-5 2-8 4 2 3 5m-5 3q4 0 6-5"),
  ],
  "menu.randomseed": [
    fill("M4 7 13 5l5 4-1 11-10 1-4-4Z", "wood"),
    path(
      "M4 7l5 4 9-2M9 11v10M8 7l1.5.8m2-1.5 1.5.8M5.5 13v1m0 3v1M13 14h.1m3 3h.1M19 3l2 3m-2-3-2 3",
    ),
  ],
  "menu.worldload": [
    path("M8 5h8l2 4-2 10H8L6 9zM8 5V3h8v2M5 20h14M8 19v-8m8 8v-8"),
    fill("M12 8q5 6 0 9-5-3 0-9Z", "brass"),
    path("M5 3l2 2m12-2-2 2", 1.4),
  ],
  "menu.worlderror": [
    path("M8 5h8l2 4-2 10H8L6 9zM8 5V3h8v2M5 20h14M8 19v-8m8 8v-8"),
    fill("M12 7l4 4-4 6-4-6Z", "falu"),
    path("M12 10v3m0 1.8h.1"),
  ],
});
