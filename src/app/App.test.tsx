import { act, render, screen, waitFor, within, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import App from "./App";
import { GameProvider } from "./GameProvider";
import {
  loadActiveProceduralGame,
  ACTIVE_PROCEDURAL_GAME_KEY,
} from "../platform/proceduralGameCheckpoint";
import { STORAGE_KEY } from "../platform/storage";
import type {
  WorldSnapshot,
  TerrainPersistenceCodec,
  SavedSite,
} from "../domain/world/persistence";
import type { TerrainIdentity } from "../domain/world/terrainAuthority";
import type { TerrainMaterial, CellCoord } from "../domain/terrain";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { WorldViewportProps } from "../rendering/shared/viewportTypes";
import type { Vector3Like, WorldInteractable } from "../domain/model";
import { canReachPlannedInteraction } from "../application/plannedOpenWorldView";
import { readyStandingSurface } from "../domain/world/facilitySurface";
import { evidenceInteractionId } from "../content/world/placements";

// jsdom has neither native IndexedDB nor WebGL. Replace only those adapters.
// Real bootstrap, terrain authority, site planning, GameProvider, persistence
// of the story checkpoint, rules, App, interaction checks and UI remain live.
// The production browser tests independently exercise actual GPU movement.
const storageBoundary = vi.hoisted(() => ({
  worlds: new Map<string, WorldSnapshot<TerrainIdentity, TerrainMaterial>>(),
  unavailable: false,
}));
vi.mock("../platform/worldStorage", async () => {
  const { createWorldSnapshot } = await import("../domain/world/persistence");
  const { bootstrapFailure } = await import("../domain/world/bootstrap");
  const unavailable = () => bootstrapFailure("unavailable", "Native world storage unavailable");
  const missing = () => bootstrapFailure("not-found", "No such generated world");
  const loadWorld = async (id: string) => {
    if (storageBoundary.unavailable) return unavailable();
    const world = storageBoundary.worlds.get(id);
    return world ? { ok: true as const, value: world } : missing();
  };
  const open = async (codec: TerrainPersistenceCodec<TerrainIdentity, TerrainMaterial>) => {
    if (storageBoundary.unavailable) return unavailable();
    return {
      ok: true as const,
      value: {
        close() {},
        loadWorld,
        async createWorld(worldId: string, identity: TerrainIdentity, sites: readonly SavedSite[]) {
          if (storageBoundary.worlds.has(worldId))
            return bootstrapFailure("conflict", "Already exists");
          const created = createWorldSnapshot(codec, worldId, identity, sites);
          if (created.ok) storageBoundary.worlds.set(worldId, created.value);
          return created;
        },
        // These App composition tests deliberately do not exercise native
        // terrain edits; actual IndexedDB CAS/dig tests are separate.
        async loadChunkDeltas() {
          return bootstrapFailure("unavailable", "No GPU read window in jsdom");
        },
        async commitWorld() {
          return bootstrapFailure("unavailable", "No terrain mutation in jsdom");
        },
      },
    };
  };
  return {
    openWorldStorage: open,
    openExistingWorldStorage: open,
    async readWorldMetadata(id: string) {
      const result = await loadWorld(id);
      return result.ok ? { ok: true as const, value: result.value.header } : result;
    },
  };
});
const renderer = vi.hoisted(() => ({
  latest: null as WorldViewportProps | null,
  available: true,
  readable: true,
  jump: vi.fn(),
  interact: vi.fn(),
  nextTarget: vi.fn(),
  direction: vi.fn(),
}));
vi.mock("../rendering/WorldViewport", async () => {
  const { useEffect } = await import("react");
  function WorldViewport(props: WorldViewportProps) {
    renderer.latest = props;
    const authority = props.terrain?.authority,
      onRead = props.terrain?.onRead,
      onReady = props.terrain?.onReady,
      onAvailability = props.onAvailability,
      onControlBridge = props.onControlBridge;
    useEffect(() => {
      onAvailability?.(renderer.available);
    }, [onAvailability]);
    useEffect(() => {
      if (!authority || !onRead || !renderer.available) return;
      // Synthetic renderer readiness is the boundary under test, but every
      // material is read from the exact real generated/graded terrain.
      const read: TerrainReader = (cell) =>
        renderer.readable ? authority.sampleBase(cell) : "unready";
      onRead(read);
      onReady?.(true, 0, 1);
      return () => onRead(null);
    }, [authority, onRead, onReady]);
    useEffect(() => {
      if (!renderer.available) return;
      onControlBridge?.({
        jump: renderer.jump,
        interact: renderer.interact,
        nextTarget: renderer.nextTarget,
        direction: renderer.direction,
      });
      return () => onControlBridge?.(null);
    }, [onControlBridge]);
    return <div data-testid="render-boundary" />;
  }
  return { WorldViewport };
});
const props = () => {
  if (!renderer.latest?.terrain) throw Error("No real generated terrain bound to viewport");
  return renderer.latest;
};
const read: TerrainReader = (cell: CellCoord) => props().terrain!.authority.sampleBase(cell);
function renderApp() {
  return render(
    <GameProvider>
      <App />
    </GameProvider>,
  );
}
function readyGame() {
  const result = loadActiveProceduralGame();
  if (!result.ok || result.value?.status !== "ready")
    throw Error("Expected valid V4 ready checkpoint");
  return result.value;
}
const seed = 12345;
async function selectAndStart(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole("button", { name: new RegExp(name, "i") }));
  await user.click(screen.getByRole("button", { name: "Nästa" }));
  const field = screen.getByRole("textbox", { name: "Världsfrö" });
  await user.clear(field);
  await user.type(field, String(seed));
  await user.click(screen.getByRole("button", { name: "Börja" }));
  await screen.findByTestId("render-boundary", {}, { timeout: 30000 });
  await waitFor(
    () => expect(props().terrain?.authority.identity).toMatchObject({ seed, generatorVersion: 4 }),
    { timeout: 30000 },
  );
}
async function newAdventure(user: ReturnType<typeof userEvent.setup>, name = "Johan") {
  await user.click(await screen.findByRole("button", { name: "Nytt äventyr" }));
  await selectAndStart(user, name);
}
async function showTitle(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "Paus" }));
  await user.click(
    within(screen.getByRole("dialog", { name: "Paus" })).getByRole("button", {
      name: "Till huvudmenyn",
    }),
  );
  await screen.findByRole("button", { name: /Fortsätt/ });
}
function acceptedPosition(position: Vector3Like) {
  // Feed an accepted renderer status, not a fictional travel UI button.
  act(() => props().onPlayerPositionChange(props().scene.sceneId, position));
  expect(props().playerPosition).toEqual(position);
  expect(readyGame().story.worldPosition).toEqual(position);
}
function enter(regionId: string) {
  const region = props().worldView.regions.find((r) => r.id === regionId)!;
  expect(region).toBeDefined();
  acceptedPosition(region.origin);
  expect(readyGame().story.checkpoint.activeSceneId).toBe(region.localScene.sceneId);
  expect(props().worldView.currentRegionId).toBe(regionId);
}
function item(id: string): WorldInteractable {
  const target = props().scene.interactables.find((i) => i.id === id);
  if (!target) throw Error(`Missing actual generated interactable ${id}`);
  return target;
}
function standoff(target: WorldInteractable) {
  const evidence = props().worldView.evidenceTargets.find(
    (t) => evidenceInteractionId(t.targetId) === target.id,
  );
  const [x, y, z] = evidence?.standoff ?? [target.position.x, target.position.y, target.position.z];
  const nav = props().scene.navigationNodes.find((n) => n.id === target.navigationNodeId)?.position;
  const candidates = [
    { x, y, z },
    ...(nav ? [nav] : []),
    {
      x: target.position.x,
      y: props().terrain!.authority.surfaceHeight(
        Math.floor(target.position.x),
        Math.floor(target.position.z),
      ),
      z: target.position.z,
    },
  ];
  const p = candidates.find(
    (p) => readyStandingSurface(read, p) && canReachPlannedInteraction(read, p, target),
  );
  if (!p) throw Error(`No actual supported short-reach pose for ${target.id}`);
  return p;
}
function interact(id: string) {
  const target = item(id),
    p = standoff(target);
  acceptedPosition(p);
  act(() => props().onInteractable(item(id), p));
}
async function openTranscript(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Öppna hela samtalet" }));
  return screen.getByRole("dialog");
}
const manifest = readFileSync("public/assets/models/props/manifest.json", "utf8");

