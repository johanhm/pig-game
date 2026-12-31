import type { WorldBounds } from "../model";
import { decodeTerrainSpec, type TerrainSpec } from "../terrain";
import type { SavedSite } from "./persistence";
import { boundsOverlap, roadBounds, WORLD_ROAD_SPACING } from "./spatial";
import {
  SITE_LAYOUT_VERSION,
  LEGACY_SITE_SEED,
  REGIONAL_SITE_SIZE,
  ROAD_HALF_WIDTH,
  compareId,
  MAX_ROAD_GRADE,
  materializeSite,
  quarterTurn,
  siteHash,
  sitePlanFingerprint,
  type PlannedSite,
  type SiteTemplate,
  type StarterSitePlan,
  type RegionalSitePlan,
  type PlannedRoadNode,
} from "./sitePlanGeometry";
import {
  SiteTerrainAnalysis,
  chooseFoundationY,
  foundationFits,
  compileGradeColumns,
  roadFits,
  withinTerrain,
  type GradeRequest,
} from "./siteTerrainAnalysis";
import {
  attachSiteApproaches,
  connectRoadGrid,
  plannedGridNodeId,
  siteExitTerminal,
} from "./siteRoutes";

const normalPad = 3;
const fallbackPad = 7;
const roadLimits = [4, 7] as const;
function exactLegacy(templates: readonly SiteTemplate[], records: readonly SavedSite[]): boolean {
  return templates.every((t) =>
    records.some(
      (r) =>
        r.roleId === t.roleId &&
        r.templateId === t.templateId &&
        r.yaw === 0 &&
        r.position.every((n, i) => n === t.legacyPosition[i]),
    ),
  );
}
function overlapsSite(candidate: PlannedSite, others: readonly PlannedSite[]): boolean {
  const exit = roadBounds(candidate.exit, candidate.exit, ROAD_HALF_WIDTH);
  return (
    candidate.footprints.some((b) => !withinTerrain(b)) ||
    !withinTerrain(exit) ||
    candidate.footprints.some((b) => boundsOverlap(b, exit)) ||
    others.some((other) => {
      const otherExit = roadBounds(other.exit, other.exit, ROAD_HALF_WIDTH);
      return (
        boundsOverlap(exit, otherExit) ||
        candidate.footprints.some(
          (a) => boundsOverlap(a, otherExit) || other.footprints.some((b) => boundsOverlap(a, b)),
        ) ||
        other.footprints.some((b) => boundsOverlap(exit, b))
      );
    })
  );
}
function pads(sites: readonly PlannedSite[]): GradeRequest[] {
  return sites.flatMap((s) =>
    s.footprints.map((bounds) => ({
      owner: `site.${s.record.roleId}`,
      bounds,
      targetY: s.record.position[1],
    })),
  );
}
function starterBounds(sites: readonly PlannedSite[]): WorldBounds {
  const positions = sites.flatMap((s) => [s.exit.x, s.record.position[0]]);
  const zs = sites.flatMap((s) => [s.exit.z, s.record.position[2]]);
  return {
    minX: Math.floor(Math.min(...positions) / 26) * 26 - 52,
    maxX: Math.ceil(Math.max(...positions) / 26) * 26 + 52,
    minZ: Math.floor(Math.min(...zs) / 26) * 26 - 52,
    maxZ: Math.ceil(Math.max(...zs) / 26) * 26 + 52,
  };
}
function orderedTemplates(templates: readonly SiteTemplate[]): SiteTemplate[] {
  const sorted = [...templates].sort((a, b) =>
    a.roleId === "hub" ? -1 : b.roleId === "hub" ? 1 : compareId(a.roleId, b.roleId),
  );
  if (
    !sorted.length ||
    sorted[0].roleId !== "hub" ||
    new Set(sorted.map((t) => t.roleId)).size !== sorted.length ||
    new Set(sorted.map((t) => t.templateId)).size !== sorted.length
  )
    throw new Error("Invalid starter templates");
  return sorted;
}
function validatedSites(
  spec: TerrainSpec,
  templates: readonly SiteTemplate[],
  records: readonly SavedSite[],
): PlannedSite[] {
  if (
    records.length !== templates.length ||
    new Set(records.map((r) => r.roleId)).size !== records.length
  )
    throw new Error("Saved site plan has missing or duplicate roles");
  const sites: PlannedSite[] = [];
  for (const t of orderedTemplates(templates)) {
    const r = records.find((record) => record.roleId === t.roleId);
    if (
      !r ||
      r.templateId !== t.templateId ||
      r.position.length !== 3 ||
      !r.position.every(Number.isSafeInteger) ||
      r.position[0] % WORLD_ROAD_SPACING !== 0 ||
      r.position[2] % WORLD_ROAD_SPACING !== 0 ||
      Math.abs(r.position[1]) > (spec.generatorVersion === 3 ? 128 : 32)
    )
      throw new Error(`Invalid saved site: ${t.roleId}`);
    quarterTurn(r.yaw);
    const site = materializeSite(t, r);
    if (overlapsSite(site, sites)) throw new Error(`Overlapping saved site: ${t.roleId}`);
    sites.push(site);
  }
  return sites;
}
function chooseSite(
  analysis: SiteTerrainAnalysis,
  template: SiteTemplate,
  roleId: string,
  others: readonly PlannedSite[],
  fallback: boolean,
  salt: number,
): PlannedSite | undefined {
  const cells = fallback
    ? [...template.candidateGrid, ...template.fallbackGrid]
    : template.candidateGrid;
  const candidates = cells
    .flatMap(([x, z]) =>
      [0, 1, 2, 3].map((turn) => ({
        x,
        z,
        turn,
        rank: siteHash(analysis.spec.seed, `${roleId}:${x}:${z}:${turn}:${salt}`),
      })),
    )
    .sort((a, b) => a.rank - b.rank || a.x - b.x || a.z - b.z || a.turn - b.turn);
  for (const c of candidates) {
    const record: SavedSite = {
      roleId,
      templateId: template.templateId,
      position: [c.x * WORLD_ROAD_SPACING, 0, c.z * WORLD_ROAD_SPACING],
      yaw: (c.turn * Math.PI) / 2,
    };
    const provisional = materializeSite(template, record);
    if (overlapsSite(provisional, others)) continue;
    const y = chooseFoundationY(analysis, provisional.footprints);
    const site = materializeSite(template, {
      ...record,
      position: [record.position[0], y, record.position[2]],
    });
    if (!foundationFits(analysis, site.footprints, y, fallback ? fallbackPad : normalPad)) continue;
    // Access node itself is part of the future graded route.
    const exit = roadBounds(site.exit, site.exit, ROAD_HALF_WIDTH);
    if (
      analysis.hazards(exit).length ||
      Math.abs(analysis.surface(site.exit.x, site.exit.z) - y) > fallbackPad
    )
      continue;
    return site;
  }
  return undefined;
}
function completeStarter(
  analysis: SiteTerrainAnalysis,
  templates: readonly SiteTemplate[],
  records: readonly SavedSite[],
  source: StarterSitePlan["source"],
): StarterSitePlan | undefined {
  const sites = validatedSites(analysis.spec, templates, records);
  const legacy = analysis.spec.generatorVersion === 1 && exactLegacy(templates, records);
  if (
    !legacy &&
    sites.some((s) => !foundationFits(analysis, s.footprints, s.record.position[1], fallbackPad))
  )
    return undefined;
  const reservations = sites.flatMap((s) => s.footprints);
  const bounds = starterBounds(sites);
  const terminals = sites.map(siteExitTerminal);
  for (const limit of legacy ? [12] : roadLimits) {
    const grid = connectRoadGrid(analysis, bounds, terminals, reservations, limit, legacy);
    if (!grid) continue;
    const roads = attachSiteApproaches(analysis, grid, sites, limit, legacy);
    if (!roads) continue;
    let compiled;
    try {
      compiled = compileGradeColumns(analysis, pads(sites), roads.edges);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Grade conflict")) continue;
      throw error;
    }
    if (!legacy && compiled.unsupported.length) continue;
    const legacyConflicts = legacy
      ? [
          ...new Set([
            ...compiled.unsupported,
            ...reservations.flatMap((b) => analysis.hazards(b).map((h) => h.id)),
            ...roads.edges.flatMap((e) =>
              analysis.hazards(roadBounds(e.start, e.end, e.halfWidth)).map((h) => h.id),
            ),
          ]),
        ].sort(compareId)
      : [];
    const savedSites = sites.map((s) => s.record).sort((a, b) => compareId(a.roleId, b.roleId));
    const usedFallback =
      !legacy &&
      (limit > roadLimits[0] ||
        sites.some(
          (s) =>
            !foundationFits(analysis, s.footprints, s.record.position[1], normalPad) ||
            !s.template.candidateGrid.some(
              ([x, z]) =>
                x * WORLD_ROAD_SPACING === s.record.position[0] &&
                z * WORLD_ROAD_SPACING === s.record.position[2],
            ),
        ));
    return {
      spec: analysis.spec,
      layoutVersion: SITE_LAYOUT_VERSION,
      source,
      usedFallback,
      sites,
      savedSites,
      roads,
      gradeColumns: compiled.columns,
      legacyConflicts,
      fingerprint: sitePlanFingerprint(analysis.spec, savedSites, compiled.columns, templates),
    };
  }
  return undefined;
}

