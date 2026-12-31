import { createRoot } from "react-dom/client";
import { useState } from "react";
import {
  MiningDriveHud,
  type MiningDriveAim,
  type MiningDriveDirection,
} from "../../../src/ui/mining/MiningDriveHud";
const root = document.createElement("div");
document.body.append(root);
function Fixture() {
  const [aim, setAim] = useState<MiningDriveAim>("horizontal"),
    [dig, setDig] = useState(false),
    [paused, setPaused] = useState(false),
    [held, setHeld] = useState<readonly MiningDriveDirection[]>([]),
    [events, setEvents] = useState<readonly string[]>([]),
    [closed, setClosed] = useState(false);
  function log(event: string) {
    setEvents((prior) => [...prior, event]);
  }
  return (
    <main className="mining-ui-fixture">
      <div className="mining-ui-fixture-label">UI-fixture (inte spelvärlden)</div>
      <button className="mining-ui-fixture-world" onClick={() => log("world")}>
        Världsyta
      </button>
      <output
        id="mining-probe"
        data-value={JSON.stringify({ aim, dig, paused, held, events, closed })}
        hidden
      />
      {!closed && (
        <MiningDriveHud
          mode="drill"
          aim={aim}
          dig={dig}
          paused={paused}
          onAim={setAim}
          onToggleDig={() => setDig((p) => !p)}
          onScanner={() => {
            log("scanner");
            setPaused(true);
          }}
          onRecall={() => log("recall")}
          onExit={() => {
            log("exit");
            setClosed(true);
          }}
          onDirection={(direction, active) =>
            setHeld((prior) =>
              active ? [...new Set([...prior, direction])] : prior.filter((d) => d !== direction),
            )
          }
        />
      )}{" "}
      {paused && (
        <button className="mining-ui-fixture-return" onClick={() => setPaused(false)}>
          Återgå
        </button>
      )}
    </main>
  );
}
createRoot(root).render(<Fixture />);
