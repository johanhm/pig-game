import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Canvas } from "@react-three/fiber";
import { playerCharacters } from "../../../src/content/gameContent";
import {
  GameShell,
  GameModal,
  ExplorationHud,
  TitleMenu,
  NewAdventureMenu,
  PauseMenu,
  SettingsMenu,
  ControlsMenu,
  type OverlayOwner,
  type DisplayPreferences,
} from "../../../src/ui/shell";
import "../../../src/ui/styles.css";
function Fixture() {
  const [screen, setScreen] = useState<"title" | "world">("title"),
    [setup, setSetup] = useState(false),
    [owner, setOwner] = useState<OverlayOwner>("none"),
    [character, setCharacter] = useState(playerCharacters[0]),
    [hits, setHits] = useState(0),
    [audio, setAudio] = useState(true),
    [tool, setTool] = useState(false),
    [seed, setSeed] = useState(123),
    [display, setDisplay] = useState<DisplayPreferences>({
      largeText: false,
      highContrast: false,
      reducedMotion: false,
    });
  const [hasSave, setHasSave] = useState(false);
  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (owner === "none" && screen === "world" && e.key === "e" && !e.repeat)
        setHits((n) => n + 1);
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [owner, screen]);
  const back = () =>
    setOwner(screen === "world" && owner !== "pause" && owner !== "notebook" ? "pause" : "none");
  const overlay =
    owner === "pause" ? (
      <PauseMenu
        onResume={() => setOwner("none")}
        onSettings={() => setOwner("settings")}
        onControls={() => setOwner("controls")}
        onSaveStatus={() => setOwner("saveStatus")}
        onReturn={() => {
          setScreen("title");
          setOwner("none");
          setSetup(false);
        }}
        saveStatus="saved"
      />
    ) : owner === "settings" ? (
      <SettingsMenu
        audioEnabled={audio}
        onToggleAudio={() => setAudio(!audio)}
        display={display}
        onDisplayChange={setDisplay}
        onBack={back}
      />
    ) : owner === "controls" ? (
      <ControlsMenu onBack={back} />
    ) : owner === "notebook" ? (
      <GameModal motif="owl" title="Anteckningsbok" onBack={() => setOwner("none")}>
        <ul>
          {Array.from({ length: 40 }, (_, i) => (
            <li key={i}>Anteckning {i + 1}</li>
          ))}
        </ul>
      </GameModal>
    ) : owner === "saveStatus" ? (
      <GameModal title="Sparstatus" onBack={back}>
        Sparat
      </GameModal>
    ) : null;
  return (
    <GameShell
      screen={screen}
      owner={owner}
      onIntent={(i) => (i === "pause" ? setOwner("pause") : back())}
      overlay={overlay}
      {...display}
      world={
        screen === "world" ? (
          <div className="world-canvas-shell">
            <Canvas camera={{ position: [0, 3.8, 7], fov: 48 }} gl={{ antialias: true }}>
              <color attach="background" args={["#a7c7da"]} />
              <ambientLight intensity={1.5} />
              <directionalLight position={[5, 10, 5]} intensity={3} />
              <mesh
                rotation={[-Math.PI / 2, 0, 0]}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  setHits((n) => n + 1);
                }}
              >
                <planeGeometry args={[80, 80]} />
                <meshStandardMaterial color="#83a46d" />
              </mesh>
              <mesh
                position={[0, 0.7, 0]}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  setHits((n) => n + 1);
                }}
              >
                <boxGeometry args={[1.8, 1.4, 1.2]} />
                <meshStandardMaterial color={hits % 2 ? "#a94731" : "#ce9e50"} />
              </mesh>
              <mesh position={[-5, 1.8, -7]}>
                <coneGeometry args={[4, 3.6, 6]} />
                <meshStandardMaterial color="#597b51" />
              </mesh>
            </Canvas>
          </div>
        ) : undefined
      }
      hud={
        screen === "world" ? (
          <ExplorationHud
            character={character}
            location="Solgläntan"
            objective="Undersök platsen och prata med gårdens figurer."
            onPause={() => setOwner("pause")}
            onNotebook={() => setOwner("notebook")}
            tools={[
              { label: "Hand", icon: "tool.hand", active: !tool, onAction: () => setTool(false) },
              {
                label: "Lupp",
                icon: "tool.magnifier",
                active: tool,
                onAction: () => setTool(true),
              },
            ]}
            extraActions={[]}
            help={<span data-testid="hits">{hits}</span>}
          />
        ) : undefined
      }
    >
      {screen === "title" &&
        (setup ? (
          <NewAdventureMenu
            characters={playerCharacters}
            initialSeed={123}
            onRandomize={() => 456}
            onBack={() => setSetup(false)}
            onStart={(id, s) => {
              setCharacter(playerCharacters.find((c) => c.id === id)!);
              setSeed(s);
              setHasSave(true);
              setSetup(false);
              setScreen("world");
            }}
          />
        ) : (
          <TitleMenu
            saved={hasSave ? { character: character.name, seed } : null}
            onContinue={() => setScreen("world")}
            onNew={() => setSetup(true)}
            onSettings={() => setOwner("settings")}
            onControls={() => setOwner("controls")}
          />
        ))}
    </GameShell>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
