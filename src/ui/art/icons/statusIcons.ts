import { defineIcons, enamel as fill, line as path } from "./types";
export const statusIcons = defineIcons({
  "status.saving": [
    fill("M4 3h11l4 4v14H4Z", "paper"),
    path("M15 3v5h4M7 10h5m-4 3h5M14 15q6-7 8-5-1 5-8 7l-3 4 3-6Z", 1.4),
  ],
  "status.saved": [
    fill("M4 3h11l4 4v14H4Z", "paper"),
    path("M15 3v5h4M7 10h5M8 15l3 3 6-7M7 4q2-2 4 0", 1.7),
  ],
  "status.not_saved": [
    fill("M4 3h11l4 4v14H4Z", "paper"),
    path("M15 3v5h4M7 10h5M13 12v4m0 2h.1M7 4q2-2 4 0", 1.7),
  ],
  "status.loading": [
    path(
      "M7 3h10M7 21h10M8 3q0 5 4 9-4 4-4 9m8-18q0 5-4 9 4 4 4 9M6 4q-3 3-2 6 1 2 3 1M18 20q3-3 2-6-1-2-3-1",
      1.65,
    ),
  ],
  "status.success": [
    path("M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10ZM7 12l3 3 7-7M12 2q-1-2-3 0", 2),
  ],
  "status.warn": [fill("M12 3 22 21H2Z", "brass"), path("M12 8v6m0 3h.1M12 3q-2-3-4 1", 1.9)],
  "status.error": [
    path("M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10ZM8 8l8 8m0-8-8 8M9 3q-2-3-3 1", 1.9),
  ],
  "status.retry": [path("M3 8a9 9 0 1 1 2 10M3 8V3m0 5 5-2M20 18q3 4-1 4", 1.9)],
  "status.info": [
    path("M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10ZM12 10v7m0-10h.1M12 2q2-2 4 1", 1.9),
  ],
  "status.recovery": [
    fill("M3 12 12 4l9 8v9H3Z", "spruce"),
    path("M2 12 12 3l10 9M8 15l3 3 6-6M8 8q4-3 8 0", 1.8),
  ],
  "a11y.focus": [path("M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 12q3-4 6 0-3 4-6 0Z", 1.8)],
  "a11y.subtitles": [path("M3 5h18v14H3zM6 11h5m2 0h5M6 15h12M6 5q-1-2 2-2l2 2", 1.8)],
  "a11y.contrast": [
    path("M12 2a10 10 0 1 0 10 10 10 10 0 0 0-10-10Z"),
    fill("M12 2q-10 1-10 10t10 10Z", "current", false),
    path("M12 3q3 1 4 4m-4 14q-3-1-4-3", 1.3),
  ],
  "a11y.lefthand": [
    fill("M3 20q-2-5 1-9l3 2V5q2-3 4 0v7-4q2-2 3 0v5-3q2-2 4 0v6q-1 4-5 4Z", "rose"),
    path("M17 5h6m-3-3-3 3 3 3", 1.7),
  ],
  "story.toilet": [
    fill("M4 8 12 3l8 5v13H4Z", "wood"),
    path("M2 9 12 2l10 7M8 21V10h8v11m-5-7q3-3 3 0-1 2-3 0M12 5q-1-2-3-1m3 1q1-2 3-1", 1.55),
  ],
  "story.discovery": [
    path("M10 3a7 7 0 1 0 7 7 7 7 0 0 0-7-7ZM15 15q6 1 7 7l-4-2-3-5"),
    fill("M10 5 11 8 14 9 11 10 10 13 9 10 6 9 9 8Z", "brass"),
    path("M19 3v4m-2-2h4", 1.35),
  ],
});
