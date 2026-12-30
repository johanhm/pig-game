import { describe, expect, it } from "vitest";
import {
  isOverlayDebugSourceHidden,
  parseOverlayDebugParams,
} from "./overlayDebug";

describe("parseOverlayDebugParams", () => {
  it("disables overlay debugging outside development", () => {
    expect(parseOverlayDebugParams("?debugOverlays=1&hideOverlaySources=generic", false)).toEqual(
      {
        enabled: false,
        hiddenSources: [],
      },
    );
  });

  it("parses the debug flag and known hidden overlay sources", () => {
    expect(
      parseOverlayDebugParams(
        "?debugOverlays=1&hideOverlaySources=generic,static,unknown,static,vehicle",
        true,
      ),
    ).toEqual({
      enabled: true,
      hiddenSources: ["generic", "static", "vehicle"],
    });
  });

  it("treats source lookups as membership checks", () => {
    const config = parseOverlayDebugParams(
      "?hideOverlaySources=generic,hud,magnifier",
      true,
    );

    expect(isOverlayDebugSourceHidden(config, "hud")).toBe(true);
    expect(isOverlayDebugSourceHidden(config, "npc")).toBe(false);
  });
});
