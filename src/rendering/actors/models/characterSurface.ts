import * as T from "three";
import { material, type ModelMaterial } from "./geometry";

export type CharacterSurface =
  "canvas" | "knit" | "leather" | "skin" | "hair" | "feather" | "fur" | "scale";
const SIZE = 64;
const textures = new Map<CharacterSurface, T.DataTexture>();
function grain(x: number, y: number): number {
  let value = Math.imul(x + 17, 0x45d9f3b) ^ Math.imul(y + 31, 0x27d4eb2d);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  return ((value ^ (value >>> 13)) >>> 0) / 0xffffffff;
}
function textureFor(kind: CharacterSurface): T.DataTexture {
  const existing = textures.get(kind);
  if (existing) return existing;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++)
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE,
        v = y / SIZE,
        noise = grain(x, y) - 0.5;
      let bump = 0;
      switch (kind) {
        case "canvas":
          bump =
            0.17 * Math.sin(u * Math.PI * 32) * Math.cos(v * Math.PI * 32) +
            0.08 * Math.sin((u + v) * Math.PI * 64) +
            noise * 0.1;
          break;
        case "knit":
          bump =
            0.24 * Math.cos((u * 10 + Math.sin(v * Math.PI * 20) * 0.2) * Math.PI * 2) +
            0.1 * Math.cos(v * Math.PI * 32) +
            noise * 0.07;
          break;
        case "leather":
          bump =
            0.14 * Math.sin((u * 9 + v * 13) * Math.PI * 2) +
            0.08 * Math.cos((u * 17 - v * 9) * Math.PI * 2) +
            noise * 0.16;
          break;
        case "skin":
          bump = 0.06 * Math.sin((u * 7 + v * 9) * Math.PI * 2) + noise * 0.11;
          break;
        case "hair":
          bump =
            0.25 * Math.sin((u * 12 + Math.sin(v * Math.PI * 4) * 0.12) * Math.PI * 2) +
            noise * 0.045;
          break;
        case "feather":
          bump =
            0.2 * Math.cos((u * 9 + Math.sin(v * Math.PI * 8) * 0.3) * Math.PI * 2) +
            0.05 * Math.cos(v * Math.PI * 24) +
            noise * 0.07;
          break;
        case "fur":
          bump =
            0.15 * Math.cos((u * 14 + Math.sin(v * Math.PI * 8) * 0.1) * Math.PI * 2) +
            noise * 0.16;
          break;
        case "scale": {
          const row = Math.floor(v * 12),
            cx = (u * 12 + (row % 2) * 0.5) % 1,
            cy = (v * 12) % 1;
          const dist = Math.sqrt((cx - 0.5) ** 2 + ((cy - 0.5) * 0.8) ** 2);
          bump = 0.31 * Math.max(0, 1 - dist * 2) + noise * 0.06 - 0.12;
          break;
        }
      }
      const g = Math.max(0, Math.min(255, Math.round((0.5 + bump) * 255))),
        i = (y * SIZE + x) * 4;
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, SIZE, SIZE, T.RGBAFormat, T.UnsignedByteType);
  tex.name = `original-character-${kind}-microrelief`;
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.repeat.set(kind === "skin" ? 2 : kind === "hair" ? 1 : 2, kind === "hair" ? 1 : 2);
  textures.set(kind, tex);
  return tex;
}
/** Original deterministic shared micro-relief, not a loaded photograph or
 * per-actor texture. Per-instance material ownership is unchanged. */
export function surfaceMaterial(
  name: string,
  color: T.ColorRepresentation,
  kind: CharacterSurface,
  roughness = 0.82,
  scale = 0.012,
): ModelMaterial {
  const result = material(name, color, roughness);
  result.bumpMap = textureFor(kind);
  result.bumpScale = scale;
  return result;
}
