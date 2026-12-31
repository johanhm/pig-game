import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type ReactNode } from "react";
import { Group, Vector3 } from "three";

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
      <Html fullscreen>{children}</Html>
    </group>
  );
}
