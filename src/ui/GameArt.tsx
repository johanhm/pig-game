import { playerPortrait } from "./playerPortrait";
import { publicAsset } from "./publicAsset";
import type { FarmCase, HideoutOption, PlayerCharacter } from "../domain/model";

const scenePalettes = {
  solglantan: {
    skyTop: "#8ed4ff",
    skyBottom: "#f7e3a0",
    hillA: "#86ba62",
    hillB: "#6d9e4a",
    barn: "#d56a46",
    roof: "#7e3425",
    accent: "#f0ca5b",
    water: "#c9f0ff",
  },
  kvallsviken: {
    skyTop: "#82c2ef",
    skyBottom: "#f8d6a2",
    hillA: "#7ea16c",
    hillB: "#587d62",
    barn: "#d27c53",
    roof: "#5a6571",
    accent: "#f7c976",
    water: "#6eb5cf",
  },
  granbacka: {
    skyTop: "#8cbfd4",
    skyBottom: "#ffd1a1",
    hillA: "#89ad63",
    hillB: "#5c7e4b",
    barn: "#a35e46",
    roof: "#4f342c",
    accent: "#d9b86a",
    water: "#9fd5d0",
  },
} as const;

const hideoutPalettes: Record<
  string,
  {
    wall: string;
    roof: string;
    trim: string;
    door: string;
    ground: string;
  }
> = {
  "sol-red-barn": {
    wall: "#cf5d46",
    roof: "#7b3326",
    trim: "#ffe2b8",
    door: "#5b2d1e",
    ground: "#8abc64",
  },
  "sol-tool-shed": {
    wall: "#c8a173",
    roof: "#4f3b2f",
    trim: "#f1dfbf",
    door: "#7d5437",
    ground: "#88b967",
  },
  "sol-cellar": {
    wall: "#7c8d64",
    roof: "#4f4336",
    trim: "#d8d2bb",
    door: "#3d2e24",
    ground: "#94b46a",
  },
  "sol-rain-shelter": {
    wall: "#9b7356",
    roof: "#6c6f7d",
    trim: "#ebe2ce",
    door: "#5e4937",
    ground: "#7cad62",
  },
  "kva-dance-barn": {
    wall: "#d28056",
    roof: "#5d4f68",
    trim: "#ffebc7",
    door: "#674132",
    ground: "#7ba674",
  },
  "kva-boat-hall": {
    wall: "#7296a3",
    roof: "#475461",
    trim: "#dce8ef",
    door: "#2f4654",
    ground: "#86b8ae",
  },
  "kva-net-shed": {
    wall: "#8b836d",
    roof: "#504b43",
    trim: "#e8dcc2",
    door: "#5c5142",
    ground: "#8eb48b",
  },
  "kva-kelp-cellar": {
    wall: "#6b7d6a",
    roof: "#3d493c",
    trim: "#d0dcc8",
    door: "#31432f",
    ground: "#7ca08c",
  },
  "gra-feed-barn": {
    wall: "#b78b59",
    roof: "#5b4634",
    trim: "#f5e7c6",
    door: "#6a4c32",
    ground: "#8db26c",
  },
  "gra-bastu-barn": {
    wall: "#9f6b4a",
    roof: "#573529",
    trim: "#f2e0bf",
    door: "#5b311f",
    ground: "#86a562",
  },
  "gra-log-stack": {
    wall: "#7d6648",
    roof: "#4b392d",
    trim: "#dbc6a0",
    door: "#584130",
    ground: "#81a45f",
  },
  "gra-hay-loft": {
    wall: "#c4934f",
    roof: "#725432",
    trim: "#ffe7b5",
    door: "#6d4f28",
    ground: "#8db367",
  },
};

