import { defineIcons, enamel as fill, line as path } from "./types";
export const hudIcons = defineIcons({
  "hud.location": [
    fill("M3 11 12 3l9 8v9H3Z", "falu"),
    path("M2 11 12 2l10 9M9 20v-6h6v6M5 13h3v3H5m11-3h3v3h-3M12 5q-1-2-3-1m3 1q1-2 3-1"),
  ],
  "hud.objective": [
    fill("M5 5h14v14l-3-2-4 2-4-2-3 2Z", "paper"),
    path("M8 5 10 3h4l2 2M8 10h8m-8 4h5M16 17q2 0 2-2", 1.6),
  ],
  "hud.objective.complete": [
    fill("M5 5h14v14l-3-2-4 2-4-2-3 2Z", "paper"),
    path("M8 5 10 3h4l2 2M8 12l3 3 5-6", 2),
  ],
  "hud.compass.needle": [
    fill("M12 2 17 16l-5-3-5 3Z", "brass"),
    path("M12 13q-6 6-1 8 4 2 5-1l-2-1", 1.7),
  ],
  "hud.compass.target": [
    path("M12 2 20 12 12 22 4 12Z"),
    fill("M12 8q-3 0-3 4t3 4q3 0 3-4t-3-4Z", "brass"),
    path("M12 12v4", 1.25),
  ],
  "hud.map": [
    fill("M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2Z", "paper"),
    path("M9 3v16m6-14v16M5 14q2-4 5-3t4-3l3 2M5 16l1-1m3 0 1-1M20 4l1-1"),
  ],
  "hud.map.player": [fill("M12 2 20 21l-8-4-8 4Z", "brass"), path("M12 12q-3 5 0 5", 1.4)],
  "hud.map.farm": [
    fill("M3 11 12 3l9 8v10H3Z", "falu"),
    path("M8 21v-6h8v6M10 7q2-3 4 0M2 11 12 3l10 8"),
  ],
  "hud.map.hub": [
    path("M5 3v7L2 13l3 3v5M19 3v7l3 3-3 3v5M5 10h14M5 16h14M12 3v6"),
    fill("M8 3h8l2 2-2 2H8Z", "brass"),
  ],
  "hud.map.recenter": [
    path("M12 5a7 7 0 1 0 7 7 7 7 0 0 0-7-7ZM12 1v5m0 12v5M1 12h5m12 0h5"),
    fill("M12 8q3 0 2 4l-2 4-2-4q-1-4 2-4Z", "brass"),
  ],
  "hud.map.zoomplus": [
    path("M3 10q4-8 12-4 5 3 0 8-8 4-12-4ZM15 15l6 6m-12-9v-5m-2.5 2.5h5"),
    path("M3 10l-1 1m17 7q2 .5 2 2", 1.3),
  ],
  "hud.map.zoomminus": [
    path("M3 10q4-8 12-4 5 3 0 8-8 4-12-4ZM15 15l6 6M6.5 9.5h5"),
    path("M3 10l-1 1m17 7q2 .5 2 2", 1.3),
  ],
  "hud.context.interact": [
    path("M5 21q-3-5-1-7l3-1V6q0-2 2-2t2 2v6-8q2-2 3 0v8-6q2-2 3 0v7-3q3-2 3 2v3q0 4-4 6Z"),
    fill("M2 5q0-3 3-3t3 3q-3 2-6 0Z", "brass"),
  ],
  "hud.context.talk": [
    path("M3 4h12q4 0 4 5v5h-5l-4 4v-4H3zM19 8h3v11l-4-3h-3M5 4q-1-3 1-3l2 3"),
    path("M6 8h10m-10 3h7", 1.5),
  ],
  "hud.context.enter": [
    path("M11 3h10v18H11M3 12h13m-4-4 4 4-4 4M12 21H8M5 12q-2 0-3-3m3 3q-2 0-3 3", 1.8),
  ],
  "hud.context.exit": [path("M3 3h10v18H3zM9 12h12m-4-4 4 4-4 4M20 12q2 0 3-3m-3 3q2 0 3 3", 1.8)],
  "hud.context.inspect": [
    path("M10 3a7 7 0 1 0 7 7 7 7 0 0 0-7-7ZM15 15q6 0 6 6l-3-2-3-4"),
    fill("M11 8a2 2 0 1 0-2 2 2 2 0 0 0 2-2Z", "brass"),
  ],
  "hud.context.collect": [
    fill("M10 10q3-5 7-6 3 6-4 8Z", "spruce"),
    path("M3 15l4-3 5 4h5q2 1 0 3l-7 2-7-4M7 12q3-1 6 1M7 20l-2 2"),
  ],
  "hud.marker": [
    path("M12 2 20 12 12 22 4 12Z"),
    fill("M12 8q-3 0-3 4t3 4q3 0 3-4t-3-4Z", "brass"),
    path("M12 8v7", 1.2),
  ],
  "hud.marker.unready": [
    path("M12 2 16 7m3 4 1 1-4 5m-3 4-1 1-4-5m-3-4-1-1 4-5M10 8q6-3 5 2l-3 3m0 3h.1"),
  ],
});
