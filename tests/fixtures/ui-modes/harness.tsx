import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef, useReducer } from "react";
import { GameTitleBackdrop, GameButton, GamePanel } from "../../../src/ui/art";
import {
  VehicleModeHud,
  ToolHotbar,
  ResourcePouch,
  type DirectionalControl,
  type ToolHudAction,
} from "../../../src/ui/modes";
import {
  FarmActivityControls,
  useFarmDrivingInput,
} from "../../../src/ui/farmActivity/FarmActivityControls";
import { RocketControls, RocketInstruments, useRocketInput } from "../../../src/ui/RocketControls";
import "../../../src/ui/rocket.css";
import { WorldActivityOverlay } from "../../../src/ui/activities/WorldActivityOverlay";
import { ActivityPanel } from "../../../src/ui/activities/ActivityPanel";
import {
  createDelivery,
  updateDelivery,
  type TractorObservation,
  type DeliveryRoute,
} from "../../../src/domain/farmActivity/tow";
import {
  beginTimeTrial,
  type TimeTrialState,
  type TimeTrialRoute,
} from "../../../src/domain/farmActivity/timeTrial";
import { boardRocket, advanceRocket, rocketExit } from "../../../src/domain/rocket/flight";
import {
  createActivityState,
  reduceActivity,
  type ActivityId,
} from "../../../src/domain/activities";
import { getActivityView } from "../../../src/application/activityView";
import {
  initialPlayground,
  stepPlayground,
  resetPlayground,
} from "../../../src/domain/playground/physics";
import { starterPlayground } from "../../../src/content/playground/starterPlayground";
import { activityHud } from "../../../src/domain/activities/world";
import type { PlaygroundInput } from "../../../src/domain/playground/types";

