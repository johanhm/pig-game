// @vitest-environment node
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { GameIcon } from "./GameIcon";
import { GameButton } from "./GameButton";
import { GamePanel } from "./GamePanel";
import { GameWordmark } from "./GameWordmark";
import { gameIcons, type GameIconName } from "./icons";

describe("original Nordic animal-inspired art system", () => {
  it("renders every documented semantic pictogram at the 24-unit viewBox without an outside image", () => {
    const keys = Object.keys(gameIcons) as GameIconName[];
    expect(keys.length).toBeGreaterThanOrEqual(125);
    for (const name of keys) {
      const icon = renderToStaticMarkup(<GameIcon name={name} />);
      expect(icon).toContain('viewBox="0 0 24 24"');
      expect(icon).toContain('aria-hidden="true"');
      expect(icon).toContain(`data-game-icon="${name}"`);
      expect(icon).not.toContain("http");
      expect(gameIcons[name].length).toBeGreaterThan(0);
      for (const path of gameIcons[name]) expect(path.d).toMatch(/^M/);
    }
  });
  it("keeps icon-only buttons semantic, actual disabled states and selected labels", () => {
    const button = renderToStaticMarkup(
      <GameButton icon="menu.pause" variant="icon" aria-label="Paus" disabled active={true} />,
    );
    expect(button).toContain('type="button"');
    expect(button).toContain('aria-label="Paus"');
    expect(button).toContain('disabled=""');
    expect(button).toContain('aria-pressed="true"');
    expect(button).toContain("game-button--active");
    const img = renderToStaticMarkup(<GameIcon name="resource.wood" title="Trä" />);
    expect(img).toContain('role="img"');
    expect(img).toContain("<title");
    expect(img).not.toContain('aria-hidden="true"');
  });
  it("uses animal-shaped frame variants and keeps the original title as live text", () => {
    expect(renderToStaticMarkup(<GamePanel variant="paper">Bevis</GamePanel>)).toContain(
      'data-game-motif="owl"',
    );
    expect(renderToStaticMarkup(<GamePanel motif="hedgehog">Karta</GamePanel>)).toContain(
      'data-game-motif="hedgehog"',
    );
    expect(renderToStaticMarkup(<GameWordmark />)).toContain("Find the Önki");
  });
  it("keeps exact approved foreground/background pairs legible across both themes", () => {
    const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const luminance = (rgb: number[]) =>
      rgb
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((total, v, i) => total + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a: number[], b: number[]) => {
      const [hi, lo] = [luminance(a), luminance(b)].sort((a, b) => b - a);
      return (hi + 0.05) / (lo + 0.05);
    };
    const pairs = [
      ["#FFF5DF", "#20342E"],
      ["#FFF5DF", "#31463B"],
      ["#FFF5DF", "#42594A"],
      ["#101F1D", "#E4C57E"],
      ["#2D2924", "#F7EAD0"],
      ["#D5C6B0", "#34433C"],
      ["#FFE099", "#20342E"],
      ["#F0A495", "#20342E"],
    ];
    for (const [foreground, background] of pairs)
      expect(contrast(channels(foreground), channels(background))).toBeGreaterThanOrEqual(4.5);
    for (const [fg, bg] of [
      ["#78DBEE", "#20342E"],
      ["#205680", "#F7EAD0"],
    ])
      expect(contrast(channels(fg), channels(bg))).toBeGreaterThanOrEqual(3);
    const opacity = 232 / 255;
    for (const backdrop of [0, 1])
      expect(
        contrast(
          channels("#FFF5DF"),
          channels("#20342E").map((v) => v * opacity + backdrop * (1 - opacity)),
        ),
      ).toBeGreaterThanOrEqual(4.5);
  });
});
