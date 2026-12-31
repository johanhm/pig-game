import { defineIcons, enamel as fill, line as path } from "./types";
export const toolIcons = defineIcons({
  "tool.hand": [
    fill("M5 21q-3-5-1-7l3-1V6q0-2 2-2t2 2v6-8q2-2 3 0v8-6q2-2 3 0v7-3q3-2 3 2v3q0 4-4 6Z", "rose"),
    path("M10 17q3-2 6 0M8 5l1 2m4-3 1 2m3 2 1 1", 1.35),
  ],
  "tool.magnifier": [
    fill("M10 2a8 8 0 1 0 8 8 8 8 0 0 0-8-8Z", "blue"),
    path("M10 4a6 6 0 1 0 6 6 6 6 0 0 0-6-6ZM7 8q1-2 3-2"),
    fill("M15 15q5 1 7 6l-3 1-4-5Z", "brass"),
    path("M17 17l3 3m-1-2 2-1", 1.2),
  ],
  "tool.shovel": [
    fill("M4 3q3-3 7 1l-1 3-4 1q-3-2-2-5Z", "wood"),
    path("M10 7l7 7"),
    fill("M13 15l5-5 3 5q2 3-1 6t-6 0Z", "spruce"),
    path("M15 14l2 3m2-5 1 2M7 4l1 2", 1.3),
  ],
  "tool.pickaxe": [
    fill("M5 18 16 7l2 2L7 22H4Z", "wood"),
    fill("M5 4q7-3 13 1l4 6-4-1-4-4-6 1-6 5Z", "stone"),
    path("M10 14l2 2m0-4 2 2", 1.5),
  ],
  "tool.build": [
    fill("M7 8l4 1-4 12H4Z", "wood"),
    fill("M3 4 7 2h10l2 5-3 3-4-3H4Z", "stone"),
    path("M13 13h8v8h-8zM15 16h4m-2-3v2", 1.5),
  ],
  "tool.lock": [
    path("M7 10V6q0-4 5-4t5 4v4"),
    fill("M5 10q7-2 14 0v10H5Z", "brass"),
    path("M12 13v4M10 12q2-2 4 0", 1.5),
  ],
  "inventory.pouch": [
    fill("M8 5q4-3 8 0l-1 4q8 6 5 12H4q-3-6 5-12Z", "wood"),
    path("M8 9h8M9 8l-2-4m8 4 2-4M8 18q0-3 4-3t4 3M9 13h.1m3-1h.1m3 1h.1", 1.65),
  ],
  "resource.soil": [
    fill("M3 17 5 9l4-4 5 2 5 3 3 7-5 4H7Z", "wood"),
    path("M6 12 9 9m3 6 2-3m3 5 2-2M8 18h.1M16 10h.1", 1.35),
  ],
  "resource.stone": [
    fill("M3 16 6 8l7-4 6 5 3 7-6 5H7Z", "stone"),
    path("M6 8l7 5 6-4m-6 4-2 8M5 15l2 2", 1.6),
  ],
  "resource.wood": [
    fill("M4 8l12-4 6 5-12 5Z", "wood"),
    fill("M4 8q-3 4 0 7l6 4q4 0 4-5Z", "wood"),
    path("M10 14l12-5v7l-12 3m-6-6q1-3 4-1t0 4M17 8l2-1m-4 9 3-1", 1.5),
  ],
  "resource.gem": [
    fill("M12 2 21 9l-3 9-6 4-6-4-3-9Z", "blue"),
    path("M12 2 8 9h13M3 9h5l4 13 4-13M8 9l4-7m4 7 2 9", 1.4),
  ],
  "resource.change": [
    fill("M12 3q5-2 9 3v12q-5 5-9 3-5 2-9-3V6q4-5 9-3Z", "brass"),
    path("M12 7v10M7 12h10", 2),
  ],
  "touch.direction.north": [fill("M12 4 21 17q-5-1-9 3-4-4-9-3Z", "brass")],
  "touch.direction.south": [fill("M12 20 3 7q5 1 9-3 4 4 9 3Z", "brass")],
  "touch.direction.west": [fill("M4 12 17 3q-1 5 3 9-4 4-3 9Z", "brass")],
  "touch.direction.east": [fill("M20 12 7 21q1-5-3-9 4-4 3-9Z", "brass")],
  "touch.jump": [
    fill("M3 15q4-4 9-2l4 5-2 3H4Z", "wood"),
    path("M6 19l3-2m2 3 2-2M18 16V4m-5 5 5-5 5 5"),
  ],
  "touch.interact": [
    fill("M5 20q-2-5 0-8l3 1V5q2-3 4 0v7-4q2-2 3 0v5-3q2-2 4 0v6q-1 4-5 4Z", "rose"),
    path("M4 4q-2 2-1 5m14-5q3 2 3 5"),
  ],
  "touch.sprint": [
    fill("M5 13q4-5 8-3l3 5 5 2v4H6Z", "wood"),
    path("M2 6h7M1 10h5m5 7 1-2m2 3 1-2", 1.6),
  ],
  "touch.tooluse": [
    path("M7 4 17 15m-4-4 4-4 4 3-3 4M6 15q3-2 5 1l3 5H4Z"),
    fill("M6 15q3-2 5 1l3 5H4Z", "rose"),
  ],
});
