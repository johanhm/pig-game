import type { WorldViewportProps } from "./shared/viewportTypes";
import { useMemo, useState } from "react";
import { parseOverlayDebugParams } from "./overlayDebug";
import { FallbackSceneView } from "./runtime/FallbackSceneView";
import { Canvas } from "@react-three/fiber";
import { SceneRenderer } from "./runtime/SceneRenderer";

function supportsWebGL() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  try {
    const canvas = document.createElement("canvas");
    if (!window.WebGL2RenderingContext) return false;
    const context = canvas.getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

export function WorldViewport(props: WorldViewportProps) {
  const overlayDebugConfig = useMemo(
    () =>
      parseOverlayDebugParams(
        typeof window === "undefined" ? "" : window.location.search,
        import.meta.env.DEV,
      ),
    [],
  );

  const [webGLAvailable] = useState(supportsWebGL);
  if (!webGLAvailable) {
    return (
      <div onPointerDownCapture={props.onUserGesture}>
        <FallbackSceneView
          key={props.scene.sceneId}
          scene={props.scene}
          worldView={props.worldView}
          worldVehicle={props.worldVehicle}
          onWorldVehicleChange={props.onWorldVehicleChange}
          character={props.character}
          interactables={props.scene.interactables}
          onInteractable={props.onInteractable}
          onPlayerPositionChange={props.onPlayerPositionChange}
          onVehicleAudioChange={props.onVehicleAudioChange}
          onVehicleHorn={props.onVehicleHorn}
          onRevealReady={props.onRevealReady}
        />
      </div>
    );
  }

  return (
    <div className="world-canvas-shell" onPointerDownCapture={props.onUserGesture}>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        camera={{ position: [0, 9, 9], fov: 44, near: 0.1, far: 180 }}
      >
        <SceneRenderer
          key={props.scene.sceneId}
          {...props}
          overlayDebugConfig={overlayDebugConfig}
        />
      </Canvas>
    </div>
  );
}
