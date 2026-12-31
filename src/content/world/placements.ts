import type { DetectiveStageId } from "../../domain/detective";
import type { SceneId } from "../../domain/model";
import type {
  AssetId,
  CoordinateTuple,
  WorldEvidenceTarget,
  WorldPlacement,
  WorldRegionId,
} from "../../domain/world/types";
import { authoredRegions } from "./regionLayout";

const unit: CoordinateTuple = [1, 1, 1];
function global(regionId: WorldRegionId | null, local: CoordinateTuple): CoordinateTuple {
  if (regionId === null) return local;
  const r = authoredRegions.find((r) => r.id === regionId);
  if (!r) throw new Error(`Unknown placement region ${regionId}`);
  return [local[0] + r.origin.x, local[1] + r.origin.y, local[2] + r.origin.z];
}
function prop(
  entityId: string,
  assetId: AssetId,
  regionId: WorldRegionId | null,
  local: CoordinateTuple,
  yaw = 0,
  scale: CoordinateTuple = unit,
  renderOwnership: WorldPlacement["renderOwnership"] = "registry",
): WorldPlacement {
  return {
    entityId,
    assetId,
    renderOwnership,
    pose: { position: global(regionId, local), yaw, scale },
    regionId: regionId ?? undefined,
  };
}

/** A village hub, named approaches, and physical workstations. Do not scatter props
 * randomly in pedestrian/vehicle lanes. Site coordinates are authored local values. */
const hubProps: WorldPlacement[] = [
  prop("hub.festival-board", "prop.signpost", null, [7.5, 0, 5.5]),
  prop("hub.prize-plinth", "prop.crate", null, [10.5, 0, 6], 0, [1.2, 1.3, 1.2]),
  prop("hub.bench", "prop.bench", null, [8.6, 0, 10.8], Math.PI / 2),
  prop("hub.storage-barrel", "prop.barrel", null, [10.8, 0, 10.4]),
  prop("hub.board-lantern", "prop.lantern", null, [7.1, 0, 5.2]),
  ...[8.5, 10.62, 12.74].map((x, i) =>
    prop(`hub.display-fence-${i + 1}`, "prop.fence-rail", null, [x, 0, 3.3]),
  ),
  prop("hub.bench-apple", "prop.apple", null, [8.6, 0.52, 10.6]),
];

// Roadside props are outside each farm fence and outside its center-line spur.
// A 4m lane plus clear shoulders is maintained at every gate.
const gateApproaches = authoredRegions.flatMap((r) => [
  prop(`${r.id}.approach-sign`, "prop.signpost", null, [r.origin.x + 3.45, 0, r.origin.z + 21.0]),
  prop(
    `${r.id}.approach-bench`,
    "prop.bench",
    null,
    [r.origin.x - 4.6, 0, r.origin.z + 21.0],
    Math.PI / 2,
  ),
  prop(`${r.id}.approach-lantern`, "prop.lantern", null, [
    r.origin.x - 4.6,
    0.6,
    r.origin.z + 20.75,
  ]),
]);

const roadsideFieldFence = [30.5, 32.62, 34.74, 36.86, 38.98].map((x, i) =>
  prop(`road.east-field-fence-${i + 1}`, "prop.fence-rail", null, [x, 0, 4.2]),
);

const stationProps: WorldPlacement[] = [
  prop("sol.workbench-handcart", "prop.handcart", "solglantan", [-10, 0, -5.3]),
  prop("sol.repair-crate-b3", "prop.crate", "solglantan", [-11.6, 0, -7.2]),
  prop("kva.maintenance-lantern", "prop.lantern", "kvallsviken", [-10, 0, 2.4]),
  prop("kva.lantern-crate", "prop.crate", "kvallsviken", [-11.6, 0, 2.4]),
  prop("gra.signal-workbench", "prop.crate", "granbacka", [-3.4, 0, -1.7]),
  prop("gra.signal-board", "prop.signpost", "granbacka", [-4.8, 0, -1.7]),
  prop("gra.workbench-lantern", "prop.lantern", "granbacka", [-3.4, 0.7, -1.7]),
  prop("tulip.entry-sign", "prop.signpost", "tulpanfarmen", [2.7, 0, 10.2]),
  prop("tulip.park-crate", "prop.crate", "tulpanfarmen", [2.8, 0, 8.9]),
];

