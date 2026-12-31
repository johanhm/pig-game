import { material } from "./geometry";
export type HatStyle = "none" | "flat" | "beret" | "pom" | "hood";
export interface AvatarStyle {
  hat?: HatStyle;
  hair?: "long" | "swept";
  scarf?: boolean;
  apron?: boolean;
  bowtie?: boolean;
  suspenders?: boolean;
  moustache?: boolean;
  rainbow?: boolean;
  star?: boolean;
  width?: number;
  hatColor?: string;
  pinColor?: string;
}
export type AvatarPalette = ReturnType<typeof palette>;
export type AvatarVariant = readonly [
  name: string,
  primary: string,
  secondary: string,
  style: AvatarStyle,
];
export function palette(primary: string, secondary: string) {
  return {
    primary: material("primary", primary),
    accent: material("secondary", secondary),
    skin: material("skin", "#efcfb5"),
    blush: material("blush", "#d9a28d"),
    dark: material("dark", "#453a31"),
    sole: material("sole", "#2b2623"),
    cream: material("cream", "#f3e7d2"),
    metal: material("metal", "#d9bc72", 0.43, 0.2),
    black: material("eye", "#28231f", 0.55),
    white: material("glint", "#fff6e8"),
    pink: material("pink", "#e48399"),
    orange: material("orange", "#e39b3f"),
    red: material("red", "#c94d48"),
    lightblue: material("blue", "#79b6ed"),
    green: material("green", "#79cda6"),
    purple: material("purple", "#b18bdd"),
  };
}
// Portrait-informed visual variants: keep authored names, clothing colors, hats, hair, star and eyes.
export const variants: readonly AvatarVariant[] = [
  ["Johan", "#b85c38", "#304d60", { hat: "flat", scarf: true }],
  ["Jennie", "#587da8", "#d8c4b5", { hat: "none", hair: "swept" }],
  ["Hamna", "#5c7dff", "#f3d46b", { hat: "none", hair: "long", rainbow: true, star: true }],
  ["Marta", "#d56a46", "#fff0d0", { hat: "beret", apron: true, pinColor: "#b94e42", width: 1.04 }],
  ["Rune", "#7f8f4e", "#efe0b0", { hat: "flat", scarf: true, moustache: true, width: 0.91 }],
  ["Kim", "#4e6e8f", "#f4d08d", { hat: "pom", hatColor: "#d99144", apron: true, width: 1.09 }],
  ["Berta", "#4f7a96", "#f2d39e", { hat: "flat", hatColor: "#304d60", scarf: true, width: 0.98 }],
  [
    "Stig",
    "#c68a4e",
    "#f5edd2",
    {
      hat: "pom",
      hatColor: "#b84940",
      bowtie: true,
      moustache: true,
      width: 1.01,
    },
  ],
  ["Lollo", "#627a4a", "#f2d48a", { hat: "hood", scarf: true, width: 0.94 }],
  ["Ulla", "#8d6a44", "#f0ddb7", { hat: "beret", pinColor: "#e7be68", apron: true, width: 1.08 }],
  ["Per", "#556c44", "#ead8ab", { hat: "flat", suspenders: true, width: 1.09 }],
  ["Signe", "#ba7a49", "#f4d48a", { hat: "hood", width: 0.92 }],
];
