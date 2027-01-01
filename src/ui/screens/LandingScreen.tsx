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
        <p className="eyebrow">3D-webbversionen är här</p>
        <h1>Find the Önki</h1>
        <p className="hero-lead">
          Nu är spelet ombyggt till ett litet 3D-äventyr i webbläsaren. Välj figur, utforska
          spelvärlden och upptäck Solgläntan, Kvällsviken och Granbacka med piltangenter eller WASD,
          i stiliserade 3D-miljöer, och hör ett ordentligt oink när Önki hittas.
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
          <h2>3D-upplägg</h2>
          {selectedCharacter ? (
            <>
              <h3>{selectedCharacter.name}</h3>
              <p>{selectedCharacter.intro}</p>
            </>
          ) : (
            <p>Välj Johan, Jennie, Hamna, Henny, Stella eller Ture för att starta äventyret.</p>
          )}
          <ul className="compact-list">
            <li>En spelvärld med alla gårdar öppna direkt.</li>
            <li>Dolda ledtrådar, figurer att prata med och riktiga 3D-gömställen på varje gård.</li>
            <li>Tulpanfarmen är nu en egen plats att resa till för en ren blomexplosion.</li>
            <li>
              Gå med piltangenter eller WASD, hoppa med mellanslag och tryck Enter för att
              interagera.
            </li>
            <li>Tryck F eller använd förstoringsglaset för att analysera leriga spår.</li>
            <li>En egen dasscen och ett avslöjande på varje gård.</li>
            <li>Mellansekvenser med ett gris-oink när Önki hittas.</li>
          </ul>
          <button
            type="button"
            className="primary-button"
            disabled={!selectedCharacterId}
            onClick={() => selectedCharacterId && onStart(selectedCharacterId)}
          >
            Börja 3D-resan
          </button>
        </div>
      </aside>
    </section>
  );
}
