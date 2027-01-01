// @vitest-environment node
import { describe, expect, it } from "vitest";
import * as T from "three";
import { palette, variants } from "./avatarStyle";
import { humanWardrobe } from "./humanWardrobe";
import { disposeModel } from "./geometry";

describe("Ruffled pinafore kitchen apron", () => {
  it("uses a square cotton bib, full pleated skirt and symmetrical shoulder frills only in kitchen", () => {
    const [, primary, secondary, style] = variants[1];
    const model = new T.Group();
    const m = palette(primary, secondary, "human", { ...style, outfit: "kitchen" });
    humanWardrobe(model, m, { ...style, outfit: "kitchen" });
    const bib = model.getObjectByName("white_apron_bib") as T.Mesh;
    const skirt = model.getObjectByName("gathered_apron_skirt") as T.Mesh;
    expect(bib).toBeInstanceOf(T.Mesh);
    expect(skirt).toBeInstanceOf(T.Mesh);
    expect((bib.material as T.MeshStandardMaterial).color.getHexString()).toBe("fff5e9");
    const cloth = skirt.geometry.getAttribute("position");
    const waist = new T.Vector3().fromBufferAttribute(cloth, 0).x;
    const hem = new T.Vector3().fromBufferAttribute(cloth, cloth.count - 1);
    expect(Math.abs(hem.x)).toBeGreaterThan(Math.abs(waist) * 1.4);
    expect(hem.y).toBeLessThan(0.65);
    const ruffles = model.children.filter((mesh) => mesh.name === "gathered_shoulder_volang");
    expect(ruffles).toHaveLength(2);
    for (const ruffle of ruffles) {
      const cloth = (ruffle as T.Mesh).material as T.MeshStandardMaterial;
      expect(cloth.name).toBe("apronGingham");
      expect(cloth.map?.name).toBe("original-apron-gingham");
      const bounds = new T.Box3().setFromObject(ruffle);
      expect(bounds.max.y).toBeGreaterThan(2);
      expect(bounds.max.z).toBeGreaterThan(0.2);
      expect(bounds.min.z).toBeLessThan(-0.2);
    }
    expect(model.getObjectByName("red_apron_waistband")).toBeTruthy();
    expect(model.getObjectByName("red_apron_hem_binding")).toBeTruthy();
    expect(model.getObjectByName("apron_sewn_pocket")).toBeTruthy();
    expect(model.getObjectByName("red_apron_pocket_binding")).toBeTruthy();
    disposeModel(model);
    const indoor = new T.Group();
    humanWardrobe(indoor, palette(primary, secondary), { ...style, outfit: "indoor" });
    expect(indoor.getObjectByName("white_apron_bib")).toBeUndefined();
    disposeModel(indoor);
  });
});