// Browser fixture uses actual UI components and pure game-domain results. No
// claim of an active gameplay world: background is the original title artwork.
const probes: Record<string, unknown> = {};
function probe(name: string, value: unknown) {
  probes[name] = value;
  document.querySelector("#mode-probe")?.setAttribute("data-value", JSON.stringify(probes));
}
function ProbeClock({ read }: { read: () => unknown }) {
  const ref = useRef(read);
  useEffect(() => {
    ref.current = read;
  }, [read]);
  useEffect(() => {
    const timer = window.setInterval(() => probe("input", ref.current()), 20);
    return () => window.clearInterval(timer);
  }, []);
  return null;
}
function Volvo({ onExit }: { onExit: () => void }) {
  const state = useRef(new Set<DirectionalControl>());
  return (
    <>
      <VehicleModeHud
        label="Volvon"
        setControl={(direction, active) => {
          if (active) state.current.add(direction);
          else state.current.delete(direction);
          probe("volvo", [...state.current]);
        }}
        onHorn={() => probe("horn", true)}
        onExit={() => {
          probe("volvoExit", true);
          onExit();
        }}
      />
      <ProbeClock read={() => [...state.current]} />
    </>
  );
}
const vehicle: TractorObservation = {
  id: "tractor-fixture",
  pose: { position: { x: 0, y: 0, z: 0 }, yaw: 0 },
  occupied: true,
  speed: 0,
};
const route: DeliveryRoute = {
  load: { center: { x: 0, y: 0, z: -4.49 }, radius: 1.5 },
  drop: { center: { x: 0, y: 0, z: 12 }, radius: 1.5 },
};
const raceRoute: TimeTrialRoute = {
  id: "fixture-route",
  start: { center: { x: 0, y: 0, z: 0 }, radius: 1 },
  checkpoints: [
    { id: "fixture-a", center: { x: 0, y: 0, z: 3 }, radius: 1 },
    { id: "fixture-b", center: { x: 3, y: 0, z: 3 }, radius: 1 },
  ],
};
function Tractor({ onExit }: { onExit: () => void }) {
  const input = useFarmDrivingInput();
  const [delivery, setDelivery] = useState(() =>
    createDelivery({ position: { x: 0, y: 0, z: -4.49 }, yaw: 0 })!,
  );
  const [race, setRace] = useState<TimeTrialState | null>(null);
  return (
    <>
      <FarmActivityControls
        delivery={delivery}
        race={race}
        checkpointCount={raceRoute.checkpoints.length}
        input={input}
        speed={vehicle.speed}
        onIntent={(action) => {
          probe("tractorAction", action);
          if (action === "start-race") setRace(beginTimeTrial(raceRoute, vehicle));
          else
            setDelivery((prior) =>
              updateDelivery(
                prior,
                action === "load" || action === "deliver"
                  ? { type: action, vehicle, route }
                  : { type: action, vehicle },
              ),
            );
        }}
        onExit={onExit}
      />
      <ProbeClock read={input.read} />
    </>
  );
}
function Rocket({ onExit }: { onExit: () => void }) {
  const [flight, setFlight] = useState(() =>
    boardRocket(
      {
        entityId: "rocket-fixture",
        position: { x: 0, y: 0, z: 0 },
        exitPosition: { x: 1, y: 0, z: 0 },
      },
      { x: 0, y: 0, z: 0 },
    )!,
  );
  const input = useRocketInput(flight.phase);
  const reader = useRef(input.read);
  useEffect(() => {
    reader.current = input.read;
  }, [input.read]);
  useEffect(() => {
    const timer = window.setInterval(
      () =>
        setFlight((prior) => {
          const next = advanceRocket(prior, {
            type: "tick",
            elapsed: 0.1,
            input: reader.current(),
          });
          probe("flight", { phase: next.phase, turn: next.turn, progress: next.progress });
          return next;
        }),
      100,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="rocket-world-overlay">
      <RocketInstruments flight={flight} />
      <RocketControls
        phase={flight.phase}
        input={input}
        onLaunch={() => setFlight((prior) => advanceRocket(prior, { type: "launch" }))}
        onReturn={() => setFlight((prior) => advanceRocket(prior, { type: "return" }))}
        onExit={() => {
          if (rocketExit(flight)) onExit();
        }}
      />
      <ProbeClock read={input.read} />
    </div>
  );
}
function Playground({ onExit }: { onExit: () => void }) {
  const [state, setState] = useState(() => initialPlayground(starterPlayground, true));
  const touch = useRef<PlaygroundInput>({ x: 0, z: 0 });
  useEffect(() => {
    const timer = window.setInterval(
      () => setState((prior) => stepPlayground(starterPlayground, prior, touch.current)),
      50,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <>
      <WorldActivityOverlay
        board={null}
        hud={activityHud(starterPlayground, state)}
        playgroundActive
        storageError={false}
        onBoardAction={() => {}}
        onExit={onExit}
        onReset={() => setState((prior) => resetPlayground(starterPlayground, prior))}
        onTouchInput={(value) => {
          touch.current = value;
          probe("playground", value);
        }}
      />
      <ProbeClock read={() => touch.current} />
    </>
  );
}
function Puzzle({ id, onExit }: { id: ActivityId; onExit: () => void }) {
  const [state, dispatch] = useReducer(
    reduceActivity,
    reduceActivity(createActivityState(), { type: "enter", id }),
  );
  const view = getActivityView(state);
  return (
    <div className="world-activity-modal">
      {view ? (
        <ActivityPanel
          view={view}
          onAction={(action) => {
            dispatch(action);
            if (action.type === "leave") onExit();
          }}
        />
      ) : null}
    </div>
  );
}
function Tools() {
  const [selected, setSelected] = useState("Lupp");
  const specs: readonly [string, ToolHudAction["icon"]][] = [
    ["Hand", "tool.hand"],
    ["Lupp", "tool.magnifier"],
    ["Spade", "tool.shovel"],
    ["Hacka", "tool.pickaxe"],
    ["Bygg", "tool.build"],
  ];
  return (
    <div className="mode-fixture-tools">
      <ToolHotbar
        tools={specs.map(([label, icon], index) => ({
          label,
          icon,
          keyHint: String(index + 1),
          active: selected === label,
          onAction: () => {
            setSelected(label);
            probe("tool", label);
          },
        }))}
      />
    </div>
  );
}
const modes = [
  "volvo",
  "tractor",
  "rocket",
  "playground",
  "ball",
  "scale",
  "gate",
  "fika",
  "tools",
  "pouch",
] as const;
type Mode = (typeof modes)[number];
function App({ initial }: { initial: Mode }) {
  const [mode, setMode] = useState<Mode>(initial);
  const leave = () => setMode("tools");
  return (
    <main className="mode-fixture" data-mode={mode}>
      {mode === "rocket" ? <div className="mode-fixture-space" /> : <GameTitleBackdrop />}
      <div className="mode-fixture-switch">
        <label>
          UI-fixture (inte spelvärlden){" "}
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value as Mode)}
            aria-label="Välj reglagetest"
          >
            {modes.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
      </div>
      <button
        className="mode-fixture-world-target"
        aria-label="Världsyta"
        onClick={() => probe("world", Number(probes.world ?? 0) + 1)}
      >
        Världsyta test
      </button>
      <span id="mode-probe" data-value="{}" hidden />
      {mode === "volvo" ? (
        <Volvo onExit={leave} />
      ) : mode === "tractor" ? (
        <Tractor onExit={leave} />
      ) : mode === "rocket" ? (
        <Rocket onExit={leave} />
      ) : mode === "playground" ? (
        <Playground onExit={leave} />
      ) : mode === "ball" ? (
        <Puzzle id="toy-ball-target" onExit={leave} />
      ) : mode === "scale" ? (
        <Puzzle id="balance-scale" onExit={leave} />
      ) : mode === "gate" ? (
        <Puzzle id="toy-gate" onExit={leave} />
      ) : mode === "fika" ? (
        <Puzzle id="fika" onExit={leave} />
      ) : mode === "tools" ? (
        <Tools />
      ) : (
        <div className="mode-fixture-pouch">
          <ResourcePouch resources={[]} onClose={leave} />
        </div>
      )}
      {mode === "tools" ? (
        <GamePanel className="mode-fixture-tool-help" motif="mole">
          <GameButton icon="inventory.pouch" onClick={() => setMode("pouch")}>
            Väskan
          </GameButton>
        </GamePanel>
      ) : null}
    </main>
  );
}
const root = createRoot(document.body.appendChild(document.createElement("div")));
export function render(mode: Mode) {
  root.render(<App key={mode} initial={mode} />);
}
