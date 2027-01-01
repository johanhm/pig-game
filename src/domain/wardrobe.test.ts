import { expect, test } from "vitest";
import { canChangeOutfit, resolvePlayerOutfit, normalizeWardrobeMode } from "./wardrobe";

test("automatic outfit follows only actual scene and household activity, with kitchen priority", () => {
  expect(resolvePlayerOutfit("johan", "auto", "overworld", null, true)).toBe("work");
  expect(resolvePlayerOutfit("jennie", "auto", "farm")).toBe("work");
  expect(resolvePlayerOutfit("jennie", "auto", "toilet")).toBe("indoor");
  expect(resolvePlayerOutfit("jennie", "auto", "toilet", null, true)).toBe("pajamas");
  expect(resolvePlayerOutfit("jennie", "auto", "toilet", "squeaky-drawer", true)).toBe("kitchen");
  expect(resolvePlayerOutfit("johan", "auto", "overworld", "squeaky-drawer")).toBe("kitchen");
  expect(resolvePlayerOutfit("johan", "auto", "overworld", "fika")).toBe("work");
});
test("manual choice and older/invalid save defaults preserve only compatible characters", () => {
  expect(resolvePlayerOutfit("johan", "indoor", "farm")).toBe("indoor");
  expect(resolvePlayerOutfit("jennie", "pajamas", "overworld", "squeaky-drawer")).toBe("pajamas");
  expect(resolvePlayerOutfit("jennie", undefined, "farm")).toBe("work");
  expect(normalizeWardrobeMode("unknown")).toBe("auto");
  expect(canChangeOutfit("hamna")).toBe(false);
  expect(resolvePlayerOutfit("hamna", "pajamas", "toilet", null, true)).toBeUndefined();
  expect(resolvePlayerOutfit("stella", "kitchen", "farm")).toBeUndefined();
});

test("spa is Jennie-only, manually selected and never selected by automatic mode", () => {
  expect(resolvePlayerOutfit("jennie", "spa", "farm")).toBe("spa");
  expect(resolvePlayerOutfit("jennie", "spa", "toilet", "squeaky-drawer", true)).toBe("spa");
  expect(resolvePlayerOutfit("johan", "spa", "farm")).toBe("work");
  expect(resolvePlayerOutfit("jennie", "auto", "toilet", null, true)).toBe("pajamas");
  expect(normalizeWardrobeMode("spa", "jennie")).toBe("spa");
  expect(normalizeWardrobeMode("spa", "johan")).toBe("auto");
});
