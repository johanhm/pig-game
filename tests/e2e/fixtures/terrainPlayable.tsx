import { useMemo, useState } from "react";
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
import type { CoordinateTuple } from "../../../src/domain/world/types";
import { avatarStandStatus } from "../../../src/domain/world/terrainCollision";
import { TerrainMaterial, type CellCoord } from "../../../src/domain/terrain";
import { createWorldBootstrapPort } from "../../../src/platform/worldStorage/bootstrapPort";
import { openExistingWorldStorage } from "../../../src/platform/worldStorage";
import {
  TerrainExcavationScene,
  type TerrainDigIntent,
  type TerrainSceneStatus,
} from "../../../src/rendering/runtime/TerrainExcavationScene";

const options = { name: "pig-game-mountain-v4-playable-fixture" };
const linkKey = "terrain-mountain-v4-fixture-link";
const poseKey = "terrain-mountain-v4-fixture-pose";
const worldId = "playable-terrain";
const port = createWorldBootstrapPort(options);

function protectedCells(world: BootstrappedWorld): Set<string> {
  const protectedIds = new Set<string>();
  for (const column of world.plan?.gradeColumns ?? [])
    for (let dy = -1; dy <= 2; dy++)
      protectedIds.add(world.authority.claimId([column.x, column.targetY + dy, column.z]));
  return protectedIds;
}
/** Find a natural exposed practice patch, not a synthetic edited terrain. The
 * actual player still targets and digs via the same gameplay tool path. */
