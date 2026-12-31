import { useId } from "react";
import type { WorldMapView, WorldMapMarker } from "../../domain/world/mapView";
import type { MapPoint } from "../../domain/world/mapDiscovery";
import { MAP_CELL_METRES } from "../../domain/world/mapDiscovery";
import { GameIcon } from "../art";

export type GraphicMapLayer = "surface" | "cave";
interface MapGraphicProps {
  view: WorldMapView;
  center: MapPoint;
  span: number;
  layer: GraphicMapLayer;
  mini?: boolean;
}
function terrainTint(elevation: number) {
  const high = Math.max(0, Math.min(1, (elevation + 6) / 114));
  return `hsl(${81 - high * 17} ${28 - high * 9}% ${67 + high * 10}%)`;
}
function within(p: MapPoint, center: MapPoint, half: number, margin = 0) {
  return Math.abs(p.x - center.x) <= half + margin && Math.abs(p.z - center.z) <= half + margin;
}
function Pawprint({ x, z, size }: MapPoint & { size: number }) {
  return (
    <g transform={`translate(${x} ${z}) scale(${size / 12})`} fill="#80563d" opacity=".85">
      <ellipse cx="-3.3" cy="-2.6" rx="1.45" ry="1.9" transform="rotate(-20 -3.3 -2.6)" />
      <ellipse cx="0" cy="-3.8" rx="1.45" ry="2" />
      <ellipse cx="3.3" cy="-2.6" rx="1.45" ry="1.9" transform="rotate(20 3.3 -2.6)" />
      <path d="M-3.5 2.4 Q-3.5-.5 0-.5 Q3.5-.5 3.5 2.4 Q3.5 4.7 0 3.7 Q-3.5 4.7-3.5 2.4Z" />
    </g>
  );
}
function Marker({
  marker,
  size,
  selected,
  goal,
  mini,
}: {
  marker: WorldMapMarker;
  size: number;
  selected: boolean;
  goal: boolean;
  mini: boolean;
}) {
  const { x, z } = marker.position;
  return (
    <g transform={`translate(${x} ${z})`} color="#3a2a23" opacity={marker.visited ? 1 : 0.9}>
      {(selected || goal) && (
        <g>
          <circle r={size * 0.69} fill="#f3d084" stroke="#67472b" strokeWidth={size * 0.075} />
          <path
            d={`M${-size * 0.2} ${size * 0.73} q${size * 0.2} ${size * 0.28} ${size * 0.4} 0`}
            fill="none"
            stroke="#754c2f"
            strokeWidth={size * 0.05}
          />
        </g>
      )}
      <g transform={`translate(${-size / 2} ${-size / 2})`}>
        <GameIcon name={marker.kind === "hub" ? "hud.map.hub" : "hud.map.farm"} size={size} />
      </g>
      {!mini && (
        <text
          x={0}
          y={size * 0.87}
          fontSize={size * 0.41}
          fontWeight="700"
          textAnchor="middle"
          paintOrder="stroke"
          stroke="#f7ead0"
          strokeWidth={size * 0.13}
          fill="#352b22"
        >
          {marker.label}
        </text>
      )}
    </g>
  );
}
function PlayerArrow({
  position,
  bearing,
  size,
}: {
  position: MapPoint;
  bearing: number | null;
  size: number;
}) {
  const s = size / 24;
  return (
    <g transform={`translate(${position.x} ${position.z}) rotate(${bearing ?? 0}) scale(${s})`}>
      <circle r="11.5" fill="#e9ddbd" opacity=".8" />
      {bearing === null ? (
        <circle r="5" fill="#274737" stroke="#fff5df" strokeWidth="2" />
      ) : (
        <path
          d="M0-12 8.5 9.5 0 5-8.5 9.5Z"
          fill="#284c38"
          stroke="#fff5df"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}
/** North-up SVG generated solely from the public map read model. Unknown
 * ground remains hatched, with no synthetic water, forest or cave outlines. */
export function MapGraphic({ view, center, span, layer, mini = false }: MapGraphicProps) {
  const uid = useId(),
    half = span / 2,
    size = span / (mini ? 13 : 19);
  const x = center.x - half,
    z = center.z - half;
  const showSurface = layer === "surface";
  const displayedMarkers = showSurface
    ? view.markers.filter((m) => within(m.position, center, half, size))
    : [];
  return (
    <svg
      className="pig-map-graphic"
      viewBox={`${x} ${z} ${span} ${span}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id={`${uid}-unknown`} width="5" height="5" patternUnits="userSpaceOnUse">
          <rect width="5" height="5" fill="#59675a" />
          <path d="M-2 2 2-2M0 5 5 0M3 7 7 3" stroke="#6c7967" strokeWidth=".42" />
        </pattern>
        <pattern id={`${uid}-cave`} width="4" height="4" patternUnits="userSpaceOnUse">
          <rect width="4" height="4" fill="#273531" />
          <circle cx="2" cy="2" r=".24" fill="#627067" />
        </pattern>
      </defs>
      <rect
        x={x}
        y={z}
        width={span}
        height={span}
        fill={`url(#${uid}-${showSurface ? "unknown" : "cave"})`}
      />
      {showSurface ? (
        <>
          {view.surfaceCells
            .filter((c) =>
              within(
                { x: c.x * MAP_CELL_METRES + 4, z: c.z * MAP_CELL_METRES + 4 },
                center,
                half,
                6,
              ),
            )
            .map((c) => (
              <rect
                key={`${c.x},${c.z}`}
                x={c.x * MAP_CELL_METRES}
                y={c.z * MAP_CELL_METRES}
                width={MAP_CELL_METRES + 0.035}
                height={MAP_CELL_METRES + 0.035}
                fill={terrainTint(c.elevation)}
                stroke="#7f8e65"
                strokeOpacity=".2"
                strokeWidth=".12"
              />
            ))}
          <g strokeLinecap="round" fill="none">
            {view.roads
              .filter((r) => within(r.from, center, half, 8) || within(r.to, center, half, 8))
              .map((r) => (
                <g key={r.id}>
                  <line
                    x1={r.from.x}
                    y1={r.from.z}
                    x2={r.to.x}
                    y2={r.to.z}
                    stroke="#907153"
                    strokeWidth={1.85}
                  />
                  <line
                    x1={r.from.x}
                    y1={r.from.z}
                    x2={r.to.x}
                    y2={r.to.z}
                    stroke="#dbc296"
                    strokeWidth={1.18}
                  />
                </g>
              ))}
          </g>
          {view.tracks
            .filter((p) => within(p, center, half, 3))
            .map((p, i) => (
              <Pawprint key={`${p.x},${p.z},${i}`} {...p} size={Math.min(2.6, size * 0.42)} />
            ))}
          {displayedMarkers.map((m) => (
            <Marker
              key={m.id}
              marker={m}
              size={size}
              selected={m.id === view.selectedId}
              goal={m.id === view.goalId}
              mini={mini}
            />
          ))}
          <PlayerArrow position={view.position} bearing={view.bearing} size={size} />
        </>
      ) : (
        <>
          {view.caveVisits.map((visit, i) => {
            const p = visit.position,
              prev = visit.previous;
            if (!within(p, center, half, 4)) return null;
            return (
              <g key={`${p.x},${p.y},${p.z},${i}`}>
                {prev && (
                  <line
                    x1={prev.x}
                    y1={prev.z}
                    x2={p.x}
                    y2={p.z}
                    stroke="#c7aa72"
                    strokeWidth=".65"
                    strokeDasharray=".5 .55"
                    strokeLinecap="round"
                  />
                )}
                <circle
                  cx={p.x}
                  cy={p.z}
                  r=".55"
                  fill="#f0d58d"
                  stroke="#443c2e"
                  strokeWidth=".15"
                />
              </g>
            );
          })}
          {view.layer === "cave" && (
            <PlayerArrow position={view.position} bearing={view.bearing} size={size} />
          )}
        </>
      )}
      <rect
        x={x + 0.035}
        y={z + 0.035}
        width={span - 0.07}
        height={span - 0.07}
        fill="none"
        stroke="#9d8051"
        strokeWidth={span * 0.005}
      />
    </svg>
  );
}
