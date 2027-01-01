import { canDoFarmChores } from "../../domain/farmRoles";
import { useEffect, useRef, useState } from "react";
import type {
  PlayerCharacter,
  PlayerCharacterId,
  PlayerOutfit,
  WardrobeMode,
} from "../../domain/model";
import { CharacterArt } from "../GameArt";
import { GameButton, GamePanel, GameWordmark, GameTitleBackdrop } from "../art";
import { GameModal, FullscreenSetting } from "../shell/GameShell";

export interface SavedAdventureSummary {
  readonly character: string;
  readonly seed: number;
  readonly lastSaved?: string;
}
export function TitleMenu({
  saved,
  onContinue,
  onNew,
  onSettings,
  onControls,
}: {
  saved: SavedAdventureSummary | null;
  onContinue: () => void;
  onNew: () => void;
  onSettings: () => void;
  onControls: () => void;
}) {
  return (
    <section className="pig-title">
      <GameTitleBackdrop />
      <GamePanel className="pig-title-card" variant="modal" motif="pig">
        <p className="pig-eyebrow">Ett äventyr på den svenska landsbygden</p>
        <h1 className="pig-sr-only">Find the Önki</h1>
        <div aria-hidden="true">
          <GameWordmark />
        </div>
        <div className="pig-menu-buttons">
          {saved && (
            <GameButton
              variant="primary"
              icon="menu.continue"
              className="pig-button pig-button--primary"
              type="button"
              onClick={onContinue}
            >
              Fortsätt{" "}
              <small>
                {saved.character} · Frö {saved.seed}
                {saved.lastSaved ? ` · ${saved.lastSaved}` : ""}
              </small>
            </GameButton>
          )}
          <GameButton icon="menu.new" className="pig-button" type="button" onClick={onNew}>
            Nytt äventyr
          </GameButton>
          <GameButton
            icon="menu.settings"
            className="pig-button"
            type="button"
            onClick={onSettings}
          >
            Inställningar
          </GameButton>
          <GameButton
            icon="menu.controls"
            className="pig-button"
            type="button"
            onClick={onControls}
          >
            Kontroller
          </GameButton>
        </div>
      </GamePanel>
    </section>
  );
}
/** Nonzero uint32, matching the generated-world creation contract. */
export function parseWorldSeed(value: string): number | null {
  if (!/^[1-9][0-9]{0,9}$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= 0xffffffff ? n : null;
}
export function NewAdventureMenu({
  characters,
  initialSeed,
  onRandomize,
  onStart,
  onBack,
}: {
  characters: readonly PlayerCharacter[];
  initialSeed: number;
  onRandomize: () => number;
  onStart: (character: PlayerCharacterId, seed: number) => void;
  onBack: () => void;
}) {
  const [characterId, setCharacterId] = useState<PlayerCharacterId | null>(null);
  const [step, setStep] = useState<"character" | "seed">("character");
  const [seed, setSeed] = useState(String(initialSeed));
  const cards = useRef<HTMLDivElement>(null);
  const selected = characters.find((c) => c.id === characterId);
  const parsed = parseWorldSeed(seed);
  useEffect(() => {
    if (step === "seed") document.getElementById("pig-world-seed")?.focus();
  }, [step]);
  return (
    <section className="pig-setup game-panel game-panel--modal" data-game-motif="pig">
      <header>
        <h1>{step === "character" ? "Välj figur" : "Välj värld"}</h1>
        <p>Steg {step === "character" ? "1" : "2"} av 2</p>
      </header>
      <div className="pig-setup-body">
        {step === "character" ? (
          <>
            <div
              className="pig-character-grid"
              ref={cards}
              role="group"
              aria-label="Spelbara figurer"
              onKeyDown={(e) => {
                if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
                e.preventDefault();
                const delta = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
                const index = characters.findIndex((c) => c.id === characterId);
                const next = (Math.max(index, 0) + delta + characters.length) % characters.length;
                setCharacterId(characters[next].id);
                cards.current?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
              }}
            >
              {characters.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  className="pig-character-card"
                  aria-pressed={c.id === characterId}
                  onClick={() => setCharacterId(c.id)}
                >
                  <CharacterArt character={c} />
                  <strong>{c.name}</strong>
                  <small>{c.title}</small>
                </button>
              ))}
            </div>
            {selected && (
              <p className="pig-character-intro">
                {selected.intro}{" "}
                <strong>
                  {canDoFarmChores(selected.id)
                    ? "Gårdsliv och detektiväventyr."
                    : "Detektiväventyr. Gårdssysslorna sköts av Jennie och Johan."}
                </strong>
              </p>
            )}
          </>
        ) : (
          <div className="pig-seed-form">
            <p>Varje frö skapar en egen värld. Dina förändringar sparas lokalt.</p>
            <label htmlFor="pig-world-seed">Världsfrö</label>
            <input
              id="pig-world-seed"
              inputMode="numeric"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              aria-invalid={parsed === null}
            />
            <p className="pig-muted">Heltal 1–4 294 967 295</p>
            {parsed === null && <p role="alert">Välj ett giltigt världsfrö.</p>}
            <GameButton
              type="button"
              className="pig-button"
              onClick={() => setSeed(String(onRandomize()))}
            >
              Slumpa frö
            </GameButton>
          </div>
        )}
      </div>
      <footer>
        <GameButton
          type="button"
          className="pig-button"
          onClick={step === "seed" ? () => setStep("character") : onBack}
        >
          Tillbaka
        </GameButton>
        <GameButton
          variant="primary"
          type="button"
          className="pig-button pig-button--primary"
          disabled={!selected || (step === "seed" && parsed === null)}
          onClick={() => {
            if (step === "character" && selected) setStep("seed");
            else if (selected && parsed !== null) onStart(selected.id, parsed);
          }}
        >
          {step === "character" ? "Nästa" : "Börja"}
        </GameButton>
      </footer>
    </section>
  );
}
export type SaveStatus = "saving" | "saved" | "error" | "unknown";
export const saveStatusText = (status: SaveStatus) =>
  ({ saving: "Sparar…", saved: "Sparat", error: "Inte sparat", unknown: "Ingen sparstatus" })[
    status
  ];
