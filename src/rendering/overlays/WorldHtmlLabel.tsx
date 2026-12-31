import type { ReactNode } from "react";
import { Html } from "@react-three/drei";

export function WorldHtmlLabel({
  hidden = false,
  position,
  className,
  children,
}: {
  hidden?: boolean;
  position: [number, number, number];
  className: string;
  children: ReactNode;
}) {
  if (hidden) {
    return null;
  }

  return (
    <Html center position={position}>
      <div className={className}>{children}</div>
    </Html>
  );
}
