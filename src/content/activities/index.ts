import type { Season } from "../../domain/season";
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
  "seasonal-garden": {
    title: "Säsongsträdgården",
    instruction: "Ta hand om de fyra odlingsbäddarna.",
  },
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

export const gardenText: Readonly<
  Record<Season, { title: string; instruction: string; steps: readonly string[]; success: string }>
> = {
  spring: {
    title: "Vårsådd",
    instruction: "Så frön i varje bädd. Se små gröna skott titta fram!",
    steps: ["Så frön"],
    success: "Alla fyra bäddar är sådda!",
  },
  summer: {
    title: "Sommarens grönsaker",
    instruction: "Vattna varje bädd och skörda sedan de mogna grönsakerna.",
    steps: ["Vattna", "Skörda"],
    success: "Sommarens skörd är i korgen!",
  },
  autumn: {
    title: "Höstens skörd",
    instruction: "Plocka upp äpplena och kratta sedan bort löven i varje bädd.",
    steps: ["Plocka äpplen", "Kratta löv"],
    success: "Äpplen och löv är samlade inför vintern!",
  },
  winter: {
    title: "Vinterstädning",
    instruction: "Skotta bort snön från varje odlingsbädd.",
    steps: ["Skotta snö"],
    success: "Trädgården är skottad och klar!",
  },
};
