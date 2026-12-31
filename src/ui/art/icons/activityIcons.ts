import { defineIcons, enamel as fill, line as path } from "./types";
/** Workbench shapes inherit beaver teeth, gnawed joinery and mole/paw silhouettes. */
export const activityIcons = defineIcons({
  "build.woodblock": [
    fill("M3 7l9-4 9 4v13l-9 2-9-5Z", "wood"),
    path("M3 7l9 5 9-5M12 12v10M5 10l5 3m-5 1 5 3m4-11 3 2M8 5l1 2 2-1", 1.55),
  ],
  "build.stoneblock": [
    fill("M3 7l9-4 9 4v13l-9 2-9-5Z", "stone"),
    path("M3 7l9 5 9-5M12 12v10M7 9l2 5-2 2m10-6 2 4-2 4M9 5l2 1 2-1", 1.5),
  ],
  "build.shelter": [
    fill("M3 10 12 3l9 7v2h-2v9H5v-9H3Z", "wood"),
    path("M3 10 12 3l9 7M8 21v-9h8v9M5 10l3 2m9-2-2 2M11 4l1-2 1 2", 1.6),
  ],
  "build.flowerstand": [
    fill("M4 13h16l-2 5H6Z", "wood"),
    path(
      "M6 18v4m12-4v4M8 13V6m4 7V4m4 9V7M5 6q3-4 5 0-3 3-5 0m4-2q3-5 6 0-3 4-6 0m4 3q3-4 6 0-3 3-6 0M9 16v2m6-2v2",
      1.5,
    ),
  ],
  "build.rotate": [
    path(
      "M12 3a9 9 0 1 1-8 13M4 16l-1 5 5-1M7 8l5-3 5 3v6l-5 3-5-3ZM7 8l5 3 5-3m-5 3v6M4 17q-2 0-2 2",
      1.6,
    ),
  ],
  "build.place": [
    path("M3 17l9 5 9-5M3 14l9 5 4-2M5 8l7-4 7 4v7l-7 4-7-4Z M5 8l7 4 7-4m-7 4v7", 1.55),
    fill("M16 14a4 4 0 1 0 7 4 4 4 0 0 0-7-4Z", "spruce"),
    path("M17 17l2 2 3-4", 1.5),
  ],
  "build.remove": [
    path("M3 17l9 5 9-5M5 10l7-4 7 4v7l-7 4-7-4Z M5 10l7 4 7-4m-7 4v7M12 2v5m-3-3 3-3 3 3", 1.7),
  ],
  "build.replant": [
    fill("M12 13q-4-7-9-5 1 6 9 5Zm0-3q4-8 9-5-2 6-9 5Z", "spruce"),
    path("M12 9v9m-4 3 4-3 4 3M3 18h18M10 19l-1 2m5-2 1 2", 1.7),
  ],
  "build.preview.ready": [path("M4 7l8-5 8 5v10l-8 5-8-5zM4 7l8 5 8-5m-8 5v10M7 14l3 3 7-8", 1.65)],
  "build.preview.blocked": [
    path("M4 7l8-5 8 5v10l-8 5-8-5zM4 7l8 5 8-5m-8 5v10M8 11l8 6m0-6-8 6", 1.65),
  ],
  "build.preview.unknown": [
    path("M4 7l4-2m4-3 4 3m4 2v4m0 4v2l-4 2m-4 3-4-3m-4-2v-4m4-4q3-4 7-1 2 2-3 5v2m0 3h.1", 1.8),
  ],
  "build.support": [
    fill("M4 5h16v6H4ZM2 13h20v7H2Z", "wood"),
    path("M2 22h20M12 5v6m-2 2v7M5 16v1m14-1v1", 1.5),
  ],
  "miner.mode": [
    fill("M3 8q0-3 4-3h5l4 4v8H3Z", "spruce"),
    fill("M16 9l6 4-6 4Z", "stone"),
    path("M5 5q0-3 2-3 2 0 2 3m3 0q1-3 3-2l1 4M2 18h15v3H2zM5 18v3m5-3v3m5-3v3M17 10l2 5", 1.5),
  ],
  "miner.drilltoggle": [
    fill("M3 9h8v8H3Z", "spruce"),
    fill("M11 7l11 6-11 6Z", "stone"),
    path("M13 8l3 9m2-6 2 4M3 19h8m-7-10 2-3 2 3", 1.6),
  ],
  "miner.depth": [
    path("M5 3h5v18H5zM5 7h3m-3 4h3m-3 4h3M17 3v18m-4-4 4 4 4-4M2 3h20M15 5l2-2 2 2", 1.7),
  ],
  "miner.cavity": [
    path("M3 14q-1-8 6-9l4-2 4 4 4 2q2 6-1 8l-5 3-6-2-4 1Z M7 14q0-5 5-6l4 2 2 5-5 2Z", 1.6),
  ],
  "miner.gem": [
    fill("M12 2 21 9l-3 9-6 4-6-4-3-9Z", "blue"),
    path("M3 9h18m-13 0 4 13 4-13M12 2 8 9m4-7 4 7m-13 6-2 1", 1.45),
  ],
  "miner.unknown": [
    path("M12 2 22 12 12 22 2 12ZM6 10l3-3m-1 10 3-3m4 5 3-3M10 8q4-3 5 1 0 2-3 4v1m0 3h.1", 1.5),
  ],
  "miner.scanner": [
    fill("M3 5q9-4 18 0v15H3Z", "spruce"),
    path(
      "M6 7h12v10H6Z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 12l5-3M7 20v2m5-2v2m5-2v2M11 5q1-2 2 0",
      1.5,
    ),
  ],
  "miner.scan.slice": [
    path("M3 16l9-5 9 5-9 5ZM3 11l9-5 9 5M3 6l9-4 9 4M12 6v10M9 13l3 3 3-3", 1.65),
  ],
  "miner.recall": [
    path("M3 10a9 9 0 0 1 17-3l1-4m-1 4-4-1M5 15a9 9 0 0 0 15 3"),
    fill("M7 11 12 7l5 4v8H7Z", "falu"),
    path("M10 19v-5h4v5M6 11l-2 2", 1.5),
  ],
  "miner.wait": [
    path(
      "M7 3h10M7 21h10M8 3q0 5 4 9-4 4-4 9m8-18q0 5-4 9 4 4 4 9M3 19h4m10 0h4M3 15h3m12 0h3",
      1.8,
    ),
  ],
  "mode.walk": [
    fill("M5 4q4-3 7 1l2 5 3 5-2 6H5l-2-6Z", "wood"),
    path("M7 5l3 4m-5 6 3 2m7-3-3 3M5 19l4-2m6 2-3 2", 1.45),
  ],
  "mode.volvo": [
    fill("M3 10l4-5h11l3 5 1 7H2Z", "paper"),
    path("M7 5l-1 5h13l-1-5M12 5v5M2 14h4m12 0h4"),
    fill("M8 17a3 3 0 1 0-6 0 3 3 0 0 0 6 0Zm14 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z", "stone"),
    path("M8 19q4 2 8 0", 1.3),
  ],
  "mode.tractor": [
    fill("M3 8h7l3 3h8v6H3Z", "falu"),
    path("M4 8V3h8l2 8M9 3v5m7 3V5h2v6M3 17h18"),
    fill("M12 17a5 5 0 1 0-10 0 5 5 0 0 0 10 0Zm11 1a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z", "stone"),
    path("M13 11l2 3m0-3 2 3", 1.35),
  ],
  "mode.rocket": [
    fill("M12 2q6 4 6 13l-6 5-6-5q0-9 6-13Z", "paper"),
    fill("M6 12 2 19l6-1m10-6 4 7-6-1", "falu"),
    fill("M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "blue"),
    path("M9 20l-1 3m4-3v3m3-3 1 3M3 18l3-1m15 1-3-1", 1.4),
  ],
  "mode.race": [
    path("M5 22V3"),
    fill("M5 4q4-4 8 0t8 0v11q-5 4-9 0t-7 0Z", "paper"),
    fill("M5 4l4-2 4 2v5L9 7 5 9Zm8 5 4 2 4-2v6l-4 2-4-2Z", "wood"),
    path("M4 3q1-3 4-1", 1.3),
  ],
  "mode.playground": [
    path("M2 21 7 3h10l5 18M6 6h12M9 4v11m6-11v11"),
    fill("M7 15h10v4H7Z", "wood"),
    path("M3 21l3-2m15 2-3-2M7 3q1-2 2 0m6 0q1-2 2 0", 1.4),
  ],
  "mode.puzzle": [
    fill("M3 4h7v4q4-3 5 0t-1 4h5v8H3v-6q4 2 5-1t-2-4H3Z", "wood"),
    path("M19 4h3v7h-5V8q-2-3 1-4M6 4q1-3 3-2l1 2", 1.4),
  ],
  "vehicle.speed": [
    path(
      "M4 20a8 8 0 1 1 16 0M7 20a5 5 0 1 1 10 0M12 7v3M6 11l2 2m10-2-2 2M12 17l5-5M4 20l2-3m14 3-2-3",
    ),
    fill("M12 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z", "brass"),
  ],
  "vehicle.accelerate": [
    fill("M6 12 9 4l7 2-1 9-4 7-7-2Z", "wood"),
    path("M8 13l5 2m-6 1 5 2M19 13V3m-3 3 3-3 3 3M8 18l2 2", 1.6),
  ],
  "vehicle.reverse": [
    path("M21 7q-10-7-16 4h13m-9-4-4 4 4 4"),
    fill("M4 17q4-3 8 0v4H4Z", "wood"),
    path("M7 17v4M10 17v4", 1.4),
  ],
  "vehicle.brake": [
    fill("M3 8q9-3 18 0v13H3Z", "stone"),
    path("M7 12v5m5-5v5m5-5v5M8 4h8M10 2v4m4-4v4", 1.7),
  ],
  "vehicle.horn": [
    fill("M3 9h5l10-6v18l-10-6H3Z", "brass"),
    path("M5 9q-3-4 1-5m12-1q3 0 3 3m-3 15q3 0 3-3M20 8l3-2m-3 10 3 2", 1.4),
  ],
  "vehicle.steer.left": [
    path("M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9ZM4 12h16M12 12v9M9 8l-4 4 4 4M16 3l2 2 3-1", 1.8),
  ],
  "vehicle.steer.right": [
    path("M12 3a9 9 0 1 0 9 9 9 9 0 0 0-9-9ZM4 12h16M12 12v9m3-13 4 4-4 4M8 3 6 5 3 4", 1.8),
  ],
  "tractor.trailer": [
    fill("M3 7h17v9H3Z", "wood"),
    path("M3 16l-2 2h3m16-2 3 2M7 7v9m9-9v9"),
    fill("M9 18a3 3 0 1 0-6 0 3 3 0 0 0 6 0Zm12 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z", "stone"),
    path("M1 18q-1-4 2-4", 1.3),
  ],
  "tractor.couple": [
    path("M8 5q-5-2-5 5v3q1 5 5 3l4-4M16 19q5 2 5-5v-3q-1-5-5-3l-4 4m-5 2 3 3 7-7", 2),
  ],
  "tractor.uncouple": [
    path("M8 5q-5-2-5 5v3q1 5 5 3l2-2M16 19q5 2 5-5v-3q-1-5-5-3l-2 2M9 9l-3-3m12 12-3-3", 1.9),
  ],
  "tractor.hay": [
    fill("M3 7q9-4 18 0v12q-9 4-18 0Z", "brass"),
    path("M5 10h14m-14 3h14m-14 3h14M8 6v14m8-14v14M3 8l-2-2m20 2 2-2", 1.4),
  ],
  "tractor.delivery": [
    fill("M3 4q6-3 11 0v9q-6 3-11 0Z", "brass"),
    path("M5 6h7M5 9h7m-3-5v10M15 9l3-3 5 4v11H11V10M15 21v-7h4v7M2 17h7m-3-2 3 2-3 2", 1.5),
  ],
  "race.timer": [
    path(
      "M12 5a8 8 0 1 0 8 8 8 8 0 0 0-8-8ZM12 5V2m-3 0h6M12 8v5l4 2M10 2Q7-2 7 4m7-2q3-4 3 2",
      1.7,
    ),
  ],
  "race.checkpoint": [
    path("M5 22V3"),
    fill("M5 4q5-4 11 0l6 2-6 3 2 5-6-2-7 1Z", "falu"),
    path("M5 4q-1-2-3-1M9 8h5", 1.6),
  ],
  "race.finish": [
    path("M5 22V3"),
    fill("M5 4q4-4 8 0t8 0v11q-5 4-9 0t-7 0Z", "paper"),
    fill("M5 4l4-2 4 2v5L9 7 5 9Zm8 5 4 2 4-2v6l-4 2-4-2Z", "wood"),
    path("M4 3q1-3 4-1", 1.3),
  ],
  "activity.start": [
    fill("M7 4q-1-1-1 2v12q0 2 2 1l12-6q1-1 0-2Z", "brass"),
    path("M7 4l-2-2q-2 0-2 4m5 14-2 2", 1.5),
  ],
  "activity.retry": [path("M3 9a9 9 0 1 1 3 9M3 9V3m0 6 6-2M18 20q4-4 3-6m-2 4 2-2", 1.85)],
  "activity.exit": [path("M3 3h10v18H3zM9 12h12m-4-4 4 4-4 4M20 12q2 0 3-3m-3 3q2 0 3 3", 1.8)],
  "activity.count": [
    path("M5 20V7m5 13V7m5 13V7m5 13V7M3 18l19-9M5 7 4 3q1-3 3 0v4m13 0 1-4q-1-3-3 0v4", 1.7),
  ],
  "rocket.launch": [
    fill("M12 2q6 4 6 13l-6 5-6-5q0-9 6-13Z", "paper"),
    fill("M6 12 2 19l6-1m10-6 4 7-6-1", "falu"),
    fill("M12 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z", "blue"),
    path("M9 20l-1 3m4-3v3m3-3 1 3M3 18l3-1m15 1-3-1", 1.4),
  ],
  "rocket.return": [
    path("M4 7a8 8 0 0 1 15-2l2 4-5 1m3-5 3-2M3 14q-1 5 4 7"),
    fill("M10 9q5 3 5 9l-5 3-5-3q0-6 5-9Z", "paper"),
    path("M5 15l-3 4 4-1m9-3 3 4-4-1M10 12v2", 1.5),
  ],
  "rocket.phase": [
    fill("M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z", "blue"),
    path("M2 16q-1 6 9 2t11-12q0-4-7-1m4-2 2 3-3 2M6 6l-2-1", 1.6),
  ],
  "rocket.steer": [
    path(
      "M12 2v20M2 12h20m-14-6 4-4 4 4m-10 2-4 4 4 4m12-8 4 4-4 4m-10 2 4 4 4-4M10 10l2-2 2 2",
      1.7,
    ),
  ],
  "puzzle.hint": [
    fill("M8 5h8l2 4-2 10H8L6 9Z", "wood"),
    path("M8 5V3h8v2M5 20h14"),
    fill("M12 8q4 4 0 9-4-5 0-9Z", "brass"),
    path("M5 3q-1 3 2 4m12-4q1 3-2 4", 1.3),
  ],
  "puzzle.complete": [
    fill("M3 4h7v4q4-3 5 0t-1 4h6v8H3v-6q4 2 5-1t-2-4H3Z", "wood"),
    path("M9 16l3 3 8-8M6 4q1-3 3-2l1 2", 1.8),
  ],
  "input.keyboard": [
    path(
      "M2 6h20v14H2zM5 10h2m3 0h2m3 0h2m2 0h1M5 14h2m3 0h2m3 0h2M6 17h12M5 6q-1-3 2-2l2 2",
      1.65,
    ),
  ],
  "input.mouse": [
    fill("M7 5q5-4 10 0 3 3 3 8v3q-1 6-8 6t-8-6v-3q0-5 3-8Z", "stone"),
    path("M12 3v9M4 12h16M7 5 5 3q2-2 4 1m6 0 3-1q2 1 1 3", 1.5),
  ],
  "input.touch": [
    path(
      "M10 3q2-2 4 0v10-4q2-2 4 0v5q3 0 3 3v3l-4 2H8q-5-3-4-6 2-2 5 1V5q0-2 1-2ZM5 4q-3 3-1 6m14-6q3 3 1 6",
      1.7,
    ),
  ],
  "input.gamepad": [
    path(
      "M7 7q-3 .2-4 4L1.8 17q0 3 3 2 3-1 4-4h6q1 3 4 4 3 1 3-2l-1.2-6q-1-4-4-4-4-2-9.6 0Z M7 10v5M4.5 12.5h5M10 7q2-3 4 0",
    ),
    fill(
      "M17 10a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM20 13a1.1 1.1 0 1 0 0 2.2 1.1 1.1 0 0 0 0-2.2Z",
      "brass",
    ),
  ],
  "input.gamepad.face": [
    path("M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10ZM8 3q-1-3 2-2l2 1m0 0 2-1q3-1 2 2"),
    fill("M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z", "brass"),
  ],
  "input.gamepad.menu": [path("M3 4h18v16H3zM7 8h10m-10 4h10m-10 4h10M5 4q-1-3 2-2l2 2", 1.7)],
});
