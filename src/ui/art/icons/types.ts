/** Original line-and-enamel pictograms. Animal details are integrated into the
 * semantic outline, rather than a separate decorative sticker. */
export type IconTone = "brass" | "spruce" | "falu" | "paper" | "rose" | "blue" | "stone" | "wood";
export interface IconLayer {
  readonly d: string;
  readonly fill?: IconTone | "current";
  readonly strokeWidth?: number;
  readonly outline?: boolean;
}
export const line = (d: string, strokeWidth?: number): IconLayer => ({ d, strokeWidth });
export const enamel = (d: string, fill: IconTone | "current", outline = true): IconLayer => ({
  d,
  fill,
  outline,
});
export function defineIcons<const T extends Readonly<Record<string, readonly IconLayer[]>>>(
  icons: T,
): T {
  return icons;
}
