import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { WorldMapView } from "../../domain/world/mapView";
import type { MapPoint } from "../../domain/world/mapDiscovery";
import { GameButton, GameIcon } from "../art";
import { MapGraphic, type GraphicMapLayer } from "./MapGraphic";
import "./world-map.css";

function limits(view: WorldMapView, layer: GraphicMapLayer) {
  if (layer === "cave") {
    const p = view.caveFocus ?? view.position;
    return {
      minX: p.x - 68,
      maxX: p.x + 68,
      minZ: p.z - 68,
      maxZ: p.z + 68,
      minSpan: 16,
      maxSpan: 140,
    };
  }
  const b = view.bounds,
    extent = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return { ...b, minSpan: 32, maxSpan: Math.max(128, Math.min(8192, extent * 1.25)) };
}
function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
function clampedCenter(
  view: WorldMapView,
  layer: GraphicMapLayer,
  p: MapPoint,
  span: number,
): MapPoint {
  const b = limits(view, layer),
    margin = Math.min(64, span / 4);
  return {
    x: clamp(p.x, b.minX - margin, b.maxX + margin),
    z: clamp(p.z, b.minZ - margin, b.maxZ + margin),
  };
}
function initialViewport(view: WorldMapView, layer: GraphicMapLayer) {
  const bounds = limits(view, layer),
    focus = layer === "cave" ? (view.caveFocus ?? view.position) : view.position;
  const span =
    layer === "cave"
      ? 68
      : clamp(Math.max(144, bounds.maxSpan * 0.8), bounds.minSpan, bounds.maxSpan);
  return { center: { x: focus.x, z: focus.z }, span };
}
interface Viewport {
  center: MapPoint;
  span: number;
}
export interface WorldMapPanelProps {
  readonly view: WorldMapView;
  /** Selection only; the owning application persists a known waypoint marker.
   * Never invoke a move, teleport, investigation or quest completion action. */
  readonly onSelectDestination: (id: string | null) => void;
}
function MapPanelContent({ view, onSelectDestination }: WorldMapPanelProps) {
  const [layer, setLayer] = useState<GraphicMapLayer>(() =>
    view.layer === "cave" ? "cave" : "surface",
  );
  const [viewport, setViewport] = useState<Viewport>(() => initialViewport(view, layer));
  const drag = useRef<{ id: number; x: number; y: number; center: MapPoint } | null>(null);
  const [dragging, setDragging] = useState(false);
  const box = limits(view, layer);
  const span = clamp(viewport.span, box.minSpan, box.maxSpan);
  const center = clampedCenter(view, layer, viewport.center, span);
  const caveAvailable = view.caveFocus !== null && view.caveVisits.length > 0;
  const selected = view.markers.find((m) => m.id === view.selectedId);
  function chooseLayer(next: GraphicMapLayer) {
    if (next === layer || (next === "cave" && !caveAvailable)) return;
    setLayer(next);
    setViewport(initialViewport(view, next));
  }
  function pan(dx: number, dz: number) {
    setViewport((v) => ({
      span: v.span,
      center: clampedCenter(view, layer, { x: v.center.x + dx, z: v.center.z + dz }, v.span),
    }));
  }
  function zoom(factor: number) {
    setViewport((v) => {
      const next = clamp(v.span * factor, box.minSpan, box.maxSpan);
      return { span: next, center: clampedCenter(view, layer, v.center, next) };
    });
  }
  function recenter() {
    const p = layer === "cave" ? (view.caveFocus ?? view.position) : view.position;
    setViewport((v) => ({ ...v, center: { x: p.x, z: p.z } }));
  }
  function keyMap(event: KeyboardEvent<HTMLDivElement>) {
    const step = span * 0.17;
    switch (event.key) {
      case "ArrowUp":
        pan(0, -step);
        break;
      case "ArrowDown":
        pan(0, step);
        break;
      case "ArrowLeft":
        pan(-step, 0);
        break;
      case "ArrowRight":
        pan(step, 0);
        break;
      case "+":
      case "=":
        zoom(1 / 1.35);
        break;
      case "-":
        zoom(1.35);
        break;
      case "Home":
        recenter();
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, center };
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDragging(true);
    event.preventDefault();
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const scale = span / Math.max(1, Math.max(rect.width, rect.height));
    setViewport({
      span,
      center: clampedCenter(
        view,
        layer,
        {
          x: current.center.x - (event.clientX - current.x) * scale,
          z: current.center.z - (event.clientY - current.y) * scale,
        },
        span,
      ),
    });
    event.preventDefault();
  }
  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }
  return (
    <section className="pig-world-map" aria-label="Världskarta">
      <div className="pig-map-toolbar">
        <div className="pig-map-layer" role="group" aria-label="Kartlager">
          <GameButton
            icon="hud.map"
            active={layer === "surface"}
            onClick={() => chooseLayer("surface")}
          >
            Ytan
          </GameButton>
          {caveAvailable && (
            <GameButton active={layer === "cave"} onClick={() => chooseLayer("cave")}>
              Grottan
            </GameButton>
          )}
        </div>
        <div className="pig-map-tools" role="group" aria-label="Kartkontroller">
          <GameButton
            variant="icon"
            icon="hud.map.zoomplus"
            aria-label="Förstora karta"
            title="Förstora (+)"
            disabled={span <= box.minSpan + 0.001}
            onClick={() => zoom(1 / 1.35)}
          />
          <GameButton
            variant="icon"
            icon="hud.map.zoomminus"
            aria-label="Förminska karta"
            title="Förminska (−)"
            disabled={span >= box.maxSpan - 0.001}
            onClick={() => zoom(1.35)}
          />
          <GameButton
            variant="icon"
            icon="hud.map.recenter"
            aria-label="Centrera på mig"
            title="Centrera på mig (Home)"
            onClick={recenter}
          />
        </div>
      </div>
      <div className="pig-map-layout">
        <div className="pig-map-sheet">
          <div
            className="game-map-frame pig-map-viewport"
            role="region"
            aria-label="Kartyta. Dra för att panorera, eller använd piltangenter, plus, minus och Home."
            tabIndex={0}
            data-map-span={span.toFixed(2)}
            data-map-center={`${center.x.toFixed(2)},${center.z.toFixed(2)}`}
            data-dragging={dragging}
            onKeyDown={keyMap}
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={stopDrag}
            onPointerCancel={stopDrag}
            onLostPointerCapture={stopDrag}
          >
            <MapGraphic view={view} center={center} span={span} layer={layer} />
            <span className="pig-map-north" aria-hidden="true">
              <span>▲</span>N
            </span>
            <span className="pig-map-scale" aria-hidden="true">
              {Math.round(span)} m
            </span>
          </div>
          <div className="pig-map-pan" role="group" aria-label="Panorera karta">
            {(
              [
                ["V", "väster", -1, 0],
                ["N", "norr", 0, -1],
                ["S", "söder", 0, 1],
                ["Ö", "öster", 1, 0],
              ] as const
            ).map(([label, word, dx, dz]) => (
              <GameButton
                key={label}
                aria-label={`Panorera ${word}`}
                onClick={() => pan(dx * span * 0.17, dz * span * 0.17)}
              >
                {label}
              </GameButton>
            ))}
            <span className="pig-map-drag-hint">Dra kartan för att se dig omkring.</span>
          </div>
        </div>
        <aside className="pig-map-information">
          <div className="pig-map-location">
            <GameIcon name="hud.location" size={23} />
            <div>
              <small>Här är du</small>
              <strong>{view.location}</strong>
            </div>
          </div>
          <p className="pig-map-objective">
            <GameIcon name="hud.objective" size={20} />
            <span>{view.objective}</span>
          </p>
          {layer === "surface" ? (
            <>
              <h3>Kända platser</h3>
              <div className="pig-map-destination-list" role="group" aria-label="Kända platser">
                {view.markers.map((marker) => (
                  <GameButton
                    key={marker.id}
                    icon={marker.kind === "hub" ? "hud.map.hub" : "hud.map.farm"}
                    active={marker.id === view.selectedId}
                    aria-label={`Markera ${marker.label}`}
                    onClick={() => {
                      onSelectDestination(marker.id);
                      setViewport((v) => ({
                        ...v,
                        center: { x: marker.position.x, z: marker.position.z },
                      }));
                    }}
                  >
                    <span className="pig-map-place-name">{marker.label}</span>
                    <small>{marker.visited ? "Besökt" : "Känd plats"}</small>
                  </GameButton>
                ))}
              </div>
              {selected && (
                <div className="pig-map-selection">
                  <span>Markerad: {selected.label}</span>
                  <GameButton onClick={() => onSelectDestination(null)}>
                    Ta bort markering
                  </GameButton>
                </div>
              )}
              <div className="pig-map-legend" aria-label="Karttecken">
                <h3>Karttecken</h3>
                <span>
                  <i className="pig-legend-explored" />
                  Besökt område
                </span>
                <span>
                  <i className="pig-legend-road" />
                  Känd väg
                </span>
                <span>
                  <i className="pig-legend-unknown" />
                  Ej utforskat
                </span>
              </div>
            </>
          ) : (
            <>
              <h3>Besökta tunnlar</h3>
              <p>
                {view.depth === null
                  ? "Tidigare besökta delar av grottan."
                  : `Djup: ${view.depth} m under marken.`}
              </p>
              <p>
                Kartan visar enbart dina egna besökta spår nära den här nivån. Okända gångar och
                fynd visas inte.
              </p>
              {view.caveVisits.length === 0 && <p>Inga tunnlar utforskade på den här nivån.</p>}
            </>
          )}
          {view.truncated && <small>Kartminnet visar de senaste utforskade områdena.</small>}
          <small>En markering är vägledning. Den flyttar inte din figur.</small>
        </aside>
      </div>
    </section>
  );
}
/** Content within the GameShell's single GameModal(owner='map', motif='hedgehog').
 * The shell owns Escape, focus trapping and restore. */
export function WorldMapPanel(props: WorldMapPanelProps) {
  return <MapPanelContent key={props.view.worldKey} {...props} />;
}
