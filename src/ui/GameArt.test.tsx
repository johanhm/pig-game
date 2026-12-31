import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { playerCharacters } from "../content/gameContent";
import { npcDialogueEnhancements } from "../content/dialogueEnhancements";
import { CharacterArt } from "./GameArt";
import { playerPortrait } from "./playerPortrait";

function imageBytes(path: string): Buffer {
  return readFileSync(resolve(process.cwd(), "public", path.replace(/^\/+/, "")));
}

describe("portrait art", () => {
  it("renders each playable character with a distinct base-aware, accessible portrait", () => {
    const urls = new Set<string>();
    const view = render(
      <>
        {playerCharacters.map((character) => (
          <CharacterArt key={character.id} character={character} />
        ))}
      </>,
    );
    for (const character of playerCharacters) {
      const portrait = screen.getByRole("img", { name: character.name });
      const path = `/portraits/${character.id}-player.webp`;
      expect(portrait).toHaveAttribute("src", playerPortrait(character.id));
      expect(portrait).toHaveAttribute("decoding", "async");
      expect(portrait).toHaveAttribute("width", "160");
      const bytes = imageBytes(path);
      expect(bytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(bytes.subarray(8, 12).toString()).toBe("WEBP");
      expect(bytes.length).toBeLessThan(160_000);
      urls.add(playerPortrait(character.id));
    }
    expect(urls.size).toBe(6);
    view.unmount();
  });

  it("keeps every authored NPC portrait path valid and within the delivery budget", () => {
    const paths = Object.values(npcDialogueEnhancements).map((npc) => npc.portraitImage);
    expect(new Set(paths).size).toBe(9);
    for (const path of paths) {
      expect(path).toBeDefined();
      if (!path) throw new Error("Missing NPC portrait");
      const bytes = imageBytes(path);
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(bytes.readUInt32BE(16)).toBe(311);
      expect(bytes.readUInt32BE(20)).toBe(311);
      expect(bytes.length).toBeLessThan(300_000);
    }
  });
});
