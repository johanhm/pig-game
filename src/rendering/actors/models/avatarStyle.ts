import { material } from "./geometry";
import { surfaceMaterial, type CharacterSurface } from "./characterSurface";
export type HatStyle = "none" | "flat" | "beret" | "pom" | "hood";
export type AvatarOutfit = "work" | "indoor" | "kitchen" | "pajamas" | "spa";
export interface AvatarStyle {
  outfit?: AvatarOutfit;
  hat?: HatStyle;
  workCap?: boolean;
  hair?: "long" | "swept" | "quiff";
  wavyHair?: boolean;
  hairHighlight?: string;
  shortBeard?: boolean;
  lively?: boolean;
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
  face?: "square" | "oval" | "long" | "round" | "weathered";
  hairColor?: string;
  skinColor?: string;
  eyeColor?: string;
  wardrobe?:
    | "work"
    | "tailored"
    | "adventure"
    | "dairy"
    | "rake"
    | "kiosk"
    | "sailor"
    | "dance"
    | "lantern"
    | "baker"
    | "overalls"
    | "signal";
}
export type AvatarPalette = ReturnType<typeof palette>;
export type AvatarVariant = readonly [
  name: string,
  primary: string,
  secondary: string,
  style: AvatarStyle,
];
export function palette(
  primary: string,
  secondary: string,
  kind: "human" | "hen" | "unicorn" | "trex" = "human",
  style: AvatarStyle = {},
) {
  const surface: CharacterSurface =
    kind === "human"
      ? style.lively && style.outfit !== undefined && style.outfit !== "work"
        ? "knit"
        : "canvas"
      : kind === "hen"
        ? "feather"
        : kind === "unicorn"
          ? "fur"
          : "scale";
  return {
    primary: surfaceMaterial("primary", primary, surface, 0.88, kind === "trex" ? 0.022 : 0.012),
    accent: surfaceMaterial("secondary", secondary, surface, 0.88, 0.012),
    skin: surfaceMaterial("skin", style.skinColor ?? "#efcfb5", "skin", 0.68, 0.0025),
    blush: material("blush", "#ca917e", 0.73),
    dark: surfaceMaterial(
      "dark",
      style.lively
        ? style.outfit === "pajamas"
          ? "#242b37"
          : style.outfit === "indoor" || style.outfit === "spa"
            ? "#686666"
            : style.outfit === "kitchen"
              ? "#555e61"
              : "#354e61"
        : "#403a33",
      "canvas",
      0.91,
      0.013,
    ),
    sole: surfaceMaterial("sole", "#2c2823", "leather", 0.78, 0.013),
    cream: surfaceMaterial("cream", "#f3e7d2", surface, 0.88, 0.008),
    metal: material("metal", "#d9bc72", 0.43, 0.2),
    black: material("eye", "#28231f", 0.36),
    white: material("glint", "#fff6e8", 0.36),
    hair: surfaceMaterial("hair", style.hairColor ?? secondary, "hair", 0.66, 0.012),
    iris: material("iris", style.eyeColor ?? "#67503a", 0.42),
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
  [
    "Johan",
    "#435d64",
    "#34484b",
    {
      hat: "none",
      workCap: true,
      suspenders: true,
      hair: "quiff",
      scarf: false,
      face: "round",
      hairColor: "#aa784f",
      skinColor: "#eac4b0",
      eyeColor: "#79b6dc",
      shortBeard: true,
      moustache: true,
      lively: true,
      wardrobe: "work",
    },
  ],
  [
    "Jennie",
    "#bd8275",
    "#a26459",
    {
      hat: "none",
      hair: "swept",
      wavyHair: true,
      hairHighlight: "#a37b58",
      face: "round",
      hairColor: "#76503a",
      skinColor: "#efc9bb",
      eyeColor: "#639dcc",
      lively: true,
      wardrobe: "tailored",
      width: 0.93,
    },
  ],
  [
    "Hamna",
    "#5c7dff",
    "#f3d46b",
    {
      hat: "none",
      hair: "long",
      rainbow: true,
      star: true,
      face: "long",
      hairColor: "#e7c469",
      wardrobe: "adventure",
      width: 0.88,
    },
  ],
  [
    "Marta",
    "#d56a46",
    "#fff0d0",
    {
      hat: "beret",
      apron: true,
      pinColor: "#b94e42",
      width: 1.04,
      face: "round",
      hairColor: "#85523d",
      skinColor: "#e9b99a",
      wardrobe: "dairy",
    },
  ],
  [
    "Rune",
    "#7f8f4e",
    "#efe0b0",
    {
      hat: "flat",
      scarf: true,
      moustache: true,
      width: 0.91,
      face: "weathered",
      hairColor: "#8f8271",
      skinColor: "#dbb08c",
      wardrobe: "rake",
    },
  ],
  [
    "Kim",
    "#4e6e8f",
    "#f4d08d",
    {
      hat: "pom",
      hatColor: "#d99144",
      apron: true,
      width: 1.09,
      face: "round",
      hairColor: "#573829",
      wardrobe: "kiosk",
    },
  ],
  [
    "Berta",
    "#4f7a96",
    "#f2d39e",
    {
      hat: "flat",
      hatColor: "#304d60",
      scarf: true,
      width: 0.98,
      face: "square",
      hairColor: "#8d8b7b",
      skinColor: "#deb399",
      wardrobe: "sailor",
    },
  ],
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
      face: "round",
      hairColor: "#7f5842",
      wardrobe: "dance",
    },
  ],
  [
    "Lollo",
    "#627a4a",
    "#f2d48a",
    {
      hat: "hood",
      scarf: true,
      width: 0.94,
      face: "oval",
      hairColor: "#9b5b39",
      wardrobe: "lantern",
    },
  ],
  [
    "Ulla",
    "#8d6a44",
    "#f0ddb7",
    {
      hat: "beret",
      pinColor: "#e7be68",
      apron: true,
      width: 1.08,
      face: "weathered",
      hairColor: "#a6a296",
      skinColor: "#ddb298",
      wardrobe: "baker",
    },
  ],
  [
    "Per",
    "#556c44",
    "#ead8ab",
    {
      hat: "flat",
      suspenders: true,
      width: 1.09,
      face: "square",
      hairColor: "#63452c",
      wardrobe: "overalls",
    },
  ],
  [
    "Signe",
    "#ba7a49",
    "#f4d48a",
    { hat: "hood", width: 0.92, face: "long", hairColor: "#694332", wardrobe: "signal" },
  ],
];
