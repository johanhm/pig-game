import { useCallback, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import {
  bootstrapLinkedWorld,
  bootstrapNewWorld,
  type BootstrappedWorld,
} from "../../../src/application/proceduralBootstrap";
import { TerrainWorldSession } from "../../../src/application/terrainWorldSession";
import { decodeWorldLink } from "../../../src/domain/world/bootstrap";
import { terrainDescriptor } from "../../../src/domain/world/terrainDescriptor";
import { avatarStandStatus, type TerrainReader } from "../../../src/domain/world/terrainCollision";
import { chunkKey, splitCell, type CellCoord } from "../../../src/domain/terrain";
import type {
  CoordinateTuple,
  AssetManifest,
  AssetManifestEntry,
} from "../../../src/domain/world/types";
import { createWorldBootstrapPort } from "../../../src/platform/worldStorage/bootstrapPort";
import { openExistingWorldStorage } from "../../../src/platform/worldStorage";
import {
  TerrainExcavationScene,
  type TerrainSceneStatus,
} from "../../../src/rendering/runtime/TerrainExcavationScene";
import { OpenWorldScenery } from "../../../src/rendering/scenery/OpenWorldScenery";
import {
  resolvePlannedInitialPose,
  selectPlannedOpenWorldView,
  resolvePlannedWorldLocation,
} from "../../../src/application/plannedOpenWorldView";
import { mountainStarterSiteTemplates } from "../../../src/content/world/mountainSiteTemplates";
import {
  worldMapKey,
  createMapCheckpoint,
  decodeMapCheckpoint,
  type MapCheckpoint,
} from "../../../src/domain/world/mapDiscovery";
import { useWorldMap, type UpdateMapCheckpoint } from "../../../src/app/useWorldMap";
import { defaultGameState } from "../../../src/application/progression";
import { playerCharacters } from "../../../src/content/gameContent";
import { environmentAssets } from "../../../src/content/world/environmentAssets";
import { GameShell, GameModal, type OverlayOwner } from "../../../src/ui/shell";
import { ExplorationHud } from "../../../src/ui/hud/ExplorationHud";
import { ExplorationMapHud, WorldMapPanel } from "../../../src/ui/map";

const options = { name: "pig-game-map-v4-real-fixture" };
const checkpointKey = "pig-game-map-v4-fixture-checkpoint";
const worldId = "map-playable";
const port = createWorldBootstrapPort(options);
interface FixtureCheckpoint {
  link: { schemaVersion: 1; worldId: string; identity: BootstrappedWorld["authority"]["identity"] };
  feet: CoordinateTuple;
  map: MapCheckpoint;
  yaw: number;
}
function Playable({
  world,
  session,
  checkpoint,
  assets,
}: {
  world: BootstrappedWorld;
  session: TerrainWorldSession;
  checkpoint: FixtureCheckpoint;
  assets: readonly AssetManifestEntry[];
}) {
  const plan = world.plan!,
    descriptor = useMemo(() => terrainDescriptor(world), [world]);
  const [terrain, setTerrain] = useState(session.view),
    [status, setStatus] = useState<TerrainSceneStatus | null>(null);
  const [owner, setOwner] = useState<OverlayOwner>("none"),
    [mapCheckpoint, setMapCheckpoint] = useState(checkpoint.map);
  const [feet, setFeet] = useState(checkpoint.feet);
  const live = useRef(checkpoint);
  const initialFeet = useRef(checkpoint.feet);
  const position = { x: feet[0], y: feet[1], z: feet[2] };
  const logical = resolvePlannedWorldLocation(plan, position);
  const state = {
    ...defaultGameState,
    screen: "overworld" as const,
    worldPosition: position,
    activeSceneId: logical.sceneId,
    worldRegionId: logical.regionId,
  };
  const generated = useMemo(
    () => selectPlannedOpenWorldView(state, world, position, logical.regionId, "solglantan"),
    [world, Math.floor(position.x / 16), Math.floor(position.z / 16), logical.regionId],
  );
  const updateMapCheckpoint = useCallback<UpdateMapCheckpoint>((expectedKey, update) => {
    const prior = live.current.map;
    if (expectedKey !== prior.worldKey) return;
    const next = update(prior);
    if (!next || next === prior) return;
    live.current = { ...live.current, map: next };
    setMapCheckpoint(next);
    localStorage.setItem(checkpointKey, JSON.stringify(live.current));
  }, []);
  const mapController = useWorldMap({
    world: generated,
    worldKey: checkpoint.map.worldKey,
    state,
    checkpoint: mapCheckpoint,
    updateCheckpoint: updateMapCheckpoint,
  });
  const map = mapController.view!;
  const protection = useMemo(
    () =>
      new Set(
        plan.gradeColumns.flatMap((c) =>
          [-1, 0, 1, 2].map((dy) => world.authority.claimId([c.x, c.targetY + dy, c.z])),
        ),
      ),
    [world],
  );
  const excluded = useMemo(() => plan.sites.flatMap((s) => s.footprints), [world]);
  function save() {
    localStorage.setItem(checkpointKey, JSON.stringify(live.current));
  }
  function handleStatus(value: TerrainSceneStatus) {
    setStatus(value);
    if (!value.ready) return;
    const next = value.feet,
      prior = live.current.feet,
      dx = next[0] - prior[0],
      dz = next[2] - prior[2];
    const nextYaw = Math.hypot(dx, dz) > 0.02 ? Math.atan2(dx, dz) : live.current.yaw;
    const p = { x: next[0], y: next[1], z: next[2] },
      targetY = world.authority.surfaceHeight(Math.floor(p.x), Math.floor(p.z));
    const subset = session.view.subset;
    // Fixture's accepted avatar status already attests actual collision and mesh
    // readiness at its feet. Restrict its map recorder to that same local body
    // position and IDB-loaded actual terrain, not arbitrary explored chunks.
    const read: TerrainReader = (cell: CellCoord) =>
      subset &&
      Math.hypot(cell[0] + 0.5 - p.x, cell[1] + 0.5 - p.y, cell[2] + 0.5 - p.z) < 2 &&
      subset.knownKeys.has(chunkKey(splitCell(cell).chunk))
        ? world.authority.sample(cell, subset.journal)
        : "unready";
    live.current = { ...live.current, feet: next, yaw: nextYaw };
    mapController.recordAcceptedPose({
      position: p,
      surfaceY: targetY,
      read,
      movingMode: "walk",
      yaw: nextYaw,
      currentRegionId: resolvePlannedWorldLocation(plan, p).regionId,
    });
    setFeet(next);
    save();
  }
  const close = () => setOwner("none"),
    openMap = () => setOwner("map");
  return (
    <GameShell
      screen="world"
      owner={owner}
      onIntent={(intent) => (intent === "back" ? close() : setOwner("pause"))}
      world={
        <Canvas
          dpr={1}
          shadows
          gl={{ antialias: true }}
          camera={{
            position: [feet[0] + 8, feet[1] + 6, feet[2] - 10],
            fov: 58,
            near: 0.1,
            far: 240,
          }}
        >
          <TerrainExcavationScene
            authority={world.authority}
            descriptor={descriptor}
            subset={terrain.subset}
            dirtyChunks={terrain.dirtyChunks}
            initialFeet={initialFeet.current}
            initialHeading={[0, 0, 1]}
            protectedCellIds={protection}
            visualKnowledge={{
              complete: terrain.editedColumnsComplete,
              editedColumns: terrain.editedColumns,
              excludedBounds: excluded,
            }}
            controlsPaused={owner !== "none"}
            tool="shovel"
            onNeedChunks={(keys) => {
              void session.loadWindow(keys).then((res) => {
                if (res.ok) setTerrain(res.value);
              });
            }}
            onDig={() => undefined}
            onStatus={handleStatus}
          />
          <OpenWorldScenery
            worldView={generated.view}
            assets={assets}
            focusPosition={position}
            discoveredInteractableIds={[]}
            magnifierEnabled={false}
            focusedInteractableId={null}
            nearbyInteractableId={null}
            hideStaticLabels={true}
            hideGenericLabels={true}
            onInteractableClick={() => undefined}
          />
        </Canvas>
      }
      hud={
        <>
          <ExplorationHud
            character={playerCharacters[0]}
            location={map.location}
            objective={map.objective}
            onPause={() => setOwner("pause")}
          />
          <ExplorationMapHud view={map} onOpenMap={openMap} />
          <span
            aria-label="Kartprovsstatus"
            data-ready={String(status?.ready ?? false)}
            data-feet={feet.join(",")}
            data-visited={mapCheckpoint.discovery.surfaceOrder.length}
            data-caves={mapCheckpoint.discovery.caves.length}
            data-selected={mapCheckpoint.selectedId ?? ""}
            data-fingerprint={world.authority.identity.generatorVersion}
            style={{
              position: "absolute",
              bottom: 5,
              left: 5,
              pointerEvents: "none",
              fontSize: 12,
              background: "#20342e",
              color: "#fff5df",
              padding: 4,
            }}
          >
            Kartprov · verklig V4
          </span>
        </>
      }
      overlay={
        owner === "map" ? (
          <GameModal title="Karta" motif="hedgehog" wide onBack={close}>
            <WorldMapPanel view={map} onSelectDestination={mapController.onSelectDestination} />
          </GameModal>
        ) : owner === "pause" ? (
          <GameModal title="Paus" onBack={close}>
            <button onClick={close}>Fortsätt</button>
            <button onClick={openMap}>Karta</button>
          </GameModal>
        ) : null
      }
    />
  );
}
async function start() {
  const raw = JSON.parse(
    localStorage.getItem(checkpointKey) ?? "null",
  ) as Partial<FixtureCheckpoint> | null;
  const link = decodeWorldLink(raw?.link);
  const result = link
    ? await bootstrapLinkedWorld(port, link, mountainStarterSiteTemplates)
    : await bootstrapNewWorld(port, worldId, 12345, mountainStarterSiteTemplates);
  if (!result.ok) throw Error(result.message);
  const world = result.value,
    key = worldMapKey(worldId, world.authority.identity);
  const opened = await openExistingWorldStorage(world.authority.codec, options);
  if (!opened.ok) throw Error(opened.message);
  window.addEventListener("pagehide", () => opened.value.close(), { once: true });
  if (!world.plan) throw Error("Missing actual generated plan");
  const spawn = resolvePlannedInitialPose(world.plan).position;
  const candidate = raw?.feet,
    feet: CoordinateTuple =
      candidate &&
      candidate.length === 3 &&
      candidate.every(Number.isFinite) &&
      avatarStandStatus(
        (cell) => world.authority.sample(cell, world.snapshot.terrain),
        candidate,
      ) === "safe"
        ? candidate
        : [spawn.x, spawn.y + 0.001, spawn.z];
  const map = decodeMapCheckpoint(raw?.map, key) ?? createMapCheckpoint(key);
  const checkpoint: FixtureCheckpoint = {
    link: { schemaVersion: 1, worldId, identity: world.authority.identity },
    feet,
    map,
    yaw: raw?.yaw ?? 0,
  };
  const manifest = await fetch(`${import.meta.env.BASE_URL}assets/models/props/manifest.json`).then(
    (res) => {
      if (!res.ok) throw Error(`Map fixture could not load prop manifest: HTTP ${res.status}`);
      return res.json() as Promise<AssetManifest>;
    },
  );
  createRoot(document.getElementById("root")!).render(
    <Playable
      world={world}
      session={new TerrainWorldSession(world, opened.value)}
      checkpoint={checkpoint}
      assets={[...manifest.entries, ...environmentAssets]}
    />,
  );
}
void start().catch((error) => {
  document.body.textContent = String(error);
  throw error;
});
