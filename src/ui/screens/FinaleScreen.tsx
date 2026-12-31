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
        <h1>Onki ar hemma igen</h1>
        <p>
          {character.name} tog sig genom mini-overworlden, alla tre gardarna, dasskriserna och hela
          reveal-kedjan. Onki ar hemma och gardarna ar genomspelade i 3D.
        </p>
        <p>{character.finaleLine}</p>
        <div className="finale-stats">
          <span>Fel gissningar: {wrongGuesses}</span>
          <span>Toalettkriser: {toiletTrips}</span>
          <span>3D-gardar klara: {solvedCount}</span>
        </div>
        <button type="button" className="primary-button" onClick={onRestart}>
          Spela igen
        </button>
      </div>
    </section>
  );
}
