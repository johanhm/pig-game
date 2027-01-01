/** A fictional in-game resource, entirely separate from real mushroom identification. */
export const mushroomId = "mushroom-forage" as const;
export const mushroomSlots = [0, 1, 2] as const;
export type MushroomSlot = (typeof mushroomSlots)[number];
export interface MushroomProgress {
  readonly day: number;
  readonly pickedSlots: readonly MushroomSlot[];
  readonly picked: number;
  readonly processed: number;
  readonly stored: number;
}
export function mushroomPatch(day: number, previous?: MushroomProgress): MushroomProgress {
  if (previous && day <= previous.day) return previous;
  return {
    day,
    pickedSlots: [],
    picked: previous?.picked ?? 0,
    processed: previous?.processed ?? 0,
    stored: previous?.stored ?? 0,
  };
}
export const freshMushrooms = (stock: MushroomProgress) => stock.picked - stock.processed;
export const preparedMushrooms = (stock: MushroomProgress) => stock.processed - stock.stored;
export function pickMushroom(stock: MushroomProgress, slot: MushroomSlot): MushroomProgress {
  if (
    !mushroomSlots.includes(slot) ||
    stock.pickedSlots.includes(slot) ||
    stock.picked >= Number.MAX_SAFE_INTEGER
  )
    return stock;
  return { ...stock, pickedSlots: [...stock.pickedSlots, slot].sort(), picked: stock.picked + 1 };
}
export function prepareMushroom(stock: MushroomProgress): MushroomProgress {
  return freshMushrooms(stock) < 1 ? stock : { ...stock, processed: stock.processed + 1 };
}
export function storeMushroom(stock: MushroomProgress, deposit: boolean): MushroomProgress {
  if (deposit ? preparedMushrooms(stock) < 1 : stock.stored < 1) return stock;
  return { ...stock, stored: stock.stored + (deposit ? 1 : -1) };
}
const count = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
export function decodeMushrooms(value: unknown): MushroomProgress | null {
  if (!value || typeof value !== "object") return null;
  const { day, pickedSlots, picked, processed, stored } = value as Partial<MushroomProgress>;
  if (
    !count(day) ||
    day < 1 ||
    !Array.isArray(pickedSlots) ||
    pickedSlots.some((slot) => !mushroomSlots.includes(slot)) ||
    new Set(pickedSlots).size !== pickedSlots.length ||
    !count(picked) ||
    !count(processed) ||
    !count(stored) ||
    picked < pickedSlots.length ||
    picked - pickedSlots.length > (day - 1) * mushroomSlots.length ||
    processed > picked ||
    stored > processed
  )
    return null;
  return { day, pickedSlots: [...pickedSlots].sort(), picked, processed, stored };
}
