import type { DayPhase } from "../season";
export const careId = "animal-care" as const;
export type AnimalCareTask = "feed" | "eggs" | "shelter";
export interface AnimalCareSession {
  readonly id: typeof careId;
  readonly phase: DayPhase;
}
export interface AnimalCareProgress {
  readonly day: number;
  readonly fed: boolean;
  readonly eggsCollected: boolean;
  readonly sheltered: boolean;
  readonly totals: {
    readonly feedingDays: number;
    readonly eggs: number;
    readonly eveningDays: number;
  };
}
export function emptyAnimalCare(): AnimalCareProgress {
  return {
    day: 1,
    fed: false,
    eggsCollected: false,
    sheltered: false,
    totals: { feedingDays: 0, eggs: 0, eveningDays: 0 },
  };
}
export function advanceAnimalCareDay(care: AnimalCareProgress, day: number): AnimalCareProgress {
  return !Number.isSafeInteger(day) || day <= care.day
    ? care
    : { ...care, day, fed: false, eggsCollected: false, sheltered: false };
}
export function performAnimalCare(
  care: AnimalCareProgress,
  task: AnimalCareTask,
  phase: DayPhase,
): AnimalCareProgress {
  switch (task) {
    case "feed":
      return care.fed
        ? care
        : {
            ...care,
            fed: true,
            totals: {
              ...care.totals,
              feedingDays: Math.min(Number.MAX_SAFE_INTEGER, care.totals.feedingDays + 1),
            },
          };
    case "eggs":
      return care.eggsCollected
        ? care
        : {
            ...care,
            eggsCollected: true,
            totals: {
              ...care.totals,
              eggs: Math.min(Number.MAX_SAFE_INTEGER - 1, care.totals.eggs + 2),
            },
          };
    case "shelter":
      return care.sheltered || (phase !== "evening" && phase !== "night")
        ? care
        : {
            ...care,
            sheltered: true,
            totals: {
              ...care.totals,
              eveningDays: Math.min(Number.MAX_SAFE_INTEGER, care.totals.eveningDays + 1),
            },
          };
    default:
      return care;
  }
}
function validCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
export function decodeAnimalCare(value: unknown): AnimalCareProgress | null {
  if (!value || typeof value !== "object") return null;
  const { day, fed, eggsCollected, sheltered, totals } = value as Partial<AnimalCareProgress>;
  if (
    !validCount(day) ||
    day < 1 ||
    typeof fed !== "boolean" ||
    typeof eggsCollected !== "boolean" ||
    typeof sheltered !== "boolean" ||
    !totals ||
    typeof totals !== "object"
  )
    return null;
  const { feedingDays, eggs, eveningDays } = totals;
  if (
    !validCount(feedingDays) ||
    !validCount(eggs) ||
    !validCount(eveningDays) ||
    feedingDays > day ||
    eveningDays > day ||
    eggs % 2 !== 0 ||
    eggs / 2 > day ||
    (fed ? feedingDays < 1 : feedingDays >= day) ||
    (eggsCollected ? eggs < 2 : eggs / 2 >= day) ||
    (sheltered ? eveningDays < 1 : eveningDays >= day)
  )
    return null;
  return { day, fed, eggsCollected, sheltered, totals: { feedingDays, eggs, eveningDays } };
}
