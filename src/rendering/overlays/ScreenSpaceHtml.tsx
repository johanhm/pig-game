import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import { Group, Vector3, type Camera, type Object3D } from "three";

// The anchor stays in front of the camera for visibility, but fullscreen DOM
// layout is always centered on the pixel viewport, independent of camera lerp.
const ignoreWorldOcclusion = () => {};
const screenCenter = (
  _object: Object3D,
  _camera: Camera,
  size: { width: number; height: number },
) => [size.width / 2, size.height / 2];

/** Full-screen DOM overlays must never be occluded by an arbitrary world origin.
 * Drei still checks whether the anchor is behind the camera even in fullscreen
 * mode, so place a non-rendered anchor directly in front of the current camera. */
export function ScreenSpaceHtml({ children }: { children: ReactNode }) {
  const anchor = useRef<Group>(null);
  const direction = useRef(new Vector3());
  useFrame(({ camera }) => {
    if (!anchor.current) return;
    camera.getWorldDirection(direction.current);
    anchor.current.position.copy(camera.position).add(direction.current);
    anchor.current.updateMatrixWorld();
  });
  return (
    <group ref={anchor}>
      {/* The transparent fullscreen wrapper must never intercept scene labels
          or ground clicks. Actual HUD buttons opt into pointer events. */}
      <Html
        fullscreen
        calculatePosition={screenCenter}
        // Drei may classify the anchor as behind the camera before its first frame.
        // A fixed screen position does not trigger a subsequent visibility refresh.
        // Fullscreen controls are intentionally visible independent of world projection.
        onOcclude={ignoreWorldOcclusion}
        style={{ pointerEvents: "none" }}
      >
        {children}
      </Html>
    </group>
  );
}