const orchardProps: WorldPlacement[] = [
  // Ordinary orchard entrance: two rail panels leave a 3.28m opening (x16.36..19.64).
  prop("tulip.orchard-gate-west", "prop.fence-rail", "tulpanfarmen", [15.3, 0, 7.5]),
  prop("tulip.orchard-gate-east", "prop.fence-rail", "tulpanfarmen", [20.7, 0, 7.5]),
  {
    ...prop("tulip.orchard-sign", "prop.signpost", "tulpanfarmen", [20.35, 0, 9]),
    displayLabel: "Växthuset via fruktträdgården",
  },
  {
    ...prop("tulip.loading-sign", "prop.signpost", "tulpanfarmen", [25.7, 0, -3.8]),
    displayLabel: "Lastport",
  },
  prop("tulip.delivery-crate", "prop.crate", "tulpanfarmen", [24.5, 0, -0.8]),
  prop("tulip.greenhouse-lantern", "prop.lantern", "tulpanfarmen", [22.5, 0, -1.8]),
  ...[5.0, 1.8].flatMap((z, i) => [
    prop(`tulip.apple-west-${i + 1}`, "nature.apple-tree", "tulpanfarmen", [16.1, 0, z]),
    prop(`tulip.apple-east-${i + 1}`, "nature.apple-tree", "tulpanfarmen", [22.8, 0, z]),
  ]),
  prop("tulip.greenhouse", "building.greenhouse", "tulpanfarmen", [21, 0, -4]),
];

/** Preserve visual ownership explicitly during incremental asset migration. The old
 * renderer still owns these structures/evidence visuals; avoid doubling geometry,
 * draw/collider counts or replacing interactions before the registry is wired. */
const legacyScenery = authoredRegions.flatMap((r) =>
  r.landmarks.map((l) => {
    const id: AssetId =
      l.kind === "barn"
        ? "building.nordic-barn"
        : l.kind === "garden-house"
          ? "building.garden-lodge"
          : "nature.spruce";
    return prop(
      `legacy.${l.id}`,
      id,
      r.id,
      l.position,
      0,
      [l.scale, l.scale, l.scale],
      "legacy-bridge",
    );
  }),
);
const legacyClueProps: WorldPlacement[] = [
  prop("legacy.sol.apple", "prop.apple", "solglantan", [8, 0, 0], 0, unit, "legacy-bridge"),
  prop("legacy.sol.blue-bag", "prop.blue-bag", "solglantan", [-9, 0, 0], 0, unit, "legacy-bridge"),
  prop("legacy.kva.sill", "prop.herring-tin", "kvallsviken", [-9, 0, 0], 0, unit, "legacy-bridge"),
  prop("legacy.gra.lantern", "prop.lantern", "granbacka", [0, 0, -7], 0, unit, "legacy-bridge"),
];
export const staticWorldPlacements: readonly WorldPlacement[] = [
  ...hubProps,
  ...gateApproaches,
  ...roadsideFieldFence,
  ...stationProps,
  ...orchardProps,
  ...legacyScenery,
  ...legacyClueProps,
];