export function PauseMenu({
  onResume,
  onRecover,
  onSettings,
  onWardrobe,
  onFarmDiary,
  onControls,
  onSaveStatus,
  onReturn,
  saveStatus,
}: {
  onResume: () => void;
  onRecover?: () => void;
  onSettings: () => void;
  onWardrobe?: () => void;
  onFarmDiary?: () => void;
  onControls: () => void;
  onSaveStatus: () => void;
  onReturn: () => void;
  saveStatus: SaveStatus;
}) {
  return (
    <GameModal title="Paus" onBack={onResume}>
      <div className="pig-menu-buttons">
        <GameButton
          variant="primary"
          icon="menu.play"
          type="button"
          className="pig-button pig-button--primary"
          onClick={onResume}
        >
          Fortsätt
        </GameButton>
        {onRecover && (
          <GameButton className="pig-button" type="button" onClick={onRecover}>
            Fastnat? Återvänd hem
          </GameButton>
        )}
        <GameButton icon="menu.settings" className="pig-button" type="button" onClick={onSettings}>
          Inställningar
        </GameButton>
        {onWardrobe && (
          <GameButton
            icon="menu.settings"
            className="pig-button"
            type="button"
            onClick={onWardrobe}
          >
            Garderob
          </GameButton>
        )}
        {onFarmDiary && (
          <GameButton
            icon="detective.notebook"
            className="pig-button"
            type="button"
            onClick={onFarmDiary}
          >
            Gårdsdagbok
          </GameButton>
        )}
        <GameButton icon="menu.controls" className="pig-button" type="button" onClick={onControls}>
          Kontroller
        </GameButton>
        <GameButton icon="status.saved" className="pig-button" type="button" onClick={onSaveStatus}>
          Sparstatus · {saveStatusText(saveStatus)}
        </GameButton>
        <GameButton icon="menu.returntitle" className="pig-button" type="button" onClick={onReturn}>
          Till huvudmenyn
        </GameButton>
      </div>
    </GameModal>
  );
}
export function WardrobeMenu({
  characterId,
  mode,
  outfit,
  onChange,
  onBack,
}: {
  characterId: PlayerCharacterId | null;
  mode: WardrobeMode;
  outfit: PlayerOutfit;
  onChange: (mode: WardrobeMode) => void;
  onBack: () => void;
}) {
  const options: readonly (readonly [WardrobeMode, string, string])[] = [
    ["auto", "Automatiskt", "Kläderna följer miljön och köksaktiviteten."],
    ["work", "Arbetskläder", "Arbetsskjorta och arbetsbyxor"],
    ["indoor", "Innekläder", "Bekväma kläder"],
    ["kitchen", "Kökskläder", "Vitt och rött volangförkläde"],
    ["pajamas", "Pyjamas", "Mörka mysplagg med julmönster"],
    ...(characterId === "jennie"
      ? [["spa", "Spakläder", "Ansiktsmask, gurkskivor och mysplagg"] as const]
      : []),
  ];
  const currentLabel = options.find(([value]) => value === outfit)?.[1];
  return (
    <GameModal title="Garderob" onBack={onBack}>
      <p>Just nu: {currentLabel}. Välj själv eller låt kläderna ändras automatiskt.</p>
      <div className="pig-menu-buttons" role="group" aria-label="Klädval">
        {options.map(([value, label, detail]) => (
          <GameButton
            type="button"
            key={value}
            className="pig-button"
            aria-pressed={mode === value}
            variant={mode === value ? "primary" : undefined}
            onClick={() => onChange(value)}
          >
            {label}
            <small>{detail}</small>
          </GameButton>
        ))}
      </div>
      <p>Valet sparas i det här äventyret. Du kan alltid återgå till automatiskt.</p>
    </GameModal>
  );
}

