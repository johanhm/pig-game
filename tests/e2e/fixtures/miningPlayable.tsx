import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Canvas, useFrame } from "@react-three/fiber";
import { Vector3 } from "three";
import {
  bootstrapLinkedWorld,
  bootstrapNewWorld,
  type BootstrappedWorld,
} from "../../../src/application/proceduralBootstrap";
import { TerrainWorldSession } from "../../../src/application/terrainWorldSession";
import { MiningWorldController } from "../../../src/application/miningWorldController";
import { decodeWorldLink } from "../../../src/domain/world/bootstrap";
import { terrainDescriptor } from "../../../src/domain/world/terrainDescriptor";
import { decodeBuiltObject } from "../../../src/domain/construction";
import { CHUNK_SIZE } from "../../../src/domain/terrain";
import type { DrillInput } from "../../../src/domain/mining";
import type { CoordinateTuple } from "../../../src/domain/world/types";
import { createWorldBootstrapPort } from "../../../src/platform/worldStorage/bootstrapPort";
import { openExistingWorldStorage } from "../../../src/platform/worldStorage";
import {
  TerrainWorldLayer,
  TerrainWorldRenderController,
} from "../../../src/rendering/runtime/TerrainWorldLayer";
import { MiningVehicleActor } from "../../../src/rendering/actors/mining/MiningVehicleActor";
import { ConstructionArtwork } from "../../../src/rendering/scenery/constructionArtwork/ConstructionArtwork";
import { MiningScanner } from "../../../src/ui/mining/MiningScanner";
import { chooseMiningLane } from "../../../src/test/miningLane";

const options = { name: "pig-game-v4-mining-playable-fixture" };
const linkKey = "pig-game-v4-mining-fixture-link",
  worldId = "mining-fixture";
const port = createWorldBootstrapPort(options);
type Direction = "idle" | "forward" | "down";
const controls: Record<Direction, DrillInput> = {
  idle: { direction: [0, 0, 1], throttle: 0, dig: false },
  forward: { direction: [0, 0, 1], throttle: 1, dig: false },
  down: { direction: [0, -1, 0], throttle: 1, dig: true },
};
type Ready = Readonly<Record<string, number>>;
function Pump({
  world,
  session,
  controller,
  renderer,
  focus,
  onReady,
  operation,
  onTick,
  onReload,
}: {
  world: BootstrappedWorld;
  session: TerrainWorldSession;
  controller: MiningWorldController;
  renderer: TerrainWorldRenderController;
  focus: CoordinateTuple;
  onReady: (ready: Ready) => void;
  operation: Direction;
  onTick: (input: DrillInput, ready: Ready) => void;
  onReload: () => void;
}) {
  const windowKey = useRef(""),
    loadPending = useRef(false),
    elapsed = useRef(0),
    lastReady = useRef("");
  const focusVector = new Vector3();
  useFrame(({ camera }, dt) => {
    const state = controller.drillState;
    const saved = session.view;
    const currentFocus = controller.recallTarget ?? (state.occupied ? state.position : focus);
    const keys = renderer.requiredKeys(currentFocus);
    const signature = keys.join("|");
    if (
      (signature !== windowKey.current || !saved.subset) &&
      !saved.pending &&
      !loadPending.current
    ) {
      loadPending.current = true;
      void session
        .loadWindow(keys)
        .then((result) => {
          if (result.ok) {
            windowKey.current = signature;
            onReload();
          }
        })
        .finally(() => {
          loadPending.current = false;
        });
    }
    renderer.update(currentFocus, saved.subset, saved.dirtyChunks);
    // Prime the exact logical occupancy only where a current visible chunk
    // exists. A read of one cell builds the corresponding canonical chunk.
    for (
      let x = Math.floor((currentFocus[0] - 8) / CHUNK_SIZE);
      x <= Math.floor((currentFocus[0] + 8) / CHUNK_SIZE);
      x++
    )
      for (
        let y = Math.floor((currentFocus[1] - 8) / CHUNK_SIZE);
        y <= Math.floor((currentFocus[1] + 8) / CHUNK_SIZE);
        y++
      )
        for (
          let z = Math.floor((currentFocus[2] - 8) / CHUNK_SIZE);
          z <= Math.floor((currentFocus[2] + 8) / CHUNK_SIZE);
          z++
        )
          renderer.read([x * CHUNK_SIZE, y * CHUNK_SIZE, z * CHUNK_SIZE]);
    const ready = renderer.readyRevisions;
    const readyKey = Object.entries(ready).sort().join("|");
    if (readyKey !== lastReady.current) {
      lastReady.current = readyKey;
      onReady(ready);
    }
    elapsed.current += Math.min(0.1, dt);
    if (elapsed.current >= 0.12 && !loadPending.current) {
      elapsed.current = 0;
      if (controller.recallTarget || operation !== "idle") onTick(controls[operation], ready);
    }
    const ground = world.authority.surfaceHeight(
      Math.floor(state.position[0]),
      Math.floor(state.position[2]),
    );
    const target = focusVector.set(
      state.position[0],
      Math.max(state.position[1], ground + 1),
      state.position[2],
    );
    camera.position.lerp(target.clone().add(new Vector3(12, 9, 13)), Math.min(1, dt * 4));
    camera.lookAt(target);
  });
  return <TerrainWorldLayer controller={renderer} />;
}

