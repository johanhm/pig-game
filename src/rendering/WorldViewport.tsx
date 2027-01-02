import { FallbackWorldActivities } from "./runtime/FallbackWorldActivities";
import { rocketAtmosphereOpacity, rocketUsesOrbitalView } from "../domain/rocket/flight";
import { RocketFlightScene, RocketOrbitalClock } from "./runtime/RocketFlightView";
import type { WorldViewportProps } from "./shared/viewportTypes";
import { useEffect, useMemo, useRef, useState } from "react";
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

  const fallbackClock = useRef(0);
  const atmosphereClock = props.worldClock ?? fallbackClock;
  const [webGLAvailable] = useState(supportsWebGL);
  const availability = props.onAvailability;
  useEffect(() => {
    availability?.(webGLAvailable);
  }, [availability, webGLAvailable]);
  const [population, setPopulation] = useState({ count: 0, walking: 0 });
  if (!webGLAvailable && props.terrain)
    return (
      <p role="alert">
        Den här världen behöver WebGL 2 för riktig terräng och säker rörelse. Prova en annan
        webbläsare.
      </p>
    );
  if (!webGLAvailable && props.rocketFlight)
    return (
      <div className="rocket-experience" role="region" aria-label="Stjärnbärsraketen">
        <div className="rocket-fallback" aria-label="Textläge för rymdflygning">
          🚀 <div>{rocketUsesOrbitalView(props.rocketFlight) ? "🌍" : "☁️"}</div>
        </div>
        {props.rocketHud}
      </div>
    );
  if (!webGLAvailable) {
    return (
      <div onPointerDownCapture={props.onUserGesture}>
        {!props.activityRuntime?.activeId ? (
          <FallbackSceneView
            key={props.scene.sceneId}
            scene={props.scene}
            worldView={props.worldView}
            worldVehicle={props.worldVehicle}
            onWorldVehicleChange={props.onWorldVehicleChange}
            character={props.character}
            interactables={props.scene.interactables.filter(
              (item) => item.id !== props.farmVehicle?.site.boardId,
            )}
            onInteractable={props.onInteractable}
            onPlayerPositionChange={props.onPlayerPositionChange}
            onVehicleAudioChange={props.onVehicleAudioChange}
            onVehicleHorn={props.onVehicleHorn}
            onRevealReady={props.onRevealReady}
          />
        ) : null}
        {props.activityRuntime ? (
          <FallbackWorldActivities
            {...props.activityRuntime}
            playerPosition={props.playerPosition}
            navigationNodes={props.scene.navigationNodes}
            onMove={(position) => props.onPlayerPositionChange(props.scene.sceneId, position)}
          />
        ) : null}
        {!props.activityRuntime?.activeId && props.farmVehicle ? (
          <p className="world-chip">
            Gårdstraktorn kräver 3D-visning. De övriga aktiviteterna fungerar även här.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className="world-canvas-shell"
      data-player-outfit={props.avatarConfig.outfit}
      data-pet-companion={props.petCompanion?.species}
      data-pet-name={props.petCompanion?.name}
      data-farmhouse-ready={props.farmhouse ? "true" : "false"}
      onPointerDownCapture={props.onUserGesture}
    >
      <span
        className="world-animal-summary"
        data-animal-count={population.count}
        data-walking-animal-count={population.walking}
      >
        Djur i närheten: {population.count}, {population.walking} i rörelse.
      </span>
      <Canvas
        shadows
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
        camera={{ position: [0, 9, 9], fov: 44, near: 0.1, far: props.terrain ? 240 : 180 }}
      >
        {props.rocketFlight && rocketUsesOrbitalView(props.rocketFlight) ? (
          <>
            <RocketOrbitalClock
              clock={atmosphereClock}
              paused={!!props.atmospherePaused}
              onSeasonChange={props.onSeasonChange}
              onDayPhaseChange={props.onDayPhaseChange}
              onGameDayChange={props.onGameDayChange}
              onClockCheckpoint={props.onClockCheckpoint}
            />
            <RocketFlightScene
              flight={props.rocketFlight}
              cameraPerspective={props.cameraPerspective}
            />
          </>
        ) : (
          <SceneRenderer
            key={props.scene.sceneId}
            {...props}
            onAnimalPopulation={(count, walking) =>
              setPopulation((previous) =>
                previous.count === count && previous.walking === walking
                  ? previous
                  : { count, walking },
              )
            }
            overlayDebugConfig={overlayDebugConfig}
            atmosphereClock={atmosphereClock}
          />
        )}
      </Canvas>
      {props.rocketFlight ? (
        <div
          className="rocket-atmosphere-transition"
          aria-hidden="true"
          style={{ opacity: rocketAtmosphereOpacity(props.rocketFlight) }}
        />
      ) : null}
      {props.rocketFlight ? (
        <div
          className="rocket-world-overlay"
          role="region"
          aria-label="Stjärnbärsraketen"
          data-world-flight-position={JSON.stringify(props.rocketFlight.position)}
        >
          {props.rocketHud}
        </div>
      ) : null}
    </div>
  );
}

export { RocketFlightView } from "./runtime/RocketFlightView";

export type { WorldControlBridge } from "./shared/viewportTypes";
