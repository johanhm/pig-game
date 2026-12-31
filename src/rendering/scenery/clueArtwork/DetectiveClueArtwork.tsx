import { useEffect, useState } from "react";
import { createClueArtworkGeometry, hasLiteralClueArtwork } from "./geometry";
import type { ClueArtBatch } from "./geometry";
export { hasLiteralClueArtwork } from "./geometry";

/** Render the literal object at its authored local position. The owning interaction
 * group provides position, click dispatch, label and stage gating; never mount a
 * neutral evidence marker as well as this artwork. Geometry is allocated in an
 * effect (not a possibly discarded StrictMode render) and disposed on its cleanup.
 * Declarative material nodes retain normal R3F lifecycle disposal. */
export function DetectiveClueArtwork({ targetId }: { targetId: string }) {
  const [art, setArt] = useState<{ targetId: string; batches: ClueArtBatch[] } | null>(null);
  useEffect(() => {
    const batches = createClueArtworkGeometry(targetId);
    setArt({ targetId, batches });
    return () => {
      for (const batch of batches) batch.geometry.dispose();
    };
  }, [targetId]);
  if (!hasLiteralClueArtwork(targetId) || art?.targetId !== targetId) return null;
  return (
    <group name={`clue-art:${targetId}`}>
      {art.batches.map(({ color, geometry }) => (
        <mesh key={color} geometry={geometry}>
          <meshStandardMaterial color={color} roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}
