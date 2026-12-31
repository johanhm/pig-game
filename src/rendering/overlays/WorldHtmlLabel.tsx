import type { ReactNode } from "react";
import { Html } from "@react-three/drei";
import { Vector3, type Camera, type Object3D } from "three";

// DOM labels are pixel-aligned, rather than oscillating by fractions of a
// pixel as the camera eases to rest. This keeps small interactive markers
// visually stable without freezing their actual world-space projection.
const projected = new Vector3();
function pixelPosition(object: Object3D, camera: Camera, size: { width: number; height: number }) {
  projected.setFromMatrixPosition(object.matrixWorld).project(camera);
  return [
    Math.round(((projected.x + 1) * size.width) / 2),
    Math.round(((1 - projected.y) * size.height) / 2),
  ];
}

export function WorldHtmlLabel({
  hidden = false,
  interactive = false,
  position,
  className,
  children,
}: {
  hidden?: boolean;
  interactive?: boolean;
  position: [number, number, number];
  className: string;
  children: ReactNode;
}) {
  if (hidden) {
    return null;
  }

  return (
    <Html
      center
      position={position}
      calculatePosition={pixelPosition}
      style={{ pointerEvents: interactive ? "auto" : "none" }}
    >
      <div className={className}>{children}</div>
    </Html>
  );
}