/** Explicit old-world migration; seed zero also uses this exact authored plan.
 * Existing site records, when present, are never replaced with a fresh layout. */
export function buildStarterSitePlan(
  spec: TerrainSpec,
  templates: readonly SiteTemplate[],
  options: { readonly savedSites?: readonly SavedSite[]; readonly legacyMigration?: boolean } = {},
): StarterSitePlan {
  if (!decodeTerrainSpec(spec)) throw new Error("Unsupported world terrain version");
  const ordered = orderedTemplates(templates);
  const analysis = new SiteTerrainAnalysis(spec);
  if (options.savedSites !== undefined) {
    const result = completeStarter(analysis, ordered, options.savedSites, "persisted");
    if (!result) throw new Error("Saved site plan cannot be verified; do not regenerate");
    return result;
  }
  if (options.legacyMigration && spec.generatorVersion !== 1)
    throw new Error("Legacy migration requires raw V1 terrain");
  if (spec.generatorVersion === 1 && (options.legacyMigration || spec.seed === LEGACY_SITE_SEED)) {
    const records = ordered.map((t) => ({
      roleId: t.roleId,
      templateId: t.templateId,
      position: t.legacyPosition,
      yaw: 0,
    }));
    const result = completeStarter(analysis, ordered, records, "legacy");
    if (!result) throw new Error("Legacy layout requires an explicit terrain migration");
    return result;
  }
  for (const fallback of [false, true])
    for (let salt = 0; salt < 5; salt++) {
      const sites: PlannedSite[] = [];
      for (const t of ordered) {
        const site = chooseSite(analysis, t, t.roleId, sites, fallback, salt);
        if (!site) break;
        sites.push(site);
      }
      if (sites.length !== ordered.length) continue;
      const plan = completeStarter(
        analysis,
        ordered,
        sites.map((s) => s.record),
        "generated",
      );
      if (plan) return plan;
    }
  throw new Error(
    "No verified terrain-compatible starter layout within deterministic search budget",
  );
}