export interface DisplayPreferences {
  readonly largeText: boolean;
  readonly highContrast: boolean;
  readonly reducedMotion: boolean;
}
export function SettingsMenu({
  audioEnabled,
  onToggleAudio,
  display,
  onDisplayChange,
  onCompanion,
  onBack,
}: {
  audioEnabled: boolean;
  onToggleAudio: () => void;
  display: DisplayPreferences;
  onDisplayChange: (settings: DisplayPreferences) => void;
  onCompanion?: () => void;
  onBack: () => void;
}) {
  return (
    <GameModal title="Inställningar" onBack={onBack}>
      <div className="pig-settings">
        <h3>Ljud</h3>
        <GameButton
          icon={audioEnabled ? "menu.sound.on" : "menu.sound.off"}
          className="pig-button"
          type="button"
          aria-pressed={audioEnabled}
          onClick={onToggleAudio}
        >
          Ljud: {audioEnabled ? "På" : "Av"}
        </GameButton>
        {onCompanion && (
          <GameButton icon="menu.settings" type="button" onClick={onCompanion}>
            Min följeslagare
          </GameButton>
        )}
        <h3>Visning och tillgänglighet</h3>
        <FullscreenSetting />
        {(
          [
            ["largeText", "Större text"],
            ["highContrast", "Hög kontrast"],
            ["reducedMotion", "Mindre rörelse"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="pig-settings-row">
            <input
              type="checkbox"
              checked={display[key]}
              onChange={(e) => onDisplayChange({ ...display, [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
    </GameModal>
  );
}
export interface ControlHelp {
  readonly keys: string;
  readonly action: string;
}
export const walkControls: readonly ControlHelp[] = [
  { keys: "WASD / pilar / styrkors", action: "Gå" },
  { keys: "Dra i spelvärlden / J och L", action: "Rotera kameran" },
  { keys: "1:a / 3:e person", action: "Byt mellan första- och tredjepersonsvy" },
  { keys: "Dra uppåt eller nedåt / I och K", action: "Luta kameran" },
  { keys: "Mellanslag", action: "Hoppa" },
  { keys: "Skift", action: "Spring" },
  { keys: "E / Enter", action: "Interagera" },
  { keys: "F", action: "Förstoringsglas" },
  { keys: "Esc", action: "Paus / tillbaka" },
];
export function ControlsMenu({
  onBack,
  controls = walkControls,
}: {
  onBack: () => void;
  controls?: readonly ControlHelp[];
}) {
  return (
    <GameModal title="Kontroller" onBack={onBack}>
      <dl className="pig-controls-list">
        {controls.map((c) => (
          <div key={c.keys}>
            <dt>
              <kbd>{c.keys}</kbd>
            </dt>
            <dd>{c.action}</dd>
          </div>
        ))}
      </dl>
    </GameModal>
  );
}
export function SaveStatusMenu({
  status,
  detail,
  onBack,
  onRetry,
}: {
  status: SaveStatus;
  detail?: string;
  onBack: () => void;
  onRetry?: () => void;
}) {
  return (
    <GameModal title="Sparstatus" onBack={onBack}>
      <p role="status">{saveStatusText(status)}</p>
      {detail && <p>{detail}</p>}
      {status === "error" && onRetry && (
        <GameButton icon="menu.play" type="button" className="pig-button" onClick={onRetry}>
          Försök igen
        </GameButton>
      )}
    </GameModal>
  );
}
export function ConfirmationMenu({
  title,
  detail,
  actionLabel,
  onConfirm,
  onBack,
}: {
  title: string;
  detail: string;
  actionLabel: string;
  onConfirm: () => void;
  onBack: () => void;
}) {
  return (
    <GameModal
      title={title}
      onBack={onBack}
      footer={
        <GameButton
          variant="primary"
          icon="menu.play"
          className="pig-button pig-button--primary"
          type="button"
          onClick={onConfirm}
        >
          {actionLabel}
        </GameButton>
      }
    >
      <p>{detail}</p>
    </GameModal>
  );
}

/** App supplies only real completed/bootstrap phase names; no simulated progress percentage. */
export function WorldLoadingScreen({
  phase,
  detail,
  error,
  onRetry,
  onBack,
}: {
  phase: string;
  detail?: string;
  error?: string;
  onRetry?: () => void;
  onBack?: () => void;
}) {
  return (
    <section className="pig-loading-screen">
      <GamePanel className="pig-title-card" variant="modal" motif="pig">
        <h1>{error ? "Världen kunde inte öppnas" : phase}</h1>
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <p role="status" aria-live="polite">
            {detail ?? "Vänta lite…"}
          </p>
        )}
        {error && (
          <div className="pig-menu-buttons">
            {onRetry && (
              <GameButton
                variant="primary"
                icon="menu.play"
                type="button"
                className="pig-button pig-button--primary"
                onClick={onRetry}
              >
                Försök igen
              </GameButton>
            )}
            {onBack && (
              <GameButton icon="menu.back" type="button" className="pig-button" onClick={onBack}>
                Till huvudmenyn
              </GameButton>
            )}
          </div>
        )}
      </GamePanel>
    </section>
  );
}