function classNames(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function CharacterArt({
  character,
  variant = "card",
}: {
  character: PlayerCharacter;
  variant?: "card" | "hero";
}) {
  const size = variant === "hero" ? 220 : 160;
  return (
    <img
      className={classNames("art-image", "character-art", `character-art-${variant}`)}
      src={playerPortrait(character.id)}
      alt={character.name}
      width={size}
      height={size}
      decoding="async"
    />
  );
}

export function FarmSceneArt({
  farmCase,
  compact = false,
}: {
  farmCase: FarmCase;
  compact?: boolean;
}) {
  const palette = scenePalettes[farmCase.id as keyof typeof scenePalettes];

  return (
    <svg
      className={classNames("art-svg", "farm-scene", compact && "farm-scene-compact")}
      viewBox="0 0 320 190"
      role="img"
      aria-label={farmCase.name}
    >
      <defs>
        <linearGradient id={`farm-sky-${farmCase.id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={palette.skyTop} />
          <stop offset="100%" stopColor={palette.skyBottom} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="320" height="190" rx="24" fill={`url(#farm-sky-${farmCase.id})`} />
      <circle cx="250" cy="40" r="18" fill="#fff4c3" opacity="0.95" />
      <path
        d="M0 120 C60 90 120 94 180 122 C230 146 278 144 320 112 V190 H0 Z"
        fill={palette.hillA}
      />
      <path
        d="M0 135 C58 112 110 116 182 140 C240 160 280 152 320 132 V190 H0 Z"
        fill={palette.hillB}
      />
      {farmCase.id === "kvallsviken" ? (
        <path
          d="M0 154 C42 145 78 143 115 147 C151 151 185 160 225 160 C266 160 292 151 320 146 V190 H0 Z"
          fill={palette.water}
          opacity="0.9"
        />
      ) : null}
      <rect x="168" y="82" width="76" height="54" rx="6" fill={palette.barn} />
      <path d="M158 92 L206 58 L254 92 Z" fill={palette.roof} />
      <rect x="194" y="104" width="22" height="32" rx="4" fill="#593122" />
      <rect x="178" y="98" width="14" height="14" rx="2" fill="#fff0cc" />
      <rect x="220" y="98" width="14" height="14" rx="2" fill="#fff0cc" />
      <path d="M54 130 C64 94 86 83 103 110 C111 89 136 89 141 126 Z" fill="#5c8148" />
      <path d="M40 132 C48 108 61 102 72 120 C81 100 96 103 101 130 Z" fill="#709655" />
      <rect x="92" y="124" width="6" height="24" fill="#6d4f39" />
      <rect x="62" y="122" width="6" height="26" fill="#6d4f39" />
      <rect x="256" y="114" width="32" height="18" rx="4" fill={palette.accent} opacity="0.9" />
      <rect x="248" y="126" width="48" height="8" rx="4" fill="#f6e2af" />
      <path
        d="M18 52 C28 40 48 42 56 54 C66 42 84 44 92 56"
        stroke="#ffffff"
        strokeWidth="8"
        fill="none"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

export function HideoutArt({ hideout }: { hideout: HideoutOption }) {
  const palette = hideoutPalettes[hideout.id] ?? {
    wall: "#b4835e",
    roof: "#624032",
    trim: "#ead9b8",
    door: "#5b3b2e",
    ground: "#86af68",
  };

  const isCellar = hideout.id.includes("cellar");
  const isShed = hideout.id.includes("shed");
  const isLoft = hideout.id.includes("loft");
  const isBarn = hideout.id.includes("barn") || hideout.id.includes("hall");

  return (
    <svg
      className="art-svg hideout-art"
      viewBox="0 0 220 150"
      role="img"
      aria-label={hideout.label}
    >
      <rect x="0" y="0" width="220" height="150" rx="24" fill="#f9efd1" />
      <path
        d="M0 112 C42 101 86 95 122 108 C157 120 188 120 220 103 V150 H0 Z"
        fill={palette.ground}
      />
      {isCellar ? (
        <>
          <path d="M48 92 Q110 38 172 92" fill={palette.roof} />
          <rect x="64" y="78" width="92" height="42" rx="6" fill={palette.wall} />
          <rect x="95" y="90" width="30" height="30" rx="4" fill={palette.door} />
          <rect x="80" y="90" width="10" height="10" rx="2" fill={palette.trim} />
          <rect x="130" y="90" width="10" height="10" rx="2" fill={palette.trim} />
          <path
            d="M78 122 Q110 138 142 122"
            stroke="#d2c7af"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </>
      ) : isShed ? (
        <>
          <path d="M52 86 L110 54 L168 86 Z" fill={palette.roof} />
          <rect x="62" y="84" width="96" height="44" rx="6" fill={palette.wall} />
          <rect x="101" y="92" width="18" height="36" rx="4" fill={palette.door} />
          <rect x="76" y="96" width="16" height="14" rx="3" fill={palette.trim} />
          <path d="M150 115 L176 90" stroke="#8e7a62" strokeWidth="7" strokeLinecap="round" />
        </>
      ) : isLoft ? (
        <>
          <path d="M44 88 L110 42 L176 88 Z" fill={palette.roof} />
          <rect x="58" y="82" width="104" height="44" rx="8" fill={palette.wall} />
          <rect x="96" y="58" width="28" height="18" rx="4" fill={palette.trim} />
          <rect x="100" y="94" width="20" height="32" rx="4" fill={palette.door} />
        </>
      ) : isBarn ? (
        <>
          <path d="M48 88 L110 46 L172 88 Z" fill={palette.roof} />
          <rect x="58" y="82" width="104" height="46" rx="8" fill={palette.wall} />
          <rect x="96" y="94" width="28" height="34" rx="6" fill={palette.door} />
          <path d="M94 111 H126" stroke={palette.trim} strokeWidth="4" />
          <path d="M110 96 V128" stroke={palette.trim} strokeWidth="4" />
          <rect x="76" y="96" width="12" height="12" rx="2" fill={palette.trim} />
          <rect x="132" y="96" width="12" height="12" rx="2" fill={palette.trim} />
        </>
      ) : (
        <>
          <rect x="70" y="74" width="80" height="52" rx="6" fill={palette.wall} />
          <path d="M62 80 L110 50 L158 80 Z" fill={palette.roof} />
          <rect x="100" y="92" width="20" height="34" rx="4" fill={palette.door} />
        </>
      )}
    </svg>
  );
}

export function OnkiArt({ celebrate = false }: { celebrate?: boolean }) {
  return (
    <img
      className={classNames("art-image", "onki-art", celebrate && "onki-art-celebrate")}
      src={publicAsset("/portraits/onki.webp")}
      alt="Onki"
      width={220}
      height={220}
      decoding="async"
    />
  );
}

export function ToiletArt() {
  return (
    <svg className="art-svg toilet-art" viewBox="0 0 220 180" role="img" aria-label="Utedass">
      <rect x="0" y="0" width="220" height="180" rx="28" fill="#f7efd7" />
      <path d="M0 130 C42 116 91 113 126 123 C160 133 190 135 220 124 V180 H0 Z" fill="#9abc72" />
      <path d="M52 70 L110 32 L168 70 Z" fill="#6b4735" />
      <rect x="68" y="68" width="84" height="82" rx="8" fill="#b27a54" />
      <rect x="98" y="88" width="24" height="62" rx="6" fill="#6e442b" />
      <path
        d="M111 104 C106 98 109 91 114 91 C119 91 121 98 116 103 C112 107 108 111 111 116"
        stroke="#f4e0be"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="126" cy="118" r="3.5" fill="#f4e0be" />
      <rect x="82" y="80" width="10" height="16" rx="2" fill="#f4e0be" />
    </svg>
  );
}
