import type { PlayerCharacter, PlayerCharacterId } from "../../domain/model";
import { useState } from "react";
import { CharacterArt, OnkiArt } from "../GameArt";

export function LandingScreen({
  onStart,
  characters,
}: {
  characters: readonly PlayerCharacter[];
  onStart: (characterId: PlayerCharacterId) => void;
}) {
  const [selectedCharacterId, setSelectedCharacterId] = useState<PlayerCharacterId | null>(null);
  const selectedCharacter =
    characters.find((character) => character.id === selectedCharacterId) ?? null;

  return (
    <section className="hero-card">
      <div className="hero-copy">
        <p className="eyebrow">3D-webbversionen ar har</p>
        <h1>Find the Onki</h1>
        <p className="hero-lead">
          Nu ar spelet ombyggt till ett litet 3D-aventyr i webben. Valj figur, ga genom
          mini-overworlden och utforska Solglantan, Kvallsviken och Granbacka med piltangenter eller
          WASD, low poly-miljoer och ett ordentligt oink nar Onki hittas.
        </p>
        <div className="character-grid">
          {characters.map((character) => {
            const isActive = character.id === selectedCharacterId;
            return (
              <button
                key={character.id}
                type="button"
                className={`character-card ${isActive ? "is-active" : ""}`}
                onClick={() => setSelectedCharacterId(character.id)}
                aria-pressed={isActive}
              >
                <CharacterArt character={character} />
                <span className="character-role">{character.label}</span>
                <strong>{character.name}</strong>
                <span>{character.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      <aside className="hero-panel">
        <div className="pixel-panel intro-panel">
          <div className="hero-scene hero-scene-simple">
            {selectedCharacter ? (
              <div className="hero-scene-character hero-scene-character-static">
                <CharacterArt character={selectedCharacter} variant="hero" />
              </div>
            ) : (
              <div className="hero-scene-onki">
                <OnkiArt celebrate />
              </div>
            )}
          </div>
          <h2>3D-upplagg</h2>
          {selectedCharacter ? (
            <>
              <h3>{selectedCharacter.name}</h3>
              <p>{selectedCharacter.intro}</p>
            </>
          ) : (
            <p>Valj Johan, Jennie, Hamna, Henny, Stella eller Ture for att starta 3D-slicen.</p>
          )}
          <ul className="compact-list">
            <li>Mini-overworld med alla gardar oppna direkt.</li>
            <li>Dolda ledtradar, pratbara figurer och riktiga 3D-gomstallen i varje gard.</li>
            <li>Tulpanfarmen ar nu en egen plats att resa till for en ren blomexplosion.</li>
            <li>
              Ga med piltangenter eller WASD, hoppa med Space och tryck Enter for att interagera.
            </li>
            <li>Tryck F eller anvand forstoringsglaset for att analysera leriga spar.</li>
            <li>Egen dass-sekvens och reveal per gard.</li>
            <li>Reveal-cutscenes med gris-oink nar Onki hittas.</li>
          </ul>
          <button
            type="button"
            className="primary-button"
            disabled={!selectedCharacterId}
            onClick={() => selectedCharacterId && onStart(selectedCharacterId)}
          >
            Borja 3D-resan
          </button>
        </div>
      </aside>
    </section>
  );
}