function regionalPort(
  analysis: SiteTerrainAnalysis,
  axis: "x" | "z",
  coordinate: number,
  offset: number,
): PlannedRoadNode | undefined {
  // Both neighboring regions independently choose the exact same border anchor.
  const positions = [1, 2, 3, 4, 5, 6, 7]
    .map((i) => offset + i * WORLD_ROAD_SPACING)
    .sort(
      (a, b) =>
        siteHash(analysis.spec.seed, `port:${axis}:${coordinate}:${a}`) -
          siteHash(analysis.spec.seed, `port:${axis}:${coordinate}:${b}`) || a - b,
    );
  for (const v of positions) {
    const x = axis === "x" ? coordinate : v,
      z = axis === "x" ? v : coordinate;
    const position = { x, y: analysis.surface(x, z), z };
    const b = roadBounds(position, position, ROAD_HALF_WIDTH);
    if (!withinTerrain(b) || analysis.hazards(b).length || !analysis.supports(x, z, position.y))
      continue;
    // The chosen shared port must be usable from either adjoining cell,
    // not just a point on the border with an impossible grade immediately beyond it.
    const usable = [-1, 1].every((sign) => {
      const nx = x + (axis === "x" ? sign * WORLD_ROAD_SPACING : 0);
      const nz = z + (axis === "z" ? sign * WORLD_ROAD_SPACING : 0);
      if (!withinTerrain({ minX: nx - 2, maxX: nx + 2, minZ: nz - 2, maxZ: nz + 2 })) return false;
      const end = { x: nx, y: analysis.surface(nx, nz), z: nz };
      const corridor = roadBounds(position, end, ROAD_HALF_WIDTH);
      return (
        Math.abs(position.y - end.y) / WORLD_ROAD_SPACING <= MAX_ROAD_GRADE &&
        !analysis.hazards(corridor).length &&
        roadFits(analysis, position, end, ROAD_HALF_WIDTH, roadLimits[1])
      );
    });
    if (usable) return { id: plannedGridNodeId(position), position };
  }
  return undefined;
}

/** Generate exactly one signed owner region on demand. No persistent growing
 * world array and no duplicate story roles. Ports are deterministic shared
 * boundaries, not a promise of an already explored path to the origin. */
