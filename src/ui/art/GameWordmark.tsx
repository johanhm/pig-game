export function GameWordmark({ className }: { className?: string }) {
  return (
    <div className={["game-wordmark", className].filter(Boolean).join(" ")}>
      <svg
        className="game-wordmark__plaque"
        viewBox="0 0 640 180"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M22 28Q10 1 56 13L96 26Q320 0 544 26L584 13Q630 1 618 28L606 53V142Q606 162 584 162H56Q34 162 34 142V53Z"
          fill="#654436"
          stroke="#101F1D"
          strokeWidth="6"
        />
        <path
          d="M40 43 29 18q20 0 42 17M600 43l11-25q-20 0-42 17M48 53Q320 29 592 53V139Q592 149 581 149H59Q48 149 48 139Z"
          fill="#20342E"
          stroke="#B98A42"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <ellipse cx="320" cy="40" rx="25" ry="13" fill="#CD9981" stroke="#755633" strokeWidth="3" />
        <path d="M310 37v6m20-6v6" stroke="#654436" strokeWidth="4" strokeLinecap="round" />
        <path d="M127 132H513" stroke="#9E483C" strokeWidth="4" strokeLinecap="round" />
        <path
          d="M593 89q35-25 34 1-1 16-15 13-9-3-3-10 6-4 9 3"
          fill="none"
          stroke="#E4C57E"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M65 45q1-5 5-4t4 5-4 5-5-6m503 0q1-5 5-4t4 5-4 5-5-6" fill="#E4C57E" />
      </svg>
      <span className="game-wordmark__text">Find the Önki</span>
    </div>
  );
}
