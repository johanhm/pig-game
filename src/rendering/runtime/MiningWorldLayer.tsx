import { decodeBuiltObject } from "../../domain/construction";
import type { MiningRuntimePort } from "../../domain/world/miningRuntimePort";
import type { CoordinateTuple } from "../../domain/world/types";
import { MiningVehicleActor } from "../actors/mining/MiningVehicleActor";
import { ConstructionArtwork } from "../scenery/constructionArtwork/ConstructionArtwork";

/** The existing world Canvas owns this render-only projection. Clicks emit
 * intents, never create object state or modify terrain. */
export function MiningWorldLayer({
  port,
  hideDrillModel = false,
  focus,
  onDrillInteraction,
}: {
  port: MiningRuntimePort;
  hideDrillModel?: boolean;
  focus?: CoordinateTuple;
  onDrillInteraction?: () => void;
}) {
  const preview = port.preview?.placement;
  const distance = focus ? Math.hypot(...port.pose.position.map((v, i) => v - focus[i])) : 0;
  return (
    <group name="mining-world-layer">
      <group visible={!hideDrillModel}>
        <MiningVehicleActor
          pose={port.pose}
          lod={distance < 24 ? "high" : distance < 55 ? "medium" : "low"}
          onInteract={port.drill.occupied ? undefined : (onDrillInteraction ?? port.onBoard)}
        />
      </group>
      {port.objects.flatMap((object) => {
        const built = decodeBuiltObject(object);
        if (!built || object.kind !== "placed") return [];
        if (focus && Math.hypot(...object.placement.position.map((v, i) => v - focus[i])) > 120)
          return [];
        return [
          <group
            key={object.entityId}
            position={object.placement.position}
            rotation={[0, object.placement.yaw, 0]}
            scale={object.placement.scale}
            onPointerDown={(event) => {
              // Terrain targeting also uses pointer-down. Claim the nearer
              // accepted built object before the ray reaches the terrain;
              // otherwise terrain opens a build modal before a later click.
              if (port.onBuildObject(object.entityId)) event.stopPropagation();
            }}
          >
            <ConstructionArtwork piece={built.piece} />
          </group>,
        ];
      })}
      {preview && port.preview && (
        <group
          position={preview.placement.position}
          rotation={[0, preview.placement.yaw, 0]}
          scale={preview.placement.scale}
        >
          <ConstructionArtwork piece={port.preview.piece} ghost />
        </group>
      )}
    </group>
  );
}