function chooseSpawn(world: BootstrappedWorld, protectedIds: ReadonlySet<string>): CoordinateTuple {
  const { authority } = world;
  for (let distance = 0; distance <= 50; distance++)
    for (let x = -distance; x <= distance; x++)
      for (let offsetZ = -distance; offsetZ <= distance; offsetZ++) {
        if (Math.max(Math.abs(x), Math.abs(offsetZ)) !== distance) continue;
        const z = 220 + offsetZ;
        const y = authority.surfaceHeight(x, z),
          front = authority.surfaceHeight(x, z - 1);
        const target: CellCoord = [x, front - 1, z - 1],
          support: CellCoord = [x, y - 1, z];
        if (
          y < 20 ||
          authority.surfaceHeight(x + 1, z - 10) - authority.surfaceHeight(x + 1, z) < 2 ||
          y !== front ||
          protectedIds.has(authority.claimId(target)) ||
          protectedIds.has(authority.claimId(support))
        )
          continue;
        if (
          authority.sampleBase(target) !== TerrainMaterial.Grass ||
          authority.sampleBase(support) !== TerrainMaterial.Grass
        )
          continue;
        if (
          authority.sample([x, y, z], world.snapshot.terrain) !== TerrainMaterial.Air ||
          authority.sample([x, y + 1, z], world.snapshot.terrain) !== TerrainMaterial.Air
        )
          continue;
        return [x + 0.5, y + 0.001, z + 0.5];
      }
  throw Error("No suitable local terrain practice patch");
}
function Playable({
  world,
  session,
  spawn,
  protectedIds,
  hubView,
}: {
  world: BootstrappedWorld;
  session: TerrainWorldSession;
  spawn: CoordinateTuple;
  protectedIds: ReadonlySet<string>;
  hubView: boolean;
}) {
  const [view, setView] = useState(session.view),
    [status, setStatus] = useState<TerrainSceneStatus | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("Laddar den riktiga terrängen…");
  const [tool, setTool] = useState<"shovel" | "pickaxe">("shovel"),
    [digSequence, setDigSequence] = useState(0),
    [recallSequence, setRecallSequence] = useState(0);
  const descriptor = useMemo(() => terrainDescriptor(world), [world]);
  const excludedBounds = useMemo(
    () => [
      ...(world.plan?.sites.flatMap((site) => site.footprints) ?? []),
      ...(world.plan?.roads.edges.map(({ start, end, halfWidth }) => ({
        minX: Math.min(start.x, end.x) - halfWidth,
        maxX: Math.max(start.x, end.x) + halfWidth,
        minZ: Math.min(start.z, end.z) - halfWidth,
        maxZ: Math.max(start.z, end.z) + halfWidth,
      })) ?? []),
    ],
    [world],
  );
  const handleWindow = (keys: readonly string[]) => {
    void session.loadWindow(keys).then((result) => {
      if (result.ok) setView(result.value);
      else if (result.kind !== "aborted" && result.kind !== "conflict") setMessage(result.message);
    });
  };
  const handleDig = (intent: TerrainDigIntent) => {
    setBusy(true);
    void session
      .dig(intent.origin, intent.target, intent.tool, intent.readyRevisions, protectedIds)
      .then((result) => {
        setView(session.view);
        setBusy(false);
        if (result.status === "removed")
          setMessage(
            result.grants.length ? "Grävt! Materialet är sparat." : "Grävt! Hålet är sparat.",
          );
        else
          setMessage(
            result.message ??
              {
                blocked: "Här går det inte att gräva.",
                "waiting-chunks": "Vänta på terrängen.",
                "out-of-reach": "Gå närmare.",
                "wrong-tool": "Byt verktyg.",
                "already-removed": "Här är redan tomt.",
                "storage-error": "Terrängen behöver laddas om.",
                conflict: "Världen har ändrats. Ladda om.",
              }[result.status],
          );
      });
  };
  return (
    <main
      style={{
        background: "#eef3e6",
        color: "#203b30",
        fontFamily: "system-ui",
        height: "100vh",
        display: "grid",
        gridTemplateRows: "auto 1fr",
      }}
    >
      <section
        aria-label="Gräv på gården"
        style={{
          padding: "0.6rem 1rem",
          display: "flex",
          gap: "0.75rem",
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ fontSize: "1.2rem", margin: 0 }}>Utforska kullarna</h1>
        <button
          style={{ padding: "0.6rem" }}
          aria-pressed={tool === "shovel"}
          onClick={() => setTool("shovel")}
        >
          Spade
        </button>
        <button
          style={{ padding: "0.6rem" }}
          aria-pressed={tool === "pickaxe"}
          onClick={() => setTool("pickaxe")}
        >
          Hacka
        </button>
        <button
          style={{ padding: "0.6rem" }}
          disabled={!status?.ready || !status.target || busy}
          onClick={() => setDigSequence((value) => value + 1)}
        >
          Gräv här (E)
        </button>
        <button
          style={{ padding: "0.6rem" }}
          onClick={() => setRecallSequence((value) => value + 1)}
        >
          Tillbaka till säker plats (R)
        </button>
        <span>WASD / pilar · mellanslag för hopp</span>
        <span role="status">{message}</span>
        <span
          data-terrain-revision={view.subset?.journal.revision ?? -1}
          data-resource-count={view.resourceClaims.length}
          aria-label="Sparad terräng"
        >
          Material: {view.resourceClaims.length}
        </span>
        <span
          aria-label="Terrängstatus"
          data-ready={String(status?.ready ?? false)}
          data-target-cell={status?.target?.join(",") ?? ""}
          data-target-material={status?.targetMaterial ?? ""}
          data-resident={status?.resident ?? 0}
          data-selected={status?.selected ?? 0}
          data-drawable={status?.drawable ?? 0}
          data-distant-columns={status?.distantColumns ?? 0}
          data-distant-triangles={status?.distantTriangles ?? 0}
          data-distant-min-y={status?.distantMinY ?? ""}
          data-distant-max-y={status?.distantMaxY ?? ""}
          data-distant-pending={String(status?.distantPending ?? true)}
          data-distant-failed={String(status?.distantFailed ?? false)}
          data-worker-pending={status?.pending ?? -1}
          data-scene-revision={status?.revision ?? -1}
          data-logical-resident={status?.logicalResident ?? 0}
          data-worker-failures={status?.workerFailures ?? 0}
          data-feet={status?.feet.join(",") ?? ""}
        >
          Terräng: {status?.resident ?? 0} områden
        </span>
      </section>
      <Canvas
        shadows
        dpr={1}
        gl={{ antialias: true }}
        camera={{
          position: [spawn[0] + 8, spawn[1] + 6.5, spawn[2] + 10],
          fov: 58,
          near: 0.1,
          far: 240,
        }}
      >
        <TerrainExcavationScene
          authority={world.authority}
          descriptor={descriptor}
          subset={view.subset}
          dirtyChunks={view.dirtyChunks}
          initialFeet={spawn}
          initialHeading={hubView ? [0, 0, 1] : [0, 0, -1]}
          protectedCellIds={protectedIds}
          visualKnowledge={{
            complete: view.editedColumnsComplete,
            editedColumns: view.editedColumns,
            excludedBounds,
          }}
          controlsPaused={busy}
          tool={tool}
          digSequence={digSequence}
          recallSequence={recallSequence}
          onNeedChunks={handleWindow}
          onDig={handleDig}
          onStatus={(value) => {
            setStatus(value);
            if (value.ready) localStorage.setItem(poseKey, JSON.stringify(value.feet));
          }}
        />
      </Canvas>
    </main>
  );
}
async function start() {
  const raw = localStorage.getItem(linkKey),
    link = raw ? decodeWorldLink(JSON.parse(raw)) : null;
  const result = link
    ? await bootstrapLinkedWorld(port, link)
    : await bootstrapNewWorld(port, worldId, 12345);
  if (!result.ok) throw Error(result.message);
  const world = result.value;
  localStorage.setItem(
    linkKey,
    JSON.stringify({ schemaVersion: 1, worldId, identity: world.authority.identity }),
  );
  const opened = await openExistingWorldStorage(world.authority.codec, options);
  if (!opened.ok) throw Error(opened.message);
  window.addEventListener("pagehide", () => opened.value.close(), { once: true });
  const protection = protectedCells(world);
  const hubView = new URLSearchParams(location.search).get("view") === "hub";
  const hub = world.plan?.sites.find((site) => site.record.roleId === "hub");
  const hubFeet: CoordinateTuple | null = hub
    ? [hub.entry.x, hub.entry.y + 0.001, hub.entry.z]
    : null;
  const oldPose: unknown = JSON.parse(localStorage.getItem(poseKey) ?? "null");
  const candidate: CoordinateTuple | null =
    Array.isArray(oldPose) &&
    oldPose.length === 3 &&
    oldPose.every((value) => typeof value === "number" && Number.isFinite(value))
      ? [oldPose[0], oldPose[1], oldPose[2]]
      : null;
  const spawn =
    hubView && hubFeet
      ? hubFeet
      : candidate &&
          avatarStandStatus(
            (cell) => world.authority.sample(cell, world.snapshot.terrain),
            candidate,
          ) === "safe"
        ? candidate
        : chooseSpawn(world, protection);
  protection.add(
    world.authority.claimId([Math.floor(spawn[0]), Math.floor(spawn[1]) - 1, Math.floor(spawn[2])]),
  );
  createRoot(document.getElementById("root")!).render(
    <Playable
      world={world}
      session={new TerrainWorldSession(world, opened.value)}
      spawn={spawn}
      protectedIds={protection}
      hubView={hubView}
    />,
  );
}
void start().catch((error) => {
  document.body.textContent = error instanceof Error ? error.message : String(error);
  throw error;
});
