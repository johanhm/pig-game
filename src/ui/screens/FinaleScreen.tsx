import type { PlayerCharacter } from "../../domain/model";
import { OnkiArt } from "../GameArt";

export function FinaleScreen({
  character,
  wrongGuesses,
  toiletTrips,
  solvedCount,
  onRestart,
}: {
  character: PlayerCharacter;
  wrongGuesses: number;
  toiletTrips: number;
  solvedCount: number;
  onRestart: () => void;
}) {
  return (
    <section className="finale-layout">
      <div className="pixel-panel finale-panel">
        <div className="finale-visual">
          <OnkiArt celebrate />
        </div>
        <p className="eyebrow">Hela 3D-resan klar</p>
        <h1>Önki är hemma igen</h1>
        <p>
          {character.name} har följt spåren, löst gåtorna och klarat äventyrets alla prövningar.
          Önki är äntligen hemma igen!
        </p>
        <p>{character.finaleLine}</p>
        <div className="finale-stats">
          <span>Fel gissningar: {wrongGuesses}</span>
          <span>Toalettkriser: {toiletTrips}</span>
          <span>Gårdar klara: {solvedCount}</span>
        </div>
        <button type="button" className="primary-button" onClick={onRestart}>
          Spela igen
        </button>
      </div>
    </section>
  );
}
