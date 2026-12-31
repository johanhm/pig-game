import { defineIcons, enamel as fill, line as path } from "./types";
export const detectiveIcons = defineIcons({
  "detective.notebook": [
    fill("M4 3h14q2 0 2 2v16H4q-2 0-2-2V5q0-2 2-2Z", "spruce"),
    path("M6 3v18m-4-3h18"),
    fill("M15 8q4-4 6 1l-3 5-3-3Z", "brass"),
    path("M16 10l3-1M8 7h5m-5 4h5", 1.4),
  ],
  "detective.tab.mission": [
    fill("M6 4h12v17l-3-2-3 2-3-2-3 2Z", "paper"),
    path("M9 4q3-3 6 0m-6 6h6m-6 4h4M12 17q2-2 3-1", 1.5),
  ],
  "detective.tab.evidence": [
    fill("M4 4h13v17H4Z", "paper"),
    path("M8 4q2-3 4 0m3 8a4.5 4.5 0 1 0 9 0 4.5 4.5 0 0 0-9 0Zm6 4 2 4M7 8h6m-6 4h4", 1.5),
  ],
  "detective.tab.people": [
    fill("M9 4q4 0 4 4t-4 4-4-4 4-4Zm9 2q3 0 3 4t-3 4-3-4 3-4Z", "paper"),
    path("M2 20q0-6 7-6t7 6M16 16q6 0 6 4M7 5l-1-2m10 4-1-2", 1.6),
  ],
  "detective.tab.deductions": [
    path("M5 17 12 5l7 12H5M12 5l-2-2m2 2 2-2"),
    fill(
      "M12 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM5 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM19 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
      "brass",
    ),
  ],
  "detective.evidence.physical": [
    fill("M5 13q-3-3 0-6l4 1 1 5-2 4-3-1ZM15 6q-3-3 0-5l4 1 1 5-2 4-3-1Z", "wood"),
    path("M3 20h17M6 8l2 4m8-11 2 4", 1.3),
  ],
  "detective.evidence.statement": [
    fill("M3 3h18v14h-6l-4 4v-4H3Z", "paper"),
    path("M6 3q-2-3 0-2l2 2m-1 5h10M7 12h7"),
  ],
  "detective.evidence.document": [
    fill("M5 3h10l4 4v14H5Z", "paper"),
    path("M15 3v5h4M8 11h8m-8 4h6m-6 3h5M7 4q2-2 3 0", 1.45),
  ],
  "detective.evidence.photo": [
    fill("M3 5h18v15H3Z", "paper"),
    fill("M5 17l5-7 4 4 3-3 2 6Z", "spruce"),
    path("M16 7q1-3 3 0m-3 0q-1-3-3 0", 1.4),
  ],
  "detective.evidence.timeline": [
    path("M3 14h18M5 10v8M12 9v9m7-8v8M12 4q2-3 4-1-1 4-4 4m0-3q-2 0-4-2", 1.6),
    fill(
      "M5 12a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
      "brass",
    ),
  ],
  "detective.evidence.observation": [
    path("M2 12q10-12 20 0-10 12-20 0ZM2 12q-1-3 2-5m18 5q1-3-2-5"),
    fill("M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "brass"),
    path("M12 10v4", 1.5),
  ],
  "detective.interview.question": [
    path("M3 5h18v13h-7l-4 3v-3H3zM6 5 4 2q1-1 4 3m2 3q5-3 6 1 0 2-4 3v1m0 3h.1"),
  ],
  "detective.hint": [
    fill("M8 5h8l2 4-2 10H8L6 9Z", "wood"),
    path("M8 5V3h8v2M5 20h14"),
    fill("M12 8q4 4 0 9-4-5 0-9Z", "brass"),
    path("M5 3q-1 3 2 4m12-4q1 3-2 4", 1.3),
  ],
  "detective.deduction.link": [
    path(
      "M9 9 6 12q-3 3 0 6 3 2 6-1l3-3M15 15l3-3q3-3 0-6-3-2-6 1l-3 3m-1 5 8-8M4 16l-1 2m17-12 1-2",
      1.9,
    ),
  ],
  "detective.deduction.submit": [
    fill("M3 6h18v13H3Z", "paper"),
    path("M3 6l9 7 9-7M3 19l7-7m11 7-7-7"),
    fill("M12 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "falu"),
    path("M10 15l1.4 1.5L14 13", 1.4),
  ],
  "detective.deduction.review": [
    fill("M4 3h14v18H4Z", "paper"),
    path("M7 7h8m-8 4h6M15 14q4-3 5 0 0 2-3 3v1m0 2h.1M5 3q2-2 4 0", 1.5),
  ],
  "detective.subtitle": [path("M3 5h18v14H3Z M6 11h5m2 0h5M6 15h12M6 5q0-2 2-2l2 2", 1.7)],
  "detective.transcript": [
    path("M4 4h13v13h-4l-4 3v-3H4zM17 7h4v13h-3l-2 2M7 4q-1-3 1-2l2 2M7 8h7m-7 4h5", 1.6),
  ],
  "detective.search": [
    path("M10 3a7 7 0 1 0 7 7 7 7 0 0 0-7-7ZM15 15q6 1 7 7l-3-2-4-5M19 19l2-1", 1.8),
  ],
  "detective.case.done": [
    fill(
      "M12 3q3-2 5 2 4 0 4 4 2 3-1 6-1 4-5 4l-3 3-3-3q-4 0-5-4-3-3-1-6 0-4 4-4 2-4 5-2Z",
      "brass",
    ),
    path("M7 12l3 3 7-7", 2),
  ],
});
