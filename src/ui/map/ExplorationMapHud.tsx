import type { WorldMapView } from "../../domain/world/mapView";
import { cardinalLabel, normalizeBearing } from "../../domain/world/mapView";
import { MapGraphic } from "./MapGraphic";
import "./world-map.css";

function signedDegrees(value: number): number {
  return ((((value + 180) % 360) + 360) % 360) - 180;
}
function FoxNeedle() {
  return (
    <g transform="translate(160 17)">
      <path d="M-2-9 4 0 1.8 7-1.8 7-4 0Z" fill="#f7ead0" stroke="#75532f" strokeWidth=".8" />
      <path
        d="M-3 5 Q-16 5-17 1 Q-18-4-10-4 Q-6-4-3 0 Q0 3 2 2 L2 7 Q-5 10-10 8 Q-16 7-18 2"
        fill="#c87940"
        stroke="#70452b"
        strokeWidth="1.15"
      />
      <path d="M-17 1 Q-19-2-15-4 L-11-3 Q-15-2-14 3Z" fill="#f7ead0" />
      <path d="M0 2v12" stroke="#e4c57e" strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}
function Compass({ view }: { view: WorldMapView }) {
  const { bearing, goalBearing } = view;
  if (bearing === null) return null;
  const first = Math.floor((bearing - 90) / 15) * 15;
  const ticks = Array.from({ length: 14 }, (_, i) => first + 15 * i).filter(
    (angle) => Math.abs(signedDegrees(angle - bearing)) <= 86,
  );
  const goalDelta = goalBearing === null ? null : signedDegrees(goalBearing - bearing);
  const desc = `Riktning ${view.headingLabel}, ${Math.round(bearing)} grader${goalBearing === null ? "" : `, känd plats åt ${cardinalLabel(goalBearing)}`}`;
  return (
    <div
      className="game-compass pig-compass"
      role="img"
      aria-label={desc}
      data-bearing={Number(bearing.toFixed(2))}
    >
      <svg viewBox="0 0 320 42" aria-hidden="true">
        <path
          d="M19 11 8 7 3 12 11 18 2 24 11 28 20 24M301 11 312 7 317 12 309 18 318 24 309 28 300 24"
          fill="#745132"
          stroke="#d7ae6b"
          strokeWidth="1.1"
        />
        <path
          d="M20 6Q10 6 10 21T20 36H300Q310 36 310 21T300 6Z"
          fill="#20342e"
          stroke="#dab575"
          strokeWidth="1.45"
        />
        <path d="M26 10H294M26 32H294" stroke="#735c3d" strokeWidth=".6" />
        {ticks.map((angle) => {
          const d = signedDegrees(angle - bearing),
            x = 160 + d * 1.52,
            card = normalizeBearing(angle) % 45 === 0;
          return (
            <g key={angle}>
              <path
                d={`M${x} 11v${card ? 6 : 3}`}
                stroke="#d9b876"
                strokeWidth={card ? 1.1 : 0.7}
              />
              {card && Math.abs(d) >= 13 && (
                <text
                  x={x}
                  y={28}
                  textAnchor="middle"
                  fill="#fff5df"
                  fontSize="14"
                  fontFamily="Georgia,serif"
                  fontWeight="700"
                >
                  {cardinalLabel(normalizeBearing(angle))}
                </text>
              )}
            </g>
          );
        })}
        {goalDelta !== null && Math.abs(goalDelta) <= 86 && (
          <g transform={`translate(${160 + goalDelta * 1.52} 9)`}>
            <path d="M0-5 4 0 0 5-4 0Z" stroke="#f2d189" fill="#5a4730" strokeWidth="1.2" />
            <circle r="1.4" fill="#f7ead0" />
          </g>
        )}
        <FoxNeedle />
      </svg>
      <span className="pig-compass-heading" aria-hidden="true">
        {view.headingLabel} · {Math.round(bearing)}°
      </span>
    </div>
  );
}
function HedgehogRing() {
  return (
    <svg className="pig-minimap-ring" viewBox="0 0 180 180" aria-hidden="true">
      <g fill="#674535" stroke="#d0a76c" strokeWidth="1.35" strokeLinejoin="round">
        {Array.from({ length: 27 }, (_, i) => (
          <path
            key={i}
            d="M81 23Q83 10 94 3Q93 16 103 25L97 36 84 34Z"
            transform={`rotate(${(i * 360) / 27} 90 90)`}
          />
        ))}
      </g>
      <circle cx="90" cy="90" r="73.5" fill="#644433" stroke="#b89051" strokeWidth="2.2" />
      <circle cx="90" cy="90" r="68.5" fill="#b68e4e" stroke="#efcc86" strokeWidth="1.4" />
      <circle cx="90" cy="90" r="65.5" fill="#5a4a30" />
      <circle cx="90" cy="16.5" r="2.4" fill="#e8c67d" stroke="#665032" strokeWidth=".8" />
      <circle cx="90" cy="163.5" r="2.4" fill="#e8c67d" stroke="#665032" strokeWidth=".8" />
    </svg>
  );
}
export interface ExplorationMapHudProps {
  readonly view: WorldMapView | null;
  readonly visible?: boolean;
  readonly onOpenMap?: () => void;
}
/** Only the actual minimap button receives input. Empty HUD layers pass
 * pointers to the world (including when the optional map is hidden). */
export function ExplorationMapHud({ view, visible = true, onOpenMap }: ExplorationMapHudProps) {
  if (!view) return null;
  const cave = view.layer === "cave";
  return (
    <div className="pig-map-hud">
      <Compass view={view} />
      {visible && onOpenMap && (
        <button type="button" className="pig-minimap" aria-label="Öppna karta" onClick={onOpenMap}>
          <HedgehogRing />
          <span className="pig-minimap-disc">
            <MapGraphic
              view={view}
              center={view.position}
              span={cave ? 38 : 96}
              layer={cave ? "cave" : "surface"}
              mini
            />
            <span className="pig-minimap-north">N</span>
          </span>
          <span className="pig-minimap-label">
            {cave && view.depth !== null ? `${view.depth} m` : "Karta"}
          </span>
        </button>
      )}
    </div>
  );
}
