import type { FarmCase, HideoutOption, PlayerCharacter } from "../game/types";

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
  const isHero = variant === "hero";
  const width = isHero ? 240 : 180;
  const height = isHero ? 220 : 160;

  if (character.id === "jennie") {
    return (
      <img
        className={classNames("art-image", "character-art", `character-art-${variant}`)}
        src="/portraits/jennie-player.svg"
        alt={character.name}
        width={width}
        height={height}
      />
    );
  }

  if (character.id === "hamna") {
    return (
      <svg
        className={classNames("art-svg", "character-art", `character-art-${variant}`)}
        viewBox="0 0 220 220"
        role="img"
        aria-label={character.name}
        width={width}
        height={height}
      >
        <defs>
          <linearGradient id={`hamna-sky-${character.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#eef5ff" />
            <stop offset="100%" stopColor={character.accent} />
          </linearGradient>
          <linearGradient id={`hamna-hair-${character.id}`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#fff2a8" />
            <stop offset="55%" stopColor="#f6d56a" />
            <stop offset="100%" stopColor="#d8a93d" />
          </linearGradient>
          <linearGradient id={`hamna-eye-${character.id}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="#ff6b8a" />
            <stop offset="22%" stopColor="#ffa24f" />
            <stop offset="42%" stopColor="#ffe76a" />
            <stop offset="62%" stopColor="#75d98b" />
            <stop offset="82%" stopColor="#66a8ff" />
            <stop offset="100%" stopColor="#b57cff" />
          </linearGradient>
        </defs>
        <rect x="10" y="10" width="200" height="200" rx="28" fill={`url(#hamna-sky-${character.id})`} />
        <ellipse cx="110" cy="188" rx="84" ry="26" fill="rgba(79, 108, 55, 0.18)" />
        <rect x="90" y="144" width="16" height="48" rx="8" fill="#5b4638" />
        <rect x="116" y="144" width="16" height="48" rx="8" fill="#5b4638" />
        <path d="M74 164 Q110 115 146 164 V188 H74 Z" fill={character.accent} />
        <rect x="88" y="120" width="44" height="38" rx="16" fill="#eef2ff" opacity="0.9" />
        <circle cx="110" cy="86" r="33" fill="#f5cfb5" />
        <path
          d="M71 88 C74 42 145 33 160 78 L160 118 L60 118 L60 92 C60 82 65 79 71 88 Z"
          fill={`url(#hamna-hair-${character.id})`}
        />
        <path
          d="M78 106 C70 138 66 162 76 188 C88 177 92 150 90 114 Z"
          fill={`url(#hamna-hair-${character.id})`}
        />
        <path
          d="M142 104 C148 138 155 164 145 190 C132 177 128 149 130 114 Z"
          fill={`url(#hamna-hair-${character.id})`}
        />
        <path
          d="M98 126 Q110 136 122 126"
          stroke="#9d5f49"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse cx="96" cy="88" rx="7" ry="10" fill="#ffffff" />
        <ellipse cx="124" cy="88" rx="7" ry="10" fill="#ffffff" />
        <ellipse cx="96" cy="88" rx="5.4" ry="8.1" fill={`url(#hamna-eye-${character.id})`} />
        <ellipse cx="124" cy="88" rx="5.4" ry="8.1" fill={`url(#hamna-eye-${character.id})`} />
        <circle cx="96" cy="88" r="1.9" fill="#2664d8" />
        <circle cx="124" cy="88" r="1.9" fill="#2664d8" />
        <circle cx="94.2" cy="85.4" r="1.1" fill="#fff8f0" />
        <circle cx="122.2" cy="85.4" r="1.1" fill="#fff8f0" />
        <path
          d="M110 67 L114 76 L124 77 L116 83 L118 93 L110 88 L102 93 L104 83 L96 77 L106 76 Z"
          fill="#ffd54f"
          stroke="#fff4c2"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (character.avatarStyle === "unicorn") {
    return (
      <svg
        className={classNames("art-svg", "character-art", `character-art-${variant}`)}
        viewBox="0 0 220 220"
        role="img"
        aria-label={character.name}
        width={width}
        height={height}
      >
        <defs>
          <linearGradient id={`unicorn-sky-${character.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#f7fbff" />
            <stop offset="100%" stopColor={character.accent} />
          </linearGradient>
          <linearGradient id={`unicorn-mane-${character.id}`} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0%" stopColor="#ff7ab6" />
            <stop offset="48%" stopColor="#ffd870" />
            <stop offset="100%" stopColor="#7ed7df" />
          </linearGradient>
        </defs>
        <rect x="10" y="10" width="200" height="200" rx="28" fill={`url(#unicorn-sky-${character.id})`} />
        <ellipse cx="110" cy="186" rx="84" ry="28" fill="rgba(78, 113, 69, 0.16)" />
        <circle cx="56" cy="54" r="18" fill="#ffffff" opacity="0.82" />
        <circle cx="72" cy="47" r="14" fill="#ffffff" opacity="0.82" />
        <circle cx="88" cy="55" r="12" fill="#ffffff" opacity="0.82" />
        <path d="M56 160 C68 132 93 112 124 112 C148 112 170 126 178 150 C164 166 136 174 106 174 C85 174 67 169 56 160 Z" fill="#f7f2ff" />
        <ellipse cx="104" cy="140" rx="56" ry="28" fill="#f7f2ff" />
        <path d="M132 114 C144 95 159 84 176 84 C184 84 191 88 195 96 C196 110 186 118 170 120 L147 126 Z" fill="#f7f2ff" />
        <path d="M106 111 C98 85 114 64 140 60 C151 67 149 90 132 111 Z" fill={`url(#unicorn-mane-${character.id})`} />
        <path d="M112 116 C98 100 81 96 64 99 C61 112 70 124 88 132 L106 138 Z" fill={`url(#unicorn-mane-${character.id})`} />
        <path d="M145 76 L154 38 L162 74 Z" fill="#f3d66b" stroke="#fff5cf" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M64 144 L56 190 M90 144 L82 190 M128 146 L132 190 M154 144 L162 188" stroke="#8a6a55" strokeWidth="8" strokeLinecap="round" />
        <path d="M58 140 C52 129 50 117 53 104 C62 111 69 124 71 138 Z" fill={`url(#unicorn-mane-${character.id})`} />
        <circle cx="168" cy="98" r="4.8" fill="#24313a" />
        <circle cx="166.4" cy="96.4" r="1.2" fill="#fff8f1" />
        <ellipse cx="186" cy="106" rx="12" ry="8" fill="#ffe6ef" />
        <circle cx="182" cy="106" r="2" fill="#cf7c92" />
        <circle cx="189.5" cy="106" r="2" fill="#cf7c92" />
        <path d="M173 118 Q180 122 188 118" stroke="#d68ca0" strokeWidth="3" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (character.avatarStyle === "trex") {
    return (
      <svg
        className={classNames("art-svg", "character-art", `character-art-${variant}`)}
        viewBox="0 0 220 220"
        role="img"
        aria-label={character.name}
        width={width}
        height={height}
      >
        <defs>
          <linearGradient id={`trex-sky-${character.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#f8f5df" />
            <stop offset="100%" stopColor="#b8d18b" />
          </linearGradient>
        </defs>
        <rect x="10" y="10" width="200" height="200" rx="28" fill={`url(#trex-sky-${character.id})`} />
        <ellipse cx="110" cy="186" rx="84" ry="28" fill="rgba(88, 97, 42, 0.18)" />
        <path d="M56 168 C60 138 79 122 109 122 C128 122 150 130 166 146 C168 164 154 176 126 180 C97 184 72 180 56 168 Z" fill={character.accent} />
        <path d="M104 122 C103 92 122 68 154 60 C175 54 191 60 196 77 C194 97 179 108 155 110 L126 118 Z" fill={character.accent} />
        <path d="M156 88 L196 82 L164 104 Z" fill="#dfe9b7" />
        <path d="M137 120 L160 98 L151 132 Z" fill="#5e7d37" />
        <path d="M89 129 C75 111 62 106 48 107 C43 118 48 129 63 140 L85 147 Z" fill="#587533" />
        <path d="M90 144 L82 194 M122 146 L128 194" stroke="#584132" strokeWidth="10" strokeLinecap="round" />
        <path d="M95 194 H81 M130 194 H142" stroke="#403127" strokeWidth="5" strokeLinecap="round" />
        <path d="M120 134 L111 149 M136 136 L128 150" stroke="#587533" strokeWidth="7" strokeLinecap="round" />
        <path d="M60 146 C38 145 30 128 38 108 C48 113 57 126 60 146 Z" fill={character.accent} />
        <path d="M48 120 L34 96 L55 108 Z" fill={character.accent} />
        <circle cx="173" cy="79" r="5.6" fill="#1d261b" />
        <circle cx="170.8" cy="77.2" r="1.3" fill="#fffce7" />
        <path d="M154 97 H194" stroke="#213018" strokeWidth="5" strokeLinecap="round" />
        <path d="M158 98 L164 107 L170 98 L176 107 L182 98 L188 107" fill="#fff4d6" />
        <path d="M116 140 C126 133 140 131 152 138" stroke="#91b860" strokeWidth="5" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  const accent = character.accent;

  return (
    <svg
      className={classNames("art-svg", "character-art", `character-art-${variant}`)}
      viewBox="0 0 220 220"
      role="img"
      aria-label={character.name}
      width={width}
      height={height}
    >
      <defs>
        <linearGradient id={`sky-${character.id}`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#fbf7eb" />
          <stop offset="100%" stopColor={accent} />
        </linearGradient>
      </defs>
      <rect x="10" y="10" width="200" height="200" rx="28" fill={`url(#sky-${character.id})`} />
      <ellipse cx="110" cy="185" rx="84" ry="28" fill="rgba(79, 108, 55, 0.22)" />

      {character.avatarStyle === "hen" ? (
        <>
          <ellipse cx="116" cy="120" rx="52" ry="46" fill="#fff5e6" />
          <ellipse cx="96" cy="122" rx="20" ry="18" fill="#f5ead7" />
          <circle cx="131" cy="95" r="26" fill="#fff5e6" />
          <ellipse cx="161" cy="110" rx="18" ry="12" fill="#ffe2a4" />
          <circle cx="127" cy="92" r="4.2" fill="#2d251d" />
          <circle cx="137" cy="91" r="4.5" fill="#2d251d" />
          <circle cx="125.8" cy="90.8" r="1.1" fill="#fff7ea" />
          <circle cx="135.8" cy="89.8" r="1.1" fill="#fff7ea" />
          <path d="M154 101 L176 92 L176 109 Z" fill="#e39b3f" />
          <path d="M148 111 C154 118 153 124 147 126 C142 124 141 117 148 111 Z" fill="#cf544b" />
          <path
            d="M118 65 C123 45 142 43 148 62 C154 44 174 48 172 69"
            fill="#d3544d"
          />
          <path d="M94 131 C76 120 70 103 76 89 C83 96 90 108 94 131" fill="#f3e2ca" />
          <path
            d="M99 164 L93 195 M129 164 L135 195"
            stroke="#c9873e"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <path d="M84 151 C111 164 143 163 168 150" stroke="#efd596" strokeWidth="8" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx="110" cy="150" rx="54" ry="44" fill={accent} />
          <rect x="81" y="160" width="20" height="38" rx="10" fill="#6c4f3c" />
          <rect x="119" y="160" width="20" height="38" rx="10" fill="#6c4f3c" />
          <circle cx="110" cy="84" r="34" fill="#f7cfb4" />
          <path d="M68 78 C82 42 139 37 155 74 L155 88 L68 88 Z" fill="#5b4638" />
          <path d="M63 74 H157 C147 55 78 55 63 74 Z" fill="#304d60" />
          <rect x="73" y="72" width="74" height="10" rx="5" fill="#203240" />
          <path d="M88 123 Q110 137 132 123" stroke="#8c533c" strokeWidth="4" fill="none" />
          <circle cx="98" cy="84" r="4.5" fill="#2d251d" />
          <circle cx="123" cy="84" r="4.5" fill="#2d251d" />
          <path d="M84 139 C101 147 120 147 136 139" stroke="#f4e0b5" strokeWidth="10" strokeLinecap="round" />
        </>
      )}
    </svg>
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
      <path d="M0 120 C60 90 120 94 180 122 C230 146 278 144 320 112 V190 H0 Z" fill={palette.hillA} />
      <path d="M0 135 C58 112 110 116 182 140 C240 160 280 152 320 132 V190 H0 Z" fill={palette.hillB} />
      {farmCase.id === "kvallsviken" ? (
        <path d="M0 154 C42 145 78 143 115 147 C151 151 185 160 225 160 C266 160 292 151 320 146 V190 H0 Z" fill={palette.water} opacity="0.9" />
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
      <path d="M18 52 C28 40 48 42 56 54 C66 42 84 44 92 56" stroke="#ffffff" strokeWidth="8" fill="none" strokeLinecap="round" opacity="0.7" />
    </svg>
  );
}

export function HideoutArt({ hideout }: { hideout: HideoutOption }) {
  const palette =
    hideoutPalettes[hideout.id] ??
    {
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
    <svg className="art-svg hideout-art" viewBox="0 0 220 150" role="img" aria-label={hideout.label}>
      <rect x="0" y="0" width="220" height="150" rx="24" fill="#f9efd1" />
      <path d="M0 112 C42 101 86 95 122 108 C157 120 188 120 220 103 V150 H0 Z" fill={palette.ground} />
      {isCellar ? (
        <>
          <path d="M48 92 Q110 38 172 92" fill={palette.roof} />
          <rect x="64" y="78" width="92" height="42" rx="6" fill={palette.wall} />
          <rect x="95" y="90" width="30" height="30" rx="4" fill={palette.door} />
          <rect x="80" y="90" width="10" height="10" rx="2" fill={palette.trim} />
          <rect x="130" y="90" width="10" height="10" rx="2" fill={palette.trim} />
          <path d="M78 122 Q110 138 142 122" stroke="#d2c7af" strokeWidth="6" strokeLinecap="round" />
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

function OnkiArtLegacy({
  celebrate = false,
}: {
  celebrate?: boolean;
}) {
  return (
    <svg className={classNames("art-svg", "onki-art", celebrate && "onki-art-celebrate")} viewBox="0 0 220 170" role="img" aria-label="Önki">
      <rect x="0" y="0" width="220" height="170" rx="28" fill="#fff2da" />
      <ellipse cx="110" cy="142" rx="76" ry="18" fill="rgba(104, 132, 68, 0.18)" />
      {celebrate ? (
        <>
          <circle cx="42" cy="36" r="8" fill="#f4bc50" />
          <circle cx="178" cy="28" r="7" fill="#de7b4d" />
          <circle cx="154" cy="48" r="6" fill="#7eb266" />
          <circle cx="70" cy="26" r="5" fill="#84b4df" />
        </>
      ) : null}
      <ellipse cx="108" cy="98" rx="62" ry="38" fill="#f1a1a9" />
      <circle cx="165" cy="91" r="28" fill="#f1a1a9" />
      <ellipse cx="171" cy="95" rx="18" ry="13" fill="#f8bdc2" />
      <circle cx="178" cy="88" r="4" fill="#2d251d" />
      <circle cx="175" cy="96" r="2.7" fill="#d56a73" />
      <circle cx="185" cy="96" r="2.7" fill="#d56a73" />
      <path d="M160 71 L151 50 L169 63 Z" fill="#e98c97" />
      <path d="M182 68 L193 48 L198 67 Z" fill="#e98c97" />
      <path d="M56 95 C45 84 41 69 48 58 C59 62 67 76 70 90 Z" fill="#e7969e" />
      <path d="M109 131 L102 152 M133 131 L138 152 M85 131 L80 152 M156 130 L162 151" stroke="#85523f" strokeWidth="7" strokeLinecap="round" />
      <path d="M52 102 Q33 106 34 86" stroke="#85523f" strokeWidth="5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function OnkiArt({
  celebrate = false,
}: {
  celebrate?: boolean;
}) {
  return (
    <svg
      className={classNames("art-svg", "onki-art", celebrate && "onki-art-celebrate")}
      viewBox="0 0 220 170"
      role="img"
      aria-label="Onki"
    >
      <rect x="0" y="0" width="220" height="170" rx="28" fill="#fff2da" />
      <ellipse cx="110" cy="144" rx="76" ry="18" fill="rgba(104, 132, 68, 0.18)" />
      {celebrate ? (
        <>
          <circle cx="42" cy="36" r="8" fill="#f4bc50" />
          <circle cx="178" cy="28" r="7" fill="#de7b4d" />
          <circle cx="154" cy="48" r="6" fill="#7eb266" />
          <circle cx="70" cy="26" r="5" fill="#84b4df" />
        </>
      ) : null}
      <g transform="translate(8 6)">
        <path
          d="M45 97 C31 86 30 65 46 63 C59 62 60 80 48 82 C38 84 38 71 47 70"
          stroke="#8a6556"
          strokeWidth="5"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse cx="88" cy="92" rx="34" ry="28" fill="#e5adb1" />
        <ellipse cx="110" cy="96" rx="60" ry="40" fill="#e5adb1" />
        <ellipse cx="98" cy="108" rx="46" ry="22" fill="#f6d2d4" />
        <ellipse cx="148" cy="88" rx="32" ry="26" fill="#e5adb1" />
        <ellipse cx="168" cy="96" rx="22" ry="16" fill="#f8d2d4" />
        <ellipse cx="168" cy="98" rx="16" ry="11" fill="#edb9bd" opacity="0.65" />
        <ellipse cx="136" cy="58" rx="11" ry="20" transform="rotate(-26 136 58)" fill="#e5adb1" />
        <ellipse cx="158" cy="56" rx="10" ry="19" transform="rotate(18 158 56)" fill="#e5adb1" />
        <ellipse cx="137" cy="60" rx="6" ry="11" transform="rotate(-26 137 60)" fill="#f7d0d2" />
        <ellipse cx="159" cy="59" rx="5.5" ry="10" transform="rotate(18 159 59)" fill="#f7d0d2" />
        <circle cx="145" cy="85" r="3.9" fill="#2d251d" />
        <circle cx="154" cy="88" r="3.2" fill="#2d251d" />
        <circle cx="143.8" cy="83.9" r="1" fill="#fff7ea" />
        <circle cx="153" cy="87" r="0.9" fill="#fff7ea" />
        <circle cx="163" cy="96" r="3" fill="#d97782" />
        <circle cx="173.5" cy="96" r="3" fill="#d97782" />
        <path
          d="M139 102 C145 107 153 107 160 102"
          stroke="#d48d96"
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M86 126 L86 148 M108 128 L108 150 M128 128 L128 150 M151 123 L151 146"
          stroke="#8a6556"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M81 149 H91 M103 151 H113 M123 151 H133 M146 147 H156"
          stroke="#6f4f44"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M86 86 C96 78 108 78 118 84"
          stroke="#f6d2d4"
          strokeWidth="4.5"
          fill="none"
          strokeLinecap="round"
          opacity="0.75"
        />
      </g>
    </svg>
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
      <path d="M111 104 C106 98 109 91 114 91 C119 91 121 98 116 103 C112 107 108 111 111 116" stroke="#f4e0be" strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="126" cy="118" r="3.5" fill="#f4e0be" />
      <rect x="82" y="80" width="10" height="16" rx="2" fill="#f4e0be" />
    </svg>
  );
}
