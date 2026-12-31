import { createRoot } from "react-dom/client";
import {
  GameIcon,
  GameButton,
  GamePanel,
  GameWordmark,
  GameTitleBackdrop,
  gameIcons,
  type GameIconName,
  type GameMotif,
} from "../../../src/ui/art";

const families: readonly [string, string][] = [
  ["menu", "PORCINE MENU & CONTROLS"],
  ["hud", "FOX / HEDGEHOG HUD & MAP"],
  ["detective", "OWL FIELD NOTEBOOK"],
  ["tool", "MOLE / BADGER TOOLS"],
  ["inventory", "LEATHER PAW POUCH"],
  ["resource", "NORDIC MATERIALS"],
  ["build", "BEAVER CONSTRUCTION"],
  ["miner", "MOLE SCANNER / DRILL"],
  ["mode", "ANIMAL ACTIVITY MODES"],
  ["vehicle", "HORSESHOE VEHICLE"],
  ["tractor", "OX FARM WORK"],
  ["race", "HARE RACE"],
  ["activity", "HEDGEHOG PLAY"],
  ["rocket", "SWALLOW SPACEFLIGHT"],
  ["puzzle", "OWL PUZZLES"],
  ["touch", "RABBIT TOUCH"],
  ["input", "SHARED INPUT"],
  ["status", "OWL / HEDGEHOG STATUS"],
  ["story", "ÖNKI STORY"],
  ["a11y", "ACCESSIBILITY"],
];
const keys = Object.keys(gameIcons).sort() as GameIconName[];
function IconContact({ paper }: { paper: boolean }) {
  return (
    <div className={`art-grid-page ${paper ? "art-paper" : "art-dark"}`}>
      <h1>Find the Önki — original animal-inspired UI icons</h1>
      <p>
        Actual 24px / 48px SVG rendering · {keys.length} semantic keys including deliberate aliases
        · {paper ? "warm paper" : "dark spruce"}
      </p>
      {families.map(([family, title]) => (
        <section key={family} className="art-family">
          <h2>{title}</h2>
          <div className="art-grid">
            {keys
              .filter((key) => key.startsWith(`${family}.`))
              .map((name) => (
                <article key={name} className="art-icon-card" data-art-card={name}>
                  <div>
                    <GameIcon name={name} size={24} />
                    <GameIcon name={name} size={48} />
                  </div>
                  <code>{name}</code>
                </article>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}
const motifs: readonly GameMotif[] = [
  "pig",
  "owl",
  "hedgehog",
  "hare",
  "beaver",
  "mole",
  "swallow",
  "ox",
];
function StateContact() {
  return (
    <div className="art-states" id="states">
      <h1>Original Nordic animal-inspired UI — frames and control states</h1>
      <GameWordmark />
      <GamePanel variant="modal" motif="pig" className="art-buttons">
        <h2>Native buttons</h2>
        <GameButton id="primary" variant="primary" icon="menu.resume">
          Fortsätt
        </GameButton>
        <GameButton id="secondary" icon="menu.settings">
          Inställningar
        </GameButton>
        <GameButton id="selected" icon="tool.magnifier" active>
          Förstoringsglas
        </GameButton>
        <GameButton id="disabled" icon="tool.shovel" disabled>
          Inte tillgänglig
        </GameButton>
        <GameButton aria-busy="true" icon="status.loading">
          Väntar…
        </GameButton>
        <GameButton id="icon" variant="icon" icon="menu.fullscreen.enter" aria-label="Helskärm" />
      </GamePanel>
      <section className="art-panels">
        {motifs.map((motif) => (
          <GamePanel key={motif} variant={motif === "owl" ? "paper" : "hud"} motif={motif}>
            <strong>{motif}</strong>
            <p>Original animal-shaped frame</p>
          </GamePanel>
        ))}
      </section>
      <section className="art-extras">
        <div className="game-toolbelt">
          <GameButton variant="icon" icon="tool.hand" aria-label="Hand" />
          <GameButton variant="icon" icon="tool.magnifier" active aria-label="Lupp" />
          <GameButton variant="icon" icon="tool.shovel" aria-label="Spade" />
          <GameButton variant="icon" icon="tool.pickaxe" aria-label="Hacka" />
          <GameButton variant="icon" icon="tool.build" aria-label="Bygg" />
        </div>
        <div className="game-context-tag">
          <span className="game-keycap">E</span>
          <GameIcon name="hud.context.interact" />
          Undersök
        </div>
        <div className="game-toast" data-status="success">
          <GameIcon name="status.saved" />
          Sparat
        </div>
        <div className="game-toast" data-status="warn">
          <GameIcon name="status.warn" />
          Väntar på området
        </div>
        <div className="game-toast" data-status="error">
          <GameIcon name="status.error" />
          Försök igen
        </div>
        <div
          className="game-touch-pad"
          style={{ width: 132, height: 132, display: "grid", placeItems: "center" }}
        >
          <div className="game-touch-thumb" style={{ width: 52, height: 52 }} />
        </div>
      </section>
    </div>
  );
}
function TitleContact() {
  return (
    <section
      className="art-title"
      style={{ position: "relative", width: "100vw", height: "100dvh", overflow: "hidden" }}
    >
      <GameTitleBackdrop />
      <div
        className="art-title-content"
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeContent: "center",
          justifyItems: "center",
          gap: 18,
        }}
      >
        <GameWordmark />
        <GamePanel
          motif="pig"
          variant="modal"
          className="art-title-menu"
          style={{ display: "grid", gap: 12, padding: 24, width: "min(300px, calc(100vw - 32px))" }}
        >
          <GameButton variant="primary" icon="menu.resume">
            Fortsätt
          </GameButton>
          <GameButton icon="menu.new">Nytt äventyr</GameButton>
          <GameButton icon="menu.settings">Inställningar</GameButton>
          <GameButton icon="menu.controls">Kontroller</GameButton>
        </GamePanel>
      </div>
    </section>
  );
}
const root = createRoot(document.body.appendChild(document.createElement("div")));
export function render(view: "dark" | "paper" | "states" | "title") {
  root.render(
    view === "dark" || view === "paper" ? (
      <IconContact paper={view === "paper"} />
    ) : view === "states" ? (
      <StateContact />
    ) : (
      <TitleContact />
    ),
  );
}