export interface AuthoredFootpathNode {
  readonly id: string;
  readonly position: CoordinateTuple;
  readonly links: readonly string[];
  readonly surface?: "gravel" | "packed-earth";
}
/** Local paths to the village display; no road graphics or vehicles are implied. */
export const authoredFootpathNodes: readonly AuthoredFootpathNode[] = [
  { id: "hub.walkway", position: [6, 0, 8], links: ["ow-start"], surface: "gravel" },
  { id: "hub.board-approach", position: [7.5, 0, 7.2], links: ["hub.walkway"], surface: "gravel" },
  { id: "hub.east-walkway", position: [12, 0, 8.2], links: ["hub.walkway"], surface: "gravel" },
  {
    id: "hub.display-approach",
    position: [12, 0, 4.8],
    links: ["hub.east-walkway"],
    surface: "gravel",
  },
  {
    id: "sol.workbench-west",
    position: global("solglantan", [-12.6, 0, -1.0]),
    links: ["sol-bag"],
    surface: "packed-earth",
  },
  {
    id: "tulip.orchard-junction",
    position: global("tulpanfarmen", [0, 0, 15]),
    links: ["tulpanfarmen.gate"],
    surface: "gravel",
  },
  {
    id: "tulip.orchard-south",
    position: global("tulpanfarmen", [18, 0, 15]),
    links: ["tulip.orchard-junction"],
    surface: "gravel",
  },
  {
    id: "tulip.orchard-gate",
    position: global("tulpanfarmen", [18, 0, 7.5]),
    links: ["tulip.orchard-south"],
    surface: "packed-earth",
  },
  {
    id: "tulip.orchard-path",
    position: global("tulpanfarmen", [18, 0, 2]),
    links: ["tulip.orchard-gate"],
    surface: "packed-earth",
  },
  {
    id: "tulip.greenhouse-approach",
    position: global("tulpanfarmen", [21, 0, -0.5]),
    links: ["tulip.orchard-path"],
    surface: "packed-earth",
  },
  {
    id: "tulip.greenhouse-door",
    position: global("tulpanfarmen", [21, 0, -2]),
    links: ["tulip.greenhouse-approach"],
    surface: "packed-earth",
  },
  {
    id: "tulip.greenhouse-entry",
    position: global("tulpanfarmen", [21, 0, -3.3]),
    links: ["tulip.greenhouse-door"],
  },
];

function sceneFor(region: WorldRegionId | null): SceneId {
  return region === null
    ? "overworld"
    : authoredRegions.find((r) => r.id === region)!.legacySceneId;
}
function marker(
  stageId: DetectiveStageId,
  targetId: string,
  label: string,
  region: WorldRegionId | null,
  position: CoordinateTuple,
  standoff: CoordinateTuple,
  anchorNodeId: string,
): WorldEvidenceTarget {
  const placement = prop(
    `marker.${targetId}`,
    "prop.evidence-tag",
    region,
    position,
    0,
    [1.6, 1.6, 1.6],
  );
  return {
    stageId,
    targetId,
    label,
    regionId: region,
    legacySceneId: sceneFor(region),
    placementId: placement.entityId,
    visualRepresentation: "inspection-marker",
    pendingArt: `Literal illustration/model of ${label} pending; neutral visible inspection marker`,
    position: global(region, position),
    standoff: global(region, standoff),
    anchorNodeId,
    marker: placement,
  };
}
function onObject(
  stageId: DetectiveStageId,
  targetId: string,
  label: string,
  entityId: string,
  region: WorldRegionId,
  standoff: CoordinateTuple,
  anchorNodeId: string,
): WorldEvidenceTarget {
  const placement = staticWorldPlacements.find((p) => p.entityId === entityId);
  if (!placement || placement.regionId !== region || placement.renderOwnership === "legacy-bridge")
    throw new Error(`Missing physical evidence prop ${entityId}`);
  return {
    stageId,
    targetId,
    label,
    regionId: region,
    legacySceneId: sceneFor(region),
    placementId: entityId,
    visualRepresentation: "asset",
    position: placement.pose.position,
    standoff: global(region, standoff),
    anchorNodeId,
  };
}

/** Only added inspect targets. Original case1 clue IDs and NPC interviews already
 * have canonical physical objects and actors; no new duplicate target for those.
 * Neutral evidence-tags identify inspections/document/cloth/track props pending exact art. */
