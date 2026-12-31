import type { PieceId } from "../../../domain/construction";
import { constructionBoxes } from "./geometry";

/** Parent owns exact persisted position/yaw, interaction and colliders. Ghost is
 * a visual preview only and never creates resource or object state. */
export function ConstructionArtwork({
  piece,
  ghost = false,
}: {
  readonly piece: PieceId;
  readonly ghost?: boolean;
}) {
  return (
    <group name={`construction:${piece}`}>
      {constructionBoxes[piece].map((part) => (
        <mesh
          key={part.id}
          position={[...part.position]}
          castShadow={!ghost}
          receiveShadow={!ghost}
        >
          <boxGeometry args={[...part.size]} />
          <meshStandardMaterial
            color={part.color}
            transparent={ghost}
            opacity={ghost ? 0.48 : 1}
            depthWrite={!ghost}
          />
        </mesh>
      ))}
    </group>
  );
}