function Playable({ world, session }: { world: BootstrappedWorld; session: TerrainWorldSession }) {
  const lane = useMemo(() => chooseMiningLane(world), [world]);
  const controller = useMemo(
    () => new MiningWorldController(session, lane.facility),
    [session, lane],
  );
  const renderer = useMemo(
    () => new TerrainWorldRenderController(world.authority, terrainDescriptor(world)),
    [world],
  );
  useEffect(() => () => renderer.dispose(), [renderer]);
  const [pose, setPose] = useState(lane.facility.standoff),
    [view, setView] = useState(controller.view);
  const [ready, setReady] = useState<Ready>({}),
    [operation, setOperation] = useState<Direction>("idle");
  const [revision, setRevision] = useState(session.view.header.revision);
  const actionBusy = useRef(false);
  const refresh = () => {
    const now = controller.view;
    setView(now);
    setRevision(session.view.header.revision);
    if (now.exitFeet && now.status === "exited") setPose(now.exitFeet);
  };
  const action = (fn: () => Promise<unknown> | unknown) => {
    if (actionBusy.current) return;
    actionBusy.current = true;
    void Promise.resolve(fn()).finally(() => {
      actionBusy.current = false;
      refresh();
    });
  };
  const renderObjects = session.view.objects.flatMap((object) => {
    const built = decodeBuiltObject(object);
    return built && object.kind === "placed" ? [{ built, placement: object.placement }] : [];
  });
  const boardReady = useMemo(
    () => !view.drill.occupied && controller.previewBoard(pose, ready) === "boarded",
    [controller, pose, ready, revision, view.drill.occupied],
  );
  const readyCount = Object.values(ready).filter(
    (v) => v === session.view.header.terrainRevision,
  ).length;
  return (
    <main
      style={{
        height: "100vh",
        display: "grid",
        gridTemplateRows: "auto 1fr",
        fontFamily: "system-ui",
        background: "#edf3e6",
      }}
    >
      <section
        style={{ padding: 12, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}
      >
        <button disabled={!boardReady} onClick={() => action(() => controller.board(pose, ready))}>
          Kliv in
        </button>
        <button onClick={() => setOperation("forward")}>Kör framåt</button>
        <button onClick={() => setOperation("down")}>Borra nedåt</button>
        <button onClick={() => setOperation("idle")}>Stanna</button>
        <button onClick={() => action(() => controller.scan(ready))}>Skanna</button>
        <button
          onClick={() => {
            setOperation("idle");
            action(() => controller.requestRecall());
          }}
        >
          Hämta tillbaka
        </button>
        <button
          onClick={() => {
            setOperation("idle");
            action(() => controller.exit(ready));
          }}
        >
          Kliv ur
        </button>
        <button
          onClick={() =>
            action(() =>
              controller.dig([pose[0], pose[1] + 1, pose[2]], lane.handTarget, "shovel", ready),
            )
          }
        >
          Gräv med spade
        </button>
        <button
          onClick={() =>
            action(() =>
              controller.build(
                pose,
                lane.buildTarget,
                { piece: "stone-block", rotation: 0 },
                ready,
              ),
            )
          }
        >
          Bygg stenblock
        </button>
        <output
          data-status={view.status}
          data-occupied={String(view.drill.occupied)}
          data-body={view.drill.position.join(",")}
          data-heading={view.drill.heading.join(",")}
          data-dock={lane.facility.center.join(",")}
          data-world-revision={revision}
          data-terrain-revision={session.view.header.terrainRevision}
          data-ready-count={readyCount}
          data-claims={session.view.resourceClaims.length}
          data-stone={view.inventory?.available.stone ?? -1}
          data-builds={renderObjects.length}
          data-generator={world.authority.identity.generatorVersion}
          data-recall={String(!!view.recallFocus)}
          data-player={pose.join(",")}
        >
          {view.status} · Material {session.view.resourceClaims.length} · Sten{" "}
          {view.inventory?.available.stone ?? 0}
        </output>
      </section>
      <div style={{ position: "relative", minHeight: 0 }}>
        <Canvas
          shadows
          dpr={1}
          gl={{ antialias: true }}
          camera={{
            position: [
              lane.facility.center[0] + 12,
              lane.facility.center[1] + 8,
              lane.facility.center[2] + 13,
            ],
            fov: 58,
            far: 240,
          }}
        >
          <color attach="background" args={["#bbd4df"]} />
          <fog attach="fog" args={["#bbd4df", 35, 110]} />
          <hemisphereLight args={["#dcecff", "#747e60", 1.3]} />
          <directionalLight color="#ffe6b7" intensity={2.2} position={[-30, 50, -20]} />
          <Pump
            world={world}
            session={session}
            controller={controller}
            renderer={renderer}
            focus={pose}
            onReady={setReady}
            operation={operation}
            onReload={refresh}
            onTick={(input, proof) =>
              action(() =>
                controller.recallTarget
                  ? controller.finishRecall(proof)
                  : controller.tick(input, proof),
              )
            }
          />
          <MiningVehicleActor
            pose={{
              position: view.drill.position,
              heading: view.drill.heading,
              moving: view.moving,
              drilling: view.drilling,
            }}
          />
          {renderObjects.map(({ built, placement }) => (
            <group
              key={built.entityId}
              position={placement.position}
              rotation={[0, placement.yaw, 0]}
            >
              <ConstructionArtwork piece={built.piece} />
            </group>
          ))}
        </Canvas>
        <div style={{ position: "absolute", right: 10, bottom: 10, width: 290 }}>
          <MiningScanner
            field={view.scan}
            onScan={() => action(() => controller.scan(ready))}
            disabled={!view.drill.occupied}
          />
        </div>
      </div>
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
  createRoot(document.getElementById("root")!).render(
    <Playable world={world} session={new TerrainWorldSession(world, opened.value)} />,
  );
}
void start().catch((error) => {
  document.body.textContent = String(error);
  throw error;
});
