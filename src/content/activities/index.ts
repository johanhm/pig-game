import {
  emptyPantry,
  preserveAvailable,
  produceAvailable,
  recipes,
  type PantryProgress,
} from "../../domain/activities/pantry";
import type { Season } from "../../domain/season";
import {
  gardenCropIds,
  gardenPlots,
  gardenTasks,
  type GardenSession,
  type GardenTask,
} from "../../domain/activities/garden";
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
    instruction: "Sköt fruktträden, bären och grönsakslandet under årets alla årstider.",
  },
  "preserve-kitchen": {
    title: "Saft- och syltköket",
    instruction:
      "Förädla din egen skörd till juice, saft, sylt och inläggningar. En skördekorg räcker till en flaska eller en burk.",
  },
  "root-cellar": {
    title: "Jordkällaren",
    instruction:
      "Förvara skörden, burkarna och flaskorna i den svala jordkällaren. Innehållet finns kvar över vintern och nästa gång du spelar.",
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
  Record<Season, { title: string; instruction: string; success: string }>
> = {
  spring: {
    title: "Vårsådd",
    instruction:
      "Beskär fruktträden, täck bärens jord och så grönsakerna. Vattna sedan där det behövs.",
    success: "Trädgården är redo för sommaren!",
  },
  summer: {
    title: "Sommarens grönsaker",
    instruction:
      "Vattna och stötta plantorna. Körsbär, bär, tomater, gurkor och ärtor är redo att plockas.",
    success: "Sommarens sysslor är klara och skörden ligger i korgen!",
  },
  autumn: {
    title: "Höstens skörd",
    instruction: "Plocka äpplen och päron, dra upp morötterna och städa sedan landet.",
    success: "Höstskörden är bärgad och trädgården redo för vintern!",
  },
  winter: {
    title: "Vinterstädning",
    instruction: "Skydda fruktträdens rötter och håll odlingsbäddarna fria från tung snö.",
    success: "Trädgården får vila tryggt till våren!",
  },
};
const cropText = {
  apple: ["Äppelträd", "🍎"],
  pear: ["Päronträd", "🍐"],
  cherry: ["Körsbärsträd", "🍒"],
  strawberry: ["Jordgubbar", "🍓"],
  "wild-strawberry": ["Smultron", "🍓"],
  tomato: ["Tomater", "🍅"],
  cucumber: ["Gurkor", "🥒"],
  carrot: ["Morötter", "🥕"],
  pea: ["Ärtor", "🫛"],
} as const;
const taskText: Readonly<Record<GardenTask, string>> = {
  plant: "Så frön",
  mulch: "Täck jorden",
  water: "Vattna",
  prune: "Beskär",
  stake: "Bind upp",
  harvest: "Skörda",
  clear: "Rensa och kratta",
  snow: "Skotta snö",
};
export function gardenCards(session: GardenSession) {
  return gardenPlots.map((plot) => ({
    plot,
    name: cropText[gardenCropIds[plot]][0],
    icon: cropText[gardenCropIds[plot]][1],
    task: taskText[gardenTasks(session.season, plot)[session.plots[plot]!]],
    harvest: session.harvest[plot]!,
  }));
}

const preserveText = {
  "apple-juice": ["Äppeljuice", "🧃", "flaska"],
  "pear-juice": ["Päronjuice", "🧃", "flaska"],
  "cherry-syrup": ["Körsbärssaft", "🍒", "flaska"],
  "strawberry-jam": ["Jordgubbssylt", "🍓", "burk"],
  "wild-strawberry-jam": ["Smultronsylt", "🍓", "burk"],
  "tomato-preserve": ["Tomatkonserv", "🍅", "burk"],
  "cucumber-pickle": ["Inlagd gurka", "🥒", "burk"],
  "carrot-pickle": ["Inlagda morötter", "🥕", "burk"],
  "pea-preserve": ["Konserverade ärtor", "🫛", "burk"],
} as const;
const produceText = [
  "Äpplen",
  "Päron",
  "Körsbär",
  "Jordgubbar",
  "Smultron",
  "Tomater",
  "Gurkor",
  "Morötter",
  "Ärtor",
] as const;
export function pantryCards(garden: GardenSession | undefined, saved?: PantryProgress) {
  const p = saved ?? emptyPantry();
  return {
    produce: gardenCropIds.map((id, i) => ({
      id,
      name: produceText[i]!,
      icon: cropText[id][1],
      available: produceAvailable(p, garden, id),
      stored: p.storedProduce[i]!,
      unit: "korg" as const,
    })),
    preserves: recipes.map(({ id, crop }, i) => ({
      id,
      crop,
      ingredient: produceText[gardenCropIds.indexOf(crop)]!,
      name: preserveText[id][0],
      icon: preserveText[id][1],
      unit: preserveText[id][2],
      available: preserveAvailable(p, id),
      stored: p.storedPreserves[i]!,
      ingredients: produceAvailable(p, garden, crop),
    })),
  };
}