export const worldEvidenceTargets: readonly WorldEvidenceTarget[] = [
  // Old game granted gra-feed from a witness; story now specifically requires physical inspection.
  marker(
    "granbacka",
    "gra-feed",
    "Foderbodens golv",
    "granbacka",
    [-8, 0, -6.5],
    [-7.6, 0, -5.3],
    "gra-left",
  ),
  marker(
    "pig-why",
    "pig-open-gate",
    "Grindens hake",
    "solglantan",
    [1.65, 0.45, 13.1],
    [1.3, 0, 12.1],
    "sol-entry",
  ),
  marker(
    "gold",
    "gold-photo",
    "Fotot vid festbordet",
    null,
    [7.4, 1.1, 5.7],
    [7.5, 0, 7.0],
    "hub.board-approach",
  ),
  marker(
    "gold",
    "gold-base",
    "Sockelns kant",
    null,
    [10.5, 0.9, 6.35],
    [10.5, 0, 7.6],
    "hub.east-walkway",
  ),
  marker(
    "gold",
    "gold-cart-trace",
    "Kärrspåren",
    null,
    [8.7, 0.03, 7.5],
    [8.7, 0, 8.25],
    "hub.walkway",
  ),
  marker(
    "gold",
    "gold-no-force",
    "Monterns baksida",
    null,
    [12.2, 0.25, 3.85],
    [12.2, 0, 4.85],
    "hub.display-approach",
  ),
  marker(
    "gold",
    "gold-kim-sale",
    "Kioskens kvittobok",
    "solglantan",
    [6.8, 0.65, 4.35],
    [6.7, 0, 5.35],
    "sol-kim",
  ),
  marker(
    "gold",
    "gold-kim-label",
    "Inslagningspappret",
    "solglantan",
    [7.45, 0.65, 4.35],
    [7.4, 0, 5.4],
    "sol-kim",
  ),
  marker(
    "gold",
    "gold-repair-order",
    "Beställningslappen",
    "solglantan",
    [6.1, 0.65, 4.8],
    [5.6, 0, 5.5],
    "sol-kim",
  ),
  onObject(
    "gold",
    "gold-rune-cart",
    "Runes handkärra",
    "sol.workbench-handcart",
    "solglantan",
    [-8.5, 0, -5.0],
    "sol-left",
  ),
  marker(
    "gold",
    "gold-cloth",
    "Runes inslagningsduk",
    "solglantan",
    [-11.5, 0.74, -7.15],
    [-12.6, 0, -6.8],
    "sol.workbench-west",
  ),
  marker(
    "gold",
    "gold-repair-book",
    "Runes anteckningsbok",
    "solglantan",
    [-11.9, 0.75, -7.4],
    [-12.7, 0, -7.15],
    "sol.workbench-west",
  ),
  onObject(
    "gold",
    "gold-crate",
    "Låda B-3",
    "sol.repair-crate-b3",
    "solglantan",
    [-12.85, 0, -7.2],
    "sol.workbench-west",
  ),
  marker(
    "gold",
    "gold-berta-log",
    "Bertas arbetslogg",
    "kvallsviken",
    [-9.9, 0.65, 2.4],
    [-9.9, 0, 3.7],
    "kva-berta",
  ),
  onObject(
    "gold",
    "gold-berta-polish",
    "Lyktans beslag",
    "kva.maintenance-lantern",
    "kvallsviken",
    [-10.15, 0, 3.7],
    "kva-berta",
  ),
  marker(
    "gold",
    "gold-signe-keys",
    "Nyckeltavlan",
    null,
    [7.1, 1.0, 5.75],
    [7.0, 0, 7],
    "hub.board-approach",
  ),
  marker(
    "gold",
    "gold-volunteer-roster",
    "Frivilliglistan",
    null,
    [7.7, 1.2, 5.75],
    [7.6, 0, 7.1],
    "hub.board-approach",
  ),
  marker(
    "gold",
    "gold-inventory",
    "Lådförteckningen",
    null,
    [8.1, 0.85, 5.75],
    [8.1, 0, 7.1],
    "hub.board-approach",
  ),
  marker(
    "tulip",
    "tulp-route",
    "Kartan på anslagstavlan",
    null,
    [7.2, 1.2, 5.75],
    [7.1, 0, 7.1],
    "hub.board-approach",
  ),
  marker(
    "tulip",
    "tulp-schedule",
    "Kvällens schema",
    null,
    [7.8, 1.2, 5.75],
    [7.7, 0, 7.1],
    "hub.board-approach",
  ),
  marker(
    "tulip",
    "tulp-order",
    "Kioskens beställningsbok",
    "solglantan",
    [6.8, 0.65, 4.35],
    [6.7, 0, 5.35],
    "sol-kim",
  ),
  marker(
    "tulip",
    "tulp-menu",
    "Kioskens gästlista",
    "solglantan",
    [7.45, 0.65, 4.35],
    [7.4, 0, 5.4],
    "sol-kim",
  ),
  marker(
    "tulip",
    "tulp-receipts",
    "Kioskens leveransregister",
    "solglantan",
    [6.1, 0.65, 4.8],
    [5.6, 0, 5.5],
    "sol-kim",
  ),
  onObject(
    "tulip",
    "tulp-lantern-case",
    "Lyktlådans märkning",
    "kva.lantern-crate",
    "kvallsviken",
    [-11.4, 0, 3.65],
    "kva-berta",
  ),
  marker(
    "tulip",
    "tulp-signal-log",
    "Signalplatsens loggbok",
    "granbacka",
    [-3.45, 0.75, -1.6],
    [-3.5, 0, -0.1],
    "gra-signe",
  ),
  marker(
    "tulip",
    "tulp-invite-draft",
    "Anslaget vid lyktan",
    "granbacka",
    [-4.75, 0.95, -1.58],
    [-4.7, 0, -0.1],
    "gra-signe",
  ),
  marker(
    "tulip",
    "tulp-stage-list",
    "Repetitionslistan",
    "granbacka",
    [-3.05, 0.75, -1.58],
    [-3.0, 0, -0.1],
    "gra-signe",
  ),
  onObject(
    "tulip",
    "tulp-gate-sign",
    "Växthusskylten",
    "tulip.orchard-sign",
    "tulpanfarmen",
    [18.8, 0, 9.1],
    "tulip.orchard-gate",
  ),
  marker(
    "tulip",
    "tulp-hooves",
    "Spåren längs gången",
    "tulpanfarmen",
    [18.2, 0.03, 4.0],
    [18, 0, 5],
    "tulip.orchard-path",
  ),
  marker(
    "tulip",
    "tulp-glimpse",
    "Fönstret vid växthuset",
    "tulpanfarmen",
    [21.7, 1.1, -2.35],
    [21.4, 0, -1.6],
    "tulip.greenhouse-approach",
  ),
  marker(
    "tulip",
    "tulp-delivery",
    "Fraktsedeln",
    "tulpanfarmen",
    [24.5, 0.76, -0.8],
    [23.3, 0, -0.8],
    "tulip.greenhouse-approach",
  ),
  marker(
    "tulip",
    "tulp-gate-latch",
    "Grindens spärr",
    "tulpanfarmen",
    [19.35, 0.55, 7.5],
    [18.2, 0, 7.8],
    "tulip.orchard-gate",
  ),
];

export function evidenceInteractionId(targetId: string): string {
  return `evidence.${targetId}`;
}
export function evidenceNavigationId(targetId: string): string {
  return `evidence-nav.${targetId}`;
}
export function placementsForStage(stageId: string | null | undefined): readonly WorldPlacement[] {
  const active = worldEvidenceTargets.filter((target) => target.stageId === stageId);
  const binding = new Map(
    active.map((t) => [
      t.placementId,
      {
        interactionId: evidenceInteractionId(t.targetId),
        navNodeId: evidenceNavigationId(t.targetId),
      },
    ]),
  );
  return [...staticWorldPlacements, ...active.flatMap((t) => (t.marker ? [t.marker] : []))].map(
    (p) => ({ ...p, ...binding.get(p.entityId) }),
  );
}