describe("actual generated V4 App composition", { timeout: 90000 }, () => {
  beforeEach(() => {
    window.localStorage.clear();
    storageBoundary.worlds.clear();
    storageBoundary.unavailable = false;
    renderer.latest = null;
    renderer.available = true;
    renderer.readable = true;
    renderer.jump.mockClear();
    renderer.interact.mockClear();
    renderer.direction.mockClear();
    vi.restoreAllMocks();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (!url.endsWith("assets/models/props/manifest.json"))
          throw Error(`Unexpected external asset ${url}`);
        return new Response(manifest, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("keeps exact identity after Continue and creates a distinct verified world only after explicit replacement", async () => {
    const user = userEvent.setup(),
      first = renderApp();
    await newAdventure(user);
    const original = readyGame();
    expect(original.worldId).toMatch(/^[a-f0-9-]{32,36}$/);
    expect(storageBoundary.worlds.size).toBe(1);
    first.unmount();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /Fortsätt.*Johan.*12345/ }));
    await screen.findByTestId("render-boundary");
    expect(readyGame()).toEqual(original);
    await showTitle(user);
    await user.click(screen.getByRole("button", { name: "Nytt äventyr" }));
    expect(screen.getByRole("dialog", { name: "Nytt äventyr?" })).toBeVisible();
    expect(readyGame().worldId).toBe(original.worldId);
    await user.click(screen.getByRole("button", { name: "Skapa ny värld" }));
    await selectAndStart(user, "Jennie");
    const next = readyGame();
    expect(next.worldId).not.toBe(original.worldId);
    expect(storageBoundary.worlds.size).toBe(2);
    expect(storageBoundary.worlds.get(original.worldId)?.header.spec).toEqual(
      original.link.identity,
    );
  });
  for (const [name, id] of [
    ["Johan", "johan"],
    ["Hamna", "hamna"],
    ["Ture Rex", "ture"],
  ] as const) {
    it(`starts native V4 terrain composition as ${name}`, async () => {
      const user = userEvent.setup();
      renderApp();
      await newAdventure(user, name);
      expect(readyGame().story.selectedCharacterId).toBe(id);
      expect(props().character.id).toBe(id);
      expect(screen.getByText("Äppelgläntans gård")).toBeVisible();
      expect(props().worldView.plannedTerrain).toBeTruthy();
      expect(readyStandingSurface(read, props().playerPosition)).toBe(true);
      expect(screen.queryByRole("button", { name: /Res till/ })).not.toBeInTheDocument();
    });
  }
  it("allows Henny to enter Solgläntan through accepted world motion and opens the actual Märta conversation", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user, "Henny");
    enter("solglantan");
    interact("sol-npc-marta");
    expect(await screen.findByRole("dialog", { name: /Samtal med Märta/i })).toBeVisible();
    expect(props().isWorldControlsPaused?.()).toBe(true);
    expect(props().character.id).toBe("henny");
  });
  it("asks Märta an actual follow-up and commits the resulting evidence", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    interact("sol-npc-marta");
    await user.click(await screen.findByRole("button", { name: /Vad hörde du vid fikat/i }));
    expect(
      within(screen.getByRole("dialog", { name: /Samtal med Märta/i })).getByText(
        /Ljudet slog tillbaka kort och hårt/i,
      ),
    ).toBeInTheDocument();
    expect(readyGame().story.detective?.evidenceIds).toContain("sol-echo");
    expect(screen.getByRole("dialog").querySelector("img[src]")).not.toBeNull();
  });
  it("retains one viewport across all actual farm locations and rejects obsolete travel controls", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user, "Jennie");
    const viewport = screen.getByTestId("render-boundary");
    for (const id of ["solglantan", "kvallsviken", "granbacka", "tulpanfarmen"]) {
      enter(id);
      expect(screen.getByTestId("render-boundary")).toBe(viewport);
      expect(props().scene.interactables.some((t) => t.interactionType === "travel")).toBe(false);
    }
  });
  it("publishes the canonical Tulpanfarmen location and actual fountain interactable", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    enter("tulpanfarmen");
    expect(screen.getByText("Tulpanfarmen")).toBeVisible();
    expect(item("tulip-fountain-fun").interactionType).toBe("teaser");
    expect(
      canReachPlannedInteraction(
        read,
        standoff(item("tulip-fountain-fun")),
        item("tulip-fountain-fun"),
      ),
    ).toBe(true);
  });
  it("returns from a farm by world motion rather than a teleporting gate button", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user, "Henny");
    const hub = props().playerPosition,
      viewport = screen.getByTestId("render-boundary");
    enter("solglantan");
    expect(props().scene.interactables.some((t) => t.id === "sol-return-gate")).toBe(false);
    acceptedPosition(hub);
    expect(readyGame().story.checkpoint.activeSceneId).toBe("overworld");
    expect(screen.getByText("Äppelgläntans gård")).toBeVisible();
    expect(screen.getByTestId("render-boundary")).toBe(viewport);
  });
  it("recovers a stranded character to the original farm without resetting detective progress", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user, "Jennie");
    const start = props().playerPosition;
    interact("sol-npc-marta");
    await user.click(await screen.findByRole("button", { name: /Vad hörde du vid fikat/i }));
    expect(readyGame().story.detective?.evidenceIds).toContain("sol-echo");
    await user.keyboard("{Escape}");
    enter("tulpanfarmen");
    const before = readyGame(),
      previousViewport = screen.getByTestId("render-boundary");
    await user.click(screen.getByRole("button", { name: "Paus" }));
    await user.click(screen.getByRole("button", { name: "Fastnat? Återvänd hem" }));
    await waitFor(() => expect(props().playerPosition).toEqual(start));
    expect(readyGame().worldId).toBe(before.worldId);
    expect(readyGame().story.detective?.evidenceIds).toEqual(before.story.detective?.evidenceIds);
    expect(screen.getByText("Äppelgläntans gård")).toBeVisible();
    expect(screen.getByTestId("render-boundary")).not.toBe(previousViewport);
  });
  it("acquires the flight input lease before the next Canvas render", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const dock = props().worldView.rocketDock!.dock;
    acceptedPosition(dock.exitPosition);
    const before = props();
    expect(before.isWorldControlsPaused?.()).toBe(false);
    const target = item("ow-starberry-rocket");
    act(() => {
      before.onInteractable(target, dock.exitPosition);
      // React has not committed the rocket props yet, but the old
      // renderer is already barred from ground input and persistence.
      expect(before.rocketFlight).toBeNull();
      expect(before.isWorldControlsPaused?.()).toBe(true);
    });
    expect(props().rocketFlight?.phase).toBe("aboard");
  });
  it("releases a stranded driver and retains the parked vehicle pose", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const start = props().playerPosition,
      car = props().worldVehicle!;
    act(() => props().onWorldVehicleChange(car.position, { ...car, occupied: true }));
    await user.click(screen.getByRole("button", { name: "Paus" }));
    await user.click(screen.getByRole("button", { name: "Fastnat? Återvänd hem" }));
    expect(props().playerPosition).toEqual(start);
    expect(readyGame().story.worldVehicle).toEqual({ ...car, occupied: false });
    expect(screen.getByRole("button", { name: "Hoppa" })).toBeVisible();
  });
  it("keeps Tulpanfarmen's cozy fountain interaction and transcript", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    interact("tulip-fountain-fun");
    const dialog = await openTranscript(user);
    expect(within(dialog).getByText(/Vattnet glittrar, tulpanerna speglar sig/i)).toBeVisible();
    expect(within(dialog).getByText(/Det där var faktiskt ganska mysigt/i)).toBeVisible();
  });
  it("keeps the original Sommarskuggan whimsical encounter and transcript", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    interact("tulip-sommarskuggan-fun");
    const dialog = await openTranscript(user);
    expect(within(dialog).getByText(/så stor att den nästan når månen/i)).toBeVisible();
    expect(within(dialog).getByText(/Den kan inte prata tillbaka/i)).toBeVisible();
    expect(within(dialog).getByText(/skuggsus och ett torrt prassel/i)).toBeVisible();
  });
  it("routes Jump to actual viewport controls for all originally tested characters and gates input during modal pause", async () => {
    for (const name of ["Johan", "Jennie", "Hamna", "Henny"]) {
      window.localStorage.clear();
      storageBoundary.worlds.clear();
      renderer.latest = null;
      renderer.jump.mockClear();
      const user = userEvent.setup(),
        view = renderApp();
      await newAdventure(user, name);
      await user.click(screen.getByRole("button", { name: "Hoppa" }));
      expect(renderer.jump).toHaveBeenCalledTimes(1);
      expect(props().controlsPaused).toBe(false);
      await user.click(screen.getByRole("button", { name: "Paus" }));
      expect(props().controlsPaused).toBe(true);
      expect(props().isWorldControlsPaused?.()).toBe(true);
      await user.keyboard("{Escape}");
      expect(props().isWorldControlsPaused?.()).toBe(false);
      view.unmount();
    }
  });
  it("exposes target cycling only when the live viewport reports alternatives", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    renderer.nextTarget.mockClear();
    act(() => props().onContextPrompt?.("Undersök fynd", false));
    expect(screen.queryByRole("button", { name: "Nästa mål (Q)" })).toBeNull();
    act(() => props().onContextPrompt?.("Undersök fynd", true));
    await user.click(screen.getByRole("button", { name: "Nästa mål (Q)" }));
    expect(renderer.nextTarget).toHaveBeenCalledTimes(1);
    act(() => props().onContextPrompt?.(null, false));
    expect(screen.queryByRole("button", { name: "Nästa mål (Q)" })).toBeNull();
  });
  it("requires magnifier for the original muddy tracks and rejects remote or unready evidence", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const target = item("sol-track-hoof"),
      far = props().playerPosition;
    act(() => props().onInteractable(target, far));
    expect(readyGame().story.detective?.evidenceIds).not.toContain("sol-hoofprints");
    interact("sol-track-hoof");
    expect(readyGame().story.detective?.evidenceIds).not.toContain("sol-hoofprints");
    expect(await screen.findByText(/utan forstoringsglaset/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Förstoringsglas" }));
    expect(props().magnifierEnabled).toBe(true);
    renderer.readable = false;
    act(() => props().onInteractable(item("sol-track-hoof"), props().playerPosition));
    expect(readyGame().story.detective?.evidenceIds).not.toContain("sol-hoofprints");
    renderer.readable = true;
    interact("sol-track-hoof");
    expect(readyGame().story.detective?.evidenceIds).toContain("sol-hoofprints");
    await user.click(screen.getByRole("button", { name: "Anteckningsbok" }));
    expect(
      within(screen.getByRole("dialog")).getAllByRole("heading", { name: "Färska hovspår" }).length,
    ).toBeGreaterThan(0);
  });
  it("accepts actual Volvo occupancy and pose from the renderer, prevents other input modes and shows driving controls", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const car = props().worldVehicle!;
    expect(car.occupied).toBe(false);
    // Real boarding physics lives in tested SceneRenderer/Volvo simulation;
    // here the App consumes its accepted vehicle event and must persist it.
    act(() => props().onWorldVehicleChange(car.position, { ...car, occupied: true }));
    expect(readyGame().story.worldVehicle).toEqual({ ...car, occupied: true });
    expect(screen.queryByRole("button", { name: "Hoppa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Anteckningsbok" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Paus" }));
    await user.click(screen.getByRole("button", { name: "Kontroller" }));
    expect(screen.getByText(/Handbroms i Volvon/i)).toBeVisible();
    expect(screen.getByText(/Gå eller kör/i)).toBeVisible();
    await user.keyboard("{Escape}");
    await user.keyboard("{Escape}");
    act(() => props().onWorldVehicleChange(car.position, { ...car, occupied: false }));
    expect(readyGame().story.worldVehicle?.occupied).toBe(false);
    expect(screen.getByRole("button", { name: "Hoppa" })).toBeVisible();
  });
  it("rejects a bare guess then solves Solgläntan with real evidence and returns to free exploration", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user, "Jennie");
    interact("sol-hideout-cellar");
    expect(await screen.findByText(/Samla belägg/i)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Anteckningsbok" }));
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    await user.click(screen.getByRole("radio", { name: "Äppelkällaren" }));
    await user.click(screen.getByRole("button", { name: "Pröva hela hypotesen" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Fler belägg behövs/i);
    expect(readyGame().story.detective?.completedStageIds).not.toContain("solglantan");
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Förstoringsglas" }));
    interact("sol-track-hoof");
    interact("sol-clue-apple");
    expect(readyGame().story.detective?.evidenceIds).toEqual(
      expect.arrayContaining(["sol-hoofprints", "sol-apple"]),
    );
    await user.click(screen.getByRole("button", { name: "Anteckningsbok" }));
    await user.click(screen.getByRole("button", { name: "Hypotes" }));
    await user.click(screen.getByRole("radio", { name: "Äppelkällaren" }));
    await user.click(screen.getByRole("checkbox", { name: /Färska hovspår/i }));
    await user.click(screen.getByRole("checkbox", { name: /Äppelbit/i }));
    await user.click(screen.getByRole("button", { name: "Pröva hela hypotesen" }));
    expect(readyGame().story.checkpoint.screen).toBe("reveal");
    expect(screen.queryByRole("button", { name: /Fortsätt utforska/i })).not.toBeInTheDocument();
    expect(props().scene.cutscene).toBeDefined();
    // Real SceneRenderer reports playback completion before App opens the
    // continuation overlay; jsdom has no GPU playback loop.
    act(() => props().onRevealReady());
    await user.click(await screen.findByRole("button", { name: /Fortsätt utforska/i }));
    expect(readyGame().story.detective?.completedStageIds).toContain("solglantan");
    expect(props().worldView.currentRegionId).toBe("solglantan");
    expect(props().isWorldControlsPaused?.()).toBe(false);
  });
  it("restores exact V4 farm coordinates, acquired evidence and identity without old v3 keys", async () => {
    const user = userEvent.setup(),
      first = renderApp();
    await newAdventure(user, "Jennie");
    interact("sol-clue-apple");
    const record = readyGame();
    expect(record.story.checkpoint.activeSceneId).toBe("solglantan-farm");
    expect(record.story.detective?.evidenceIds).toContain("sol-apple");
    window.localStorage.setItem(STORAGE_KEY, "obsolete-flat-game-ignore");
    first.unmount();
    renderApp();
    await user.click(await screen.findByRole("button", { name: /Fortsätt.*Jennie.*12345/ }));
    await screen.findByTestId("render-boundary");
    expect(readyGame()).toEqual(record);
    expect(props().playerPosition).toEqual(record.story.worldPosition);
    expect(props().worldView.currentRegionId).toBe("solglantan");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("obsolete-flat-game-ignore");
  });
  it("allows a real local activity and returns exclusive input ownership on exit", async () => {
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const target = props().activityRuntime!.world.targets.find((t) => t.id === "toy-ball-target")!;
    expect(target).toBeDefined();
    act(() =>
      expect(props().activityRuntime?.onStart(target.id, props().playerPosition, false)).toBe(
        false,
      ),
    );
    acceptedPosition(target.approach);
    act(() => expect(props().tryStartNearestActivity?.(target.approach, false)).toBe(true));
    expect(props().isWorldControlsPaused?.()).toBe(true);
    expect(await screen.findByRole("button", { name: "Tillbaka till gården" })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
    expect(props().isWorldControlsPaused?.()).toBe(false);
    expect(readyGame().story.worldPosition).toEqual(target.approach);
  });
  it("shows WebGL recovery rather than fake flat travel and keeps the V4 checkpoint", async () => {
    renderer.available = false;
    const user = userEvent.setup();
    renderApp();
    await newAdventure(user);
    const record = readyGame();
    const dialog = await screen.findByRole("dialog", { name: "3D-visning saknas" });
    expect(within(dialog).getByText(/WebGL 2/i)).toBeVisible();
    expect(screen.queryByRole("button", { name: /Res till/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Till huvudmenyn" }));
    await screen.findByRole("button", { name: /Fortsätt/ });
    expect(readyGame()).toEqual(record);
  });
  it("preserves an existing V4 world during a native storage outage, then retries the same world", async () => {
    const user = userEvent.setup(),
      first = renderApp();
    await newAdventure(user);
    const saved = readyGame();
    first.unmount();
    storageBoundary.unavailable = true;
    renderApp();
    expect(await screen.findByRole("heading", { name: "Världen kunde inte öppnas" })).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent("Native world storage unavailable");
    expect(readyGame()).toEqual(saved);
    expect(storageBoundary.worlds.size).toBe(1);
    storageBoundary.unavailable = false;
    await user.click(screen.getByRole("button", { name: "Försök igen" }));
    await user.click(await screen.findByRole("button", { name: /Fortsätt.*Johan.*12345/ }));
    await screen.findByTestId("render-boundary");
    expect(readyGame()).toEqual(saved);
    expect(storageBoundary.worlds.size).toBe(1);
  });
  it("reports invalid active checkpoint and preserves its data instead of creating another world", async () => {
    window.localStorage.setItem(ACTIVE_PROCEDURAL_GAME_KEY, "invalid-key");
    renderApp();
    expect(await screen.findByRole("heading", { name: "Världen kunde inte öppnas" })).toBeVisible();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /Identiteten för det aktiva spelet är ogiltig|Spelets kopplade sparpunkt saknas/i,
    );
    expect(window.localStorage.getItem(ACTIVE_PROCEDURAL_GAME_KEY)).toBe("invalid-key");
    expect(storageBoundary.worlds.size).toBe(0);
  });
});
