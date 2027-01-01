import { freshMushrooms, preparedMushrooms, mushroomPatch } from "../domain/activities/mushrooms";
import type { ActivityProgress } from "../domain/activities";
import type { FarmDiaryStockRow, FarmDiaryView } from "../domain/activities/farmDiary";
import { gardenCards, pantryCards } from "../content/activities";
import { homeFarmName } from "../content/world/homeFarm";
import { gardenPlots, gardenTasks, openGarden, type GardenTask } from "../domain/activities/garden";
import { farmShopBalance, farmShopEggsAvailable } from "../domain/activities/farmShop";
import type { DayPhase, Season } from "../domain/season";

const seasons: Readonly<Record<Season, string>> = {
  spring: "Vår",
  summer: "Sommar",
  autumn: "Höst",
  winter: "Vinter",
};
const completedText: Readonly<Record<GardenTask, string>> = {
  plant: "Sått frön",
  mulch: "Täckt jorden",
  water: "Vattnat",
  prune: "Beskurit",
  stake: "Bundit upp",
  harvest: "Skördat",
  clear: "Rensat och krattat",
  snow: "Skottat snö",
};
type Unit = "korg" | "flaska" | "burk" | "ägg" | "dag" | "svamp" | "portion";
const plural: Readonly<Record<Unit, string>> = {
  korg: "korgar",
  flaska: "flaskor",
  burk: "burkar",
  ägg: "ägg",
  dag: "dagar",
  svamp: "svampar",
  portion: "portioner",
};
function stock(name: string, icon: string, count: number, unit: Unit): FarmDiaryStockRow[] {
  return count > 0
    ? [
        {
          name,
          icon,
          quantity: `${count.toLocaleString("sv-SE")} ${count === 1 ? unit : plural[unit]}`,
        },
      ]
    : [];
}
export function buildFarmDiaryView(
  progress: ActivityProgress,
  season: Season,
  gameDay: number,
  dayPhase: DayPhase = "day",
): FarmDiaryView {
  const care = progress.care,
    shop = progress.pantry?.shop;
  const day = Math.max(1, gameDay, care?.day ?? 0);
  const garden = openGarden(season, progress.garden),
    cards = gardenCards(garden),
    pantry = pantryCards(progress.garden, progress.pantry);
  const crops = gardenPlots.map((plot) => {
    const tasks = gardenTasks(season, plot),
      stage = garden.plots[plot]!,
      card = cards[plot]!;
    return {
      name: card.name,
      icon: card.icon,
      done: tasks.slice(0, stage).map((task) => completedText[task]),
      next: stage < tasks.length ? card.task : null,
      remaining: tasks.length - stage,
    };
  });
  const today = care?.day === day ? care : undefined;
  const mushrooms = mushroomPatch(day, progress.mushrooms);
  return {
    farmName: homeFarmName,
    season: seasons[season],
    day,
    crops,
    completedCrops: crops.filter((crop) => crop.remaining === 0).length,
    harvest: [
      ...pantry.produce.flatMap((item, index) =>
        stock(item.name, item.icon, garden.harvest[index]!, "korg"),
      ),
      ...stock("Plockad spelsvamp", "🍄", mushrooms.picked, "svamp"),
    ],
    prepared: [
      ...pantry.preserves.flatMap((item, index) =>
        stock(item.name, item.icon, progress.pantry?.produced[index] ?? 0, item.unit),
      ),
      ...stock("Förvälld spelsvamp", "🍄", mushrooms.processed, "portion"),
    ],
    pantry: [
      ...[...pantry.produce, ...pantry.preserves].flatMap((item) =>
        stock(item.name, item.icon, item.available, item.unit),
      ),
      ...stock("Ägg", "🥚", farmShopEggsAvailable(shop, care?.totals.eggs ?? 0), "ägg"),
      ...stock("Färsk spelsvamp", "🍄", freshMushrooms(mushrooms), "svamp"),
      ...stock("Förvälld spelsvamp", "🍄", preparedMushrooms(mushrooms), "portion"),
    ],
    cellar: [
      ...[...pantry.produce, ...pantry.preserves].flatMap((item) =>
        stock(item.name, item.icon, item.stored, item.unit),
      ),
      ...stock("Förvälld spelsvamp", "🍄", mushrooms.stored, "portion"),
    ],
    recipesAvailable: [
      ...pantry.preserves.flatMap((item) =>
        stock(item.name, item.icon, item.ingredients, item.unit),
      ),
      ...stock("Förvälld spelsvamp", "🍄", freshMushrooms(mushrooms), "portion"),
    ],
    coins: farmShopBalance(shop),
    sales: [
      ...pantry.produce.flatMap((item, index) =>
        stock(item.name, item.icon, shop?.soldProduce[index] ?? 0, item.unit),
      ),
      ...pantry.preserves.flatMap((item, index) =>
        stock(item.name, item.icon, shop?.soldPreserves[index] ?? 0, item.unit),
      ),
      ...stock("Ägg", "🥚", shop?.soldEggs ?? 0, "ägg"),
    ],
    careTasks: [
      { label: "Mata djuren", done: !!today?.fed },
      { label: "Plocka ägg", done: !!today?.eggsCollected },
      {
        label: "Natta djuren",
        done: !!today?.sheltered,
        waitForEvening: dayPhase !== "evening" && dayPhase !== "night",
      },
    ],
    careTotals: [
      ...stock("Djuren matade", "🐮", care?.totals.feedingDays ?? 0, "dag"),
      ...stock("Insamlade ägg", "🥚", care?.totals.eggs ?? 0, "ägg"),
      ...stock("Kvällar med djuren omhändertagna", "🌙", care?.totals.eveningDays ?? 0, "dag"),
    ],
  };
}
