import type { OverlayDebugSource } from "../overlayDebug";
import { ScreenSpaceHtml } from "./ScreenSpaceHtml";

export interface OverlayAuditCounts {
  genericLabels: number;
  staticStructureLabels: number;
  npcLabels: number;
  bottomHud: number;
  magnifierOverlay: number;
  vehicleHud: number;
  cutsceneOverlay: number;
}

export interface OverlayAuditSnapshot {
  sceneId: string;
  viewport: {
    width: number;
    height: number;
    zoom: number;
  };
  nearbyInteractable: string | null;
  focusedInteractable: string | null;
  magnifierEnabled: boolean;
  activeVehicle: string | null;
  hiddenSources: OverlayDebugSource[];
  counts: OverlayAuditCounts;
}

export function getOverlayAuditViewport() {
  if (typeof window === "undefined") {
    return {
      width: 0,
      height: 0,
      zoom: 1,
    };
  }

  const viewport = window.visualViewport;

  return {
    width: Math.round(viewport?.width ?? window.innerWidth),
    height: Math.round(viewport?.height ?? window.innerHeight),
    zoom: Number((viewport?.scale ?? 1).toFixed(2)),
  };
}

export function OverlayAuditPanel({ snapshot }: { snapshot: OverlayAuditSnapshot }) {
  return (
    <ScreenSpaceHtml>
      <div className="overlay-debug-panel">
        <div className="overlay-debug-title">Overlay Audit</div>
        <div className="overlay-debug-grid">
          <span>scene</span>
          <span>{snapshot.sceneId}</span>
          <span>viewport</span>
          <span>{`${snapshot.viewport.width} x ${snapshot.viewport.height} @ ${snapshot.viewport.zoom}x`}</span>
          <span>nearby</span>
          <span>{snapshot.nearbyInteractable ?? "-"}</span>
          <span>focused</span>
          <span>{snapshot.focusedInteractable ?? "-"}</span>
          <span>magnifier</span>
          <span>{snapshot.magnifierEnabled ? "on" : "off"}</span>
          <span>vehicle</span>
          <span>{snapshot.activeVehicle ?? "-"}</span>
          <span>hidden</span>
          <span>{snapshot.hiddenSources.join(", ") || "none"}</span>
          <span>generic</span>
          <span>{snapshot.counts.genericLabels}</span>
          <span>static</span>
          <span>{snapshot.counts.staticStructureLabels}</span>
          <span>npc</span>
          <span>{snapshot.counts.npcLabels}</span>
          <span>hud</span>
          <span>{snapshot.counts.bottomHud}</span>
          <span>magnifier</span>
          <span>{snapshot.counts.magnifierOverlay}</span>
          <span>vehicle hud</span>
          <span>{snapshot.counts.vehicleHud}</span>
          <span>cutscene</span>
          <span>{snapshot.counts.cutsceneOverlay}</span>
        </div>
      </div>
    </ScreenSpaceHtml>
  );
}
