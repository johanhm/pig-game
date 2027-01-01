import { useState } from "react";
import {
  MAX_PET_NAME_LENGTH,
  normalizePetCompanion,
  type PetCompanion,
  type PetSpecies,
} from "../../domain/petCompanion";
import { GameButton } from "../art";
import { GameModal } from "../shell/GameShell";

export function PetCompanionMenu({
  pet,
  onChange,
  onBack,
}: {
  pet?: PetCompanion;
  onChange: (choice?: PetCompanion) => void;
  onBack: () => void;
}) {
  const [species, setSpecies] = useState<PetSpecies>(pet?.species ?? "dog");
  const [name, setName] = useState(pet?.name ?? "");
  const choice = normalizePetCompanion({ species, name });
  return (
    <GameModal title="Min följeslagare" onBack={onBack}>
      <form
        className="pig-settings"
        onSubmit={(event) => {
          event.preventDefault();
          if (choice) {
            onChange(choice);
            onBack();
          }
        }}
      >
        <p>Välj en vän som följer med dig när du går omkring på gårdarna.</p>
        <fieldset className="pig-settings">
          <legend>Välj djur</legend>
          {(
            [
              ["dog", "Hund"],
              ["cat", "Katt"],
            ] as const
          ).map(([id, label]) => (
            <label key={id} className="pig-settings-row">
              <input
                type="radio"
                name="pet-species"
                checked={species === id}
                onChange={() => setSpecies(id)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <label className="pig-settings-row">
          Namn
          <input
            name="pet-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_PET_NAME_LENGTH}
            autoComplete="off"
            placeholder={species === "dog" ? "Till exempel Timmy" : "Till exempel Maja"}
            required
          />
        </label>
        <GameButton variant="primary" type="submit" disabled={!choice}>
          {pet ? "Spara följeslagare" : "Ta med min följeslagare"}
        </GameButton>
        {pet ? (
          <GameButton
            type="button"
            onClick={() => {
              onChange(undefined);
              onBack();
            }}
          >
            Låt följeslagaren stanna hemma
          </GameButton>
        ) : null}
      </form>
    </GameModal>
  );
}
