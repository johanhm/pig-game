/// <reference lib="webworker" />
import { CHUNK_SIZE, isChunkCoord, surfaceColumnFeatures } from "../../../domain/terrain";
import { bindTerrainDescriptor } from "../../../domain/world/terrainDescriptor";
import {
  isComposedTerrainIdentity,
  type TerrainAuthority,
} from "../../../domain/world/terrainAuthority";
import type { WorldBounds } from "../../../domain/model";
import { buildDistantTerrainRelief } from "./distantTerrainRelief";
import type { DistantWorkerMessage, DistantWorkerReply } from "./distantTerrainWorkerProtocol";
declare const self: DedicatedWorkerGlobalScope;
let authority: TerrainAuthority | null = null;
let initializationFailure: string | null = null;
let caveSignature = "",
  caveBounds: readonly WorldBounds[] = [];
function surfaceOpenings(focus: readonly [number, number], radius: number): readonly WorldBounds[] {
  if (
    !authority ||
    !isComposedTerrainIdentity(authority.identity) ||
    authority.identity.generatorVersion !== 4
  )
    throw Error("Distant relief requires pinned V4 base");
  const cx = Math.floor(focus[0] / CHUNK_SIZE),
    cz = Math.floor(focus[1] / CHUNK_SIZE),
    ring = Math.ceil(radius / CHUNK_SIZE) + 2;
  const signature = `${cx},${cz},${ring}`;
  if (caveSignature === signature) return caveBounds;
  const raw = { seed: authority.identity.seed, generatorVersion: 3 as const },
    entrances = new Map<string, WorldBounds>();
  for (let x = cx - ring; x <= cx + ring; x++)
    for (let z = cz - ring; z <= cz + ring; z++) {
      if (!isChunkCoord([x, 0, z])) continue;
      for (const feature of surfaceColumnFeatures(raw, x, z)) {
        if (feature.kind !== "entrance") continue;
        const pad = feature.radius + 1;
        entrances.set(feature.id, {
          minX: Math.min(feature.from[0], feature.to[0]) - pad,
          maxX: Math.max(feature.from[0], feature.to[0]) + pad,
          minZ: Math.min(feature.from[2], feature.to[2]) - pad,
          maxZ: Math.max(feature.from[2], feature.to[2]) + pad,
        });
      }
    }
  caveBounds = [...entrances.values()];
  caveSignature = signature;
  return caveBounds;
}
self.addEventListener("message", (event: MessageEvent<DistantWorkerMessage>) => {
  const message = event.data;
  if (message.type === "initialize") {
    try {
      if (authority || initializationFailure) throw Error("Distant worker cannot rebind");
      authority = bindTerrainDescriptor(message.descriptor);
      const reply: DistantWorkerReply = { type: "initialized" };
      self.postMessage(reply);
    } catch (error) {
      initializationFailure =
        error instanceof Error ? error.message : "Distant worker initialization failure";
      authority = null;
      const reply: DistantWorkerReply = {
        type: "initialization-error",
        message: initializationFailure,
      };
      self.postMessage(reply);
    }
    return;
  }
  const { request } = message;
  try {
    if (!authority || initializationFailure)
      throw Error(initializationFailure ?? "Distant worker uninitialized");
    if (!Number.isFinite(request.radius) || request.radius < 16 || request.radius > 208)
      throw Error("Invalid distant terrain radius");
    const data = buildDistantTerrainRelief({
      authority,
      focus: request.focus,
      nearOwnedColumns: new Set(request.nearOwnedColumns),
      knowledge: {
        complete: true,
        editedColumns: new Set(request.editedColumns),
        excludedBounds: surfaceOpenings(request.focus, request.radius),
      },
      radius: request.radius,
      mobile: request.mobile,
      guardColumns: 0,
    });
    const reply: DistantWorkerReply = {
      type: "result",
      token: request.token,
      signature: request.signature,
      data,
    };
    self.postMessage(reply, [
      data.position.buffer,
      data.color.buffer,
      data.index.buffer,
      data.columnIndexOffsets.buffer,
    ]);
  } catch (error) {
    const reply: DistantWorkerReply = {
      type: "error",
      token: request.token,
      signature: request.signature,
      message: error instanceof Error ? error.message : "Distant relief failed",
    };
    self.postMessage(reply);
  }
});
