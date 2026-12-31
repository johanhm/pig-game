import type { PlayerCharacter } from "../domain/model";

export function TopBar({
  character,
  currentLocation,
  audioEnabled,
  wrongGuesses,
  toiletTrips,
  onToggleAudio,
  onRestart,
}: {
  character: PlayerCharacter | null;
  currentLocation: string;
  audioEnabled: boolean;
  wrongGuesses: number;
  toiletTrips: number;
  onToggleAudio: () => void;
  onRestart: () => void;
}) {
  return (
    <header className="top-bar">
      <div>
        <p className="eyebrow">Find the Onki 3D</p>
        <h2>{character ? `${character.name} i ${currentLocation}` : "Valj figur och starta"}</h2>
      </div>
      <div className="top-bar-actions">
        <span className="stat-pill">Fel val: {wrongGuesses}</span>
        <span className="stat-pill">Toapanik: {toiletTrips}</span>
        <button type="button" className="secondary-button" onClick={onToggleAudio}>
          {audioEnabled ? "Ljud: pa" : "Ljud: av"}
        </button>
        {character ? (
          <button type="button" className="ghost-button" onClick={onRestart}>
            Borja om
          </button>
        ) : null}
      </div>
    </header>
  );
}
