import type { ActivityId } from "../../domain/activities";

export interface ActivityText {
  readonly title: string;
  readonly instruction: string;
  readonly action?: string;
  readonly performed?: string;
  readonly success?: string;
}

/** World placement IDs may use these activity keys directly or bind multiple props to one kind. */
export const activityText: Readonly<Record<ActivityId, ActivityText>> = {
  fika: {
    title: "Fikakorgen",
    instruction: "Det finns en bulle på fatet. Ta en fikapaus!",
    action: "Ta en bulle",
    performed: "Mums! En ny bulle dyker upp i korgen.",
  },
  rest: {
    title: "Solbänken",
    instruction: "Sätt dig en stund och vila fötterna.",
    action: "Sätt dig",
    performed: "Plats för två. Så skönt att vila en stund.",
  },
  "squeaky-drawer": {
    title: "Den knasiga kökslådan",
    instruction: "Något piper i lådan. Vågar du öppna den?",
    action: "Öppna lådan",
    performed: "KVACK! En liten gummianka tittar fram.",
  },
  "toy-ball-target": {
    title: "Rulla bollen",
    instruction: "Knuffa bollen en ruta i taget till stjärnan. Runda stenarna!",
    success: "Mitt i prick! Bollen hittade stjärnan.",
  },
  "balance-scale": {
    title: "Vågens gåta",
    instruction: "Lägg alla tre vikterna på vågen så att båda sidor blir lika tunga.",
    success: "Perfekt balans!",
  },
  "toy-gate": {
    title: "Den lilla leksaksgrinden",
    instruction: "Vrid de tre klossarna så att pilarna pekar som på skylten.",
    success: "Klick! Leksaksgrinden är öppen.",
  },
};
