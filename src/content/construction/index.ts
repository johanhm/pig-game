import type { BuildStatus, PieceId } from "../../domain/construction";

export const constructionLabels: Readonly<
  Record<PieceId, { readonly name: string; readonly description: string }>
> = {
  "wood-block": { name: "Träkloss", description: "En träkloss som du kan stapla." },
  "stone-block": { name: "Stenkloss", description: "En stadig stenkloss." },
  shelter: { name: "Lilla kojan", description: "En liten öppen koja med tak och trästolpar." },
  "flower-stand": { name: "Blomsterstånd", description: "Ett litet stånd med glada blommor." },
  "garden-bench": {
    name: "Trädgårdsbänk",
    description: "En träbänk med ryggstöd för gårdens vilopauser.",
  },
  fence: {
    name: "Trästaket",
    description: "Ett två meter långt staket som kan vridas och sättas ihop.",
  },
};
export const buildMessages: Readonly<Record<BuildStatus, string>> = {
  ready: "Här går det fint att bygga!",
  "invalid-world": "Byggmaterialen behöver kontrolleras. Inget har ändrats.",
  "invalid-target": "Välj en annan byggruta.",
  "out-of-reach": "Gå lite närmare.",
  occupied: "Här står något i vägen.",
  unsupported: "Det behövs mark eller en stadig kloss under hela bygget.",
  "waiting-chunks": "Vänta lite medan marken laddas.",
  "insufficient-resources": "Samla mer trä eller sten först.",
  "supports-other-piece": "Ta bort klossen ovanpå först.",
  "not-found": "Det här bygget finns inte längre.",
};