export function discoverRegionalSites(
  spec: TerrainSpec,
  templates: readonly SiteTemplate[],
  starter: StarterSitePlan,
  rx: number,
  rz: number,
): RegionalSitePlan {
  if (
    !decodeTerrainSpec(spec) ||
    starter.spec.seed !== spec.seed ||
    starter.spec.generatorVersion !== spec.generatorVersion ||
    !Number.isSafeInteger(rx) ||
    !Number.isSafeInteger(rz)
  )
    throw new Error("Invalid regional discovery identity");
  const x = rx * REGIONAL_SITE_SIZE,
    z = rz * REGIONAL_SITE_SIZE;
  const bounds = { minX: x, maxX: x + REGIONAL_SITE_SIZE, minZ: z, maxZ: z + REGIONAL_SITE_SIZE };
  if (!withinTerrain(bounds)) throw new RangeError("Region outside terrain lattice");
  const regionId = `region.v${spec.generatorVersion}.${spec.seed}.${rx}.${rz}`;
  if (
    starter.sites.some((s) => s.footprints.some((b) => boundsOverlap(b, bounds))) ||
    starter.roads.edges.some((e) => boundsOverlap(roadBounds(e.start, e.end, e.halfWidth), bounds))
  )
    return {
      regionId,
      bounds,
      status: "starter-owned",
      ports: [],
      gradeColumns: [],
      usedFallback: false,
    };
  const analysis = new SiteTerrainAnalysis(spec);
  const ports = [
    regionalPort(analysis, "x", x, z),
    regionalPort(analysis, "x", x + REGIONAL_SITE_SIZE, z),
    regionalPort(analysis, "z", z, x),
    regionalPort(analysis, "z", z + REGIONAL_SITE_SIZE, x),
  ].filter((p): p is PlannedRoadNode => !!p);
  const unavailable: RegionalSitePlan = {
    regionId,
    bounds,
    status: "unavailable",
    ports,
    gradeColumns: [],
    usedFallback: true,
  };
  if (ports.length !== 4 || new Set(ports.map((p) => p.id)).size !== 4) return unavailable;
  const regionalTemplates = templates
    .filter((t) => t.roleId !== "hub")
    .sort((a, b) => compareId(a.templateId, b.templateId));
  if (!regionalTemplates.length) throw new Error("Missing regional farm templates");
  const template =
    regionalTemplates[siteHash(spec.seed, regionId + ":template") % regionalTemplates.length];
  const cells = Array.from({ length: 4 }, (_, i) => i + 2).flatMap((ix) =>
    Array.from({ length: 4 }, (_, j) => [rx * 8 + ix, rz * 8 + j + 2] as const),
  );
  const localTemplate = { ...template, candidateGrid: cells, fallbackGrid: cells };
  const wantSite = siteHash(spec.seed, regionId + ":presence") % 100 < 65;
  // All regions maintain connected ports, even if terrain defers a farm.
  const attempts = wantSite ? [false, true] : [false];
  for (const fallback of attempts) {
    const candidate = wantSite
      ? chooseSite(analysis, localTemplate, `${regionId}.farm`, [], fallback, 0)
      : undefined;
    const sites =
      candidate &&
      candidate.footprints.every(
        (b) =>
          b.minX > bounds.minX &&
          b.maxX < bounds.maxX &&
          b.minZ > bounds.minZ &&
          b.maxZ < bounds.maxZ,
      ) &&
      !ports.some((p) =>
        candidate.footprints.some((b) =>
          boundsOverlap(b, roadBounds(p.position, p.position, ROAD_HALF_WIDTH)),
        ),
      )
        ? [candidate]
        : [];
    if (wantSite && sites.length === 0) continue;
    for (const limit of roadLimits) {
      const terminals = [...ports, ...sites.map(siteExitTerminal)];
      const grid = connectRoadGrid(
        analysis,
        bounds,
        terminals,
        sites.flatMap((s) => s.footprints),
        limit,
        false,
        true,
      );
      if (!grid) continue;
      const roads = attachSiteApproaches(analysis, grid, sites, limit);
      if (!roads) continue;
      try {
        const compiled = compileGradeColumns(analysis, pads(sites), roads.edges);
        if (compiled.unsupported.length) continue;
        return {
          regionId,
          bounds,
          status: "ready",
          ports,
          site: sites[0],
          roads,
          gradeColumns: compiled.columns,
          usedFallback: fallback || limit > roadLimits[0],
        };
      } catch (error) {
        if (!(error instanceof Error) || !error.message.startsWith("Grade conflict")) throw error;
      }
    }
  }
  // An impossible farm never disconnects the region's road network.
  for (const limit of roadLimits) {
    const roads = connectRoadGrid(analysis, bounds, ports, [], limit, false, true);
    if (!roads) continue;
    const compiled = compileGradeColumns(analysis, [], roads.edges);
    if (!compiled.unsupported.length)
      return {
        regionId,
        bounds,
        status: "ready",
        ports,
        roads,
        gradeColumns: compiled.columns,
        usedFallback: true,
      };
  }
  return unavailable;
}
