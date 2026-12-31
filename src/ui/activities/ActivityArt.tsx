import { GameIcon } from "../art";
import type { ActivityId } from "../../domain/activities";

/** Original etched wooden toy pieces, decorative only. The board aria-label
 * and actual domain positions remain independent of these motifs. */
export function ToyBoardArt({ kind }: { kind: "ball" | "rock" | "goal" | "empty" }) {
  if (kind === "rock") return <GameIcon name="resource.stone" size={30} />;
  return (
    <svg
      viewBox="0 0 32 32"
      className={`toy-board-symbol toy-board-symbol--${kind}`}
      aria-hidden="true"
      focusable="false"
    >
      {kind === "ball" ? (
        <>
          <circle cx="16" cy="16" r="11.5" fill="#b46f50" stroke="#654436" strokeWidth="1.7" />
          <path
            d="M16 5q-5 5-4 11t8 9M6 17q5-6 10-5t8 6M16 12q5-3 6 1 1 4-4 4-3 0-2-2"
            fill="none"
            stroke="#f7ead0"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <circle cx="11" cy="10" r="2" fill="#e6b38d" />
        </>
      ) : kind === "goal" ? (
        <>
          <path
            d="M16 3 19.8 11.6l9.2 1-7 6.4 1.6 9.5L16 24l-8 4.5L9.6 19 3 12.6l9.2-1Z"
            fill="#e4c57e"
            stroke="#755633"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M13 18q-3-1-2-4 1-3 5-3t5 3q1 3-2 4l-3 3Z" fill="#9e483c" />
          <path d="M16 12v7" stroke="#f7ead0" strokeWidth="1.2" />
        </>
      ) : (
        <circle cx="16" cy="16" r="1.7" fill="currentColor" opacity=".55" />
      )}
    </svg>
  );
}
export function BalanceScaleArt({ left, right }: { left: number; right: number }) {
  const tilt = left === right ? 0 : left > right ? -12 : 12;
  return (
    <svg viewBox="0 0 180 92" className="toy-scale-art" aria-hidden="true" focusable="false">
      <path d="M90 13V78M65 82h50" stroke="#654436" strokeWidth="7" strokeLinecap="round" />
      <circle cx="90" cy="23" r="7" fill="#e4c57e" stroke="#755633" strokeWidth="2" />
      <g
        transform={`rotate(${tilt} 90 23)`}
        stroke="#755633"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M35 23q25-9 55 0 30-9 55 0" fill="none" strokeWidth="5" />
        <path d="M35 23Q25 13 27 5M145 23Q155 13 153 5" fill="none" strokeWidth="3" />
        <path d="M35 24 20 57m15-33 15 33m95-33-15 33m15-33 15 33" strokeWidth="2" fill="none" />
        <path
          d="M13 57q3 21 22 21t22-21ZM123 57q3 21 22 21t22-21Z"
          fill="#b98a42"
          strokeWidth="2"
        />
      </g>
    </svg>
  );
}
export function ToyGateArt({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 190 65" className="toy-gate-art" aria-hidden="true" focusable="false">
      <rect
        x="12"
        y="7"
        width="13"
        height="53"
        rx="3"
        fill="#9e483c"
        stroke="#654436"
        strokeWidth="2"
      />
      <rect
        x="165"
        y="7"
        width="13"
        height="53"
        rx="3"
        fill="#9e483c"
        stroke="#654436"
        strokeWidth="2"
      />
      <g fill="#d5b17b" stroke="#755633" strokeWidth="2" strokeLinejoin="round">
        {open ? (
          <>
            <path d="M25 14 48 4v45L25 57ZM165 14 142 4v45l23 8Z" />
            <path d="M31 17l12-5m-12 29 12-5M159 17l-12-5m12 29-12-5" />
          </>
        ) : (
          <>
            <path d="M25 14h70v43H25ZM95 14h70v43H95Z" />
            <path d="M31 20l58 31m12-31 58 31M31 51l58-31m12 31 58-31" fill="none" />
          </>
        )}
      </g>
      {!open ? (
        <path d="M86 29q9-8 18 0v12H86Z" fill="#b98a42" stroke="#755633" strokeWidth="2" />
      ) : null}
    </svg>
  );
}
/** Everyday visual cue never creates a reward, object or new action. */
export function EverydayArt({ id }: { id: ActivityId }) {
  return (
    <svg viewBox="0 0 36 36" className="toy-everyday-art" aria-hidden="true" focusable="false">
      {id === "fika" ? (
        <>
          <path
            d="M4 23q1-14 14-14t14 14q-1 6-14 6T4 23Z"
            fill="#d3a66e"
            stroke="#755633"
            strokeWidth="1.5"
          />
          <path
            d="M8 21q0-9 12-8 9 2 4 9-5 5-10 0-4-4 3-5"
            fill="none"
            stroke="#9e483c"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M15 5q1-4 3 0m4 0q1-4 3 0" stroke="#b98a42" fill="none" />
        </>
      ) : id === "rest" ? (
        <>
          <path
            d="M6 13q3-5 7-3 2-6 8-2 6-2 8 6 5 4 2 8H5q-2-5 1-9Z"
            fill="#f7ead0"
            stroke="#755633"
            strokeWidth="1.5"
          />
          <path d="M8 24v7m20-7v7M4 22h28v5H4Z" fill="#b98a65" stroke="#755633" strokeWidth="1.5" />
          <path d="M13 15q2-3 4 0m3 0q2-3 4 0" fill="none" stroke="#ba9a67" />
        </>
      ) : (
        <>
          <path d="M4 15h28v14H4ZM9 15V8h18v7" fill="#b98a65" stroke="#755633" strokeWidth="1.5" />
          <path
            d="M11 18q4-6 11-2 3-7 8-4 3 7-6 10-7 7-13 0Z"
            fill="#e4c57e"
            stroke="#755633"
            strokeWidth="1.5"
          />
          <circle cx="27" cy="14" r="1.3" fill="#2d2924" />
        </>
      )}
    </svg>
  );
}
