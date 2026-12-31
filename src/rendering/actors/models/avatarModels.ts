import { humanAvatar } from "./humanModel";
import { henAvatar } from "./henModel";
import { unicornAvatar } from "./unicornModel";
import { rexAvatar } from "./rexModel";
import { type AvatarStyle, variants } from "./avatarStyle";
export { variants, type AvatarStyle };
export type AvatarKind = "human" | "hen" | "unicorn" | "trex";
export function createAvatarModel(
  kind: AvatarKind,
  primaryColor: string,
  secondaryColor: string,
  style: AvatarStyle = {},
) {
  switch (kind) {
    case "human":
      return humanAvatar(primaryColor, secondaryColor, style);
    case "hen":
      return henAvatar(primaryColor, secondaryColor);
    case "unicorn":
      return unicornAvatar(primaryColor, secondaryColor);
    case "trex":
      return rexAvatar(primaryColor, secondaryColor);
  }
}
export function getAvatarVisualStyle(characterId?: string): AvatarStyle {
  if (!characterId) return {};
  return variants.find(([name]) => name.toLowerCase() === characterId.toLowerCase())?.[3] ?? {};
}
