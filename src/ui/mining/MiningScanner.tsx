import { useId, useState } from "react";
import "./mining.css";

/** Shape-compatible view of the domain's coarse, explicitly uncertain scanner result.
 * Rendering only; no sensing, resource discovery, movement, or universe knowledge here. */
export interface ScannerReadingView {
  readonly origin: readonly [number, number, number];
  readonly radius: number;
  readonly stride: number;
  readonly samples: readonly {
    readonly offset: readonly [number, number, number];
    readonly kind: "cavity" | "gem" | "unknown";
  }[];
}
const labels = { cavity: "Möjligt hålrum", gem: "Glittrande fynd", unknown: "Osäkert" } as const;
export function MiningScanner({
  field,
  onScan,
  disabled = false,
}: {
  field: ScannerReadingView | null;
  onScan: () => void;
  disabled?: boolean;
}) {
  const [slice, setSlice] = useState(0);
  const gridId = useId();
  const offsets = field?.samples.map((s) => s.offset[1]) ?? [];
  const slices = [...new Set([0, ...offsets])].sort((a, b) => a - b);
  const selected = slices.includes(slice) ? slice : 0;
  const samples = field?.samples.filter((sample) => sample.offset[1] === selected) ?? [];
  const radius = field && Number.isFinite(field.radius) ? Math.max(1, field.radius) : 1;
  return (
    <section className="mining-scanner" aria-label="Grottskanner">
      <header>
        <div>
          <span className="miner-scanner-kicker">GROTTMULLVADEN</span>
          <h2>Grottskanner</h2>
        </div>
        <button type="button" onClick={onScan} disabled={disabled}>
          Sök igen
        </button>
      </header>
      <div className="mining-scanner-plot">
        {field ? (
          <svg
            viewBox={`${-radius} ${-radius} ${radius * 2} ${radius * 2}`}
            role="img"
            aria-label="Grovt rutnät över närliggande fynd och möjliga grottor, inte en exakt karta"
          >
            <defs>
              <pattern
                id={gridId}
                width={field.stride}
                height={field.stride}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${field.stride} 0 L 0 0 0 ${field.stride}`}
                  fill="none"
                  stroke="#80c9ac"
                  strokeOpacity=".15"
                  strokeWidth={radius / 100}
                />
              </pattern>
            </defs>
            <rect
              x={-radius}
              y={-radius}
              width={radius * 2}
              height={radius * 2}
              fill={`url(#${gridId})`}
            />
            {[0.33, 0.66, 0.97].map((v) => (
              <circle
                key={v}
                r={radius * v}
                fill="none"
                stroke="#78bfae"
                strokeOpacity=".35"
                strokeWidth={radius / 90}
              />
            ))}
            {samples.map((sample, i) => (
              <g
                key={`${sample.offset.join(":")}-${i}`}
                transform={`translate(${sample.offset[0]} ${-sample.offset[2]})`}
              >
                <title>{labels[sample.kind]}</title>
                {sample.kind === "cavity" ? (
                  <circle
                    r={radius / 16}
                    fill="#82cee8"
                    fillOpacity=".45"
                    stroke="#a9e3f6"
                    strokeWidth={radius / 100}
                  />
                ) : sample.kind === "gem" ? (
                  <path
                    d={`M 0 ${-radius / 14} L ${radius / 18} 0 0 ${radius / 14} ${-radius / 18} 0Z`}
                    fill="#f7cb65"
                    stroke="#fff0c1"
                    strokeWidth={radius / 110}
                  />
                ) : (
                  <circle r={radius / 65} fill="#b7d5c6" fillOpacity=".5" />
                )}
              </g>
            ))}
            <path
              d={`M 0 ${-radius / 17} L ${radius / 24} ${radius / 25} 0 0 ${-radius / 24} ${radius / 25} Z`}
              fill="#ecfff1"
              stroke="#082e35"
              strokeWidth={radius / 100}
            />
            <text y={radius * 0.9} fontSize={radius * 0.08} textAnchor="middle" fill="#d5f3df">
              +Z ↑
            </text>
          </svg>
        ) : (
          <div role="status" className="mining-scan-empty">
            🔎<span>Tryck på Sök igen för att kika i berget.</span>
          </div>
        )}
      </div>
      {field && (
        <label className="mining-slice">
          Skikt{" "}
          <select value={selected} onChange={(event) => setSlice(Number(event.target.value))}>
            {slices.map((value) => (
              <option key={value} value={value}>
                {value === 0
                  ? "I samma höjd"
                  : `${value > 0 ? "Ovanför" : "Nedanför"} (${Math.abs(value)})`}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="mining-scan-legend">
        <span className="scan-cavity">● Möjligt hålrum</span>
        <span className="scan-gem">◆ Fyndsignal</span>
        <span className="scan-unknown">· Osäkert</span>
      </div>
      <p className="mining-scan-note">
        En grov fantasiskanner. Utforska själv för att se vad som döljer sig.
      </p>
    </section>
  );
}
