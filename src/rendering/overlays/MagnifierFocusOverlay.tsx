import type { WorldInteractable } from "../../domain/model";
import { ScreenSpaceHtml } from "./ScreenSpaceHtml";

export function MagnifierFocusOverlay({ focusTrack }: { focusTrack: WorldInteractable | null }) {
  const mode =
    focusTrack?.interactionType === "track"
      ? focusTrack.trackType === "snout"
        ? "snout"
        : "hoof"
      : "search";
  const caption =
    mode === "hoof"
      ? "Klovspar i fokus"
      : mode === "snout"
        ? "Trynmarke i fokus"
        : "Ga mot ett blinkande kryss";

  return (
    <ScreenSpaceHtml>
      <div className={`magnifier-overlay ${focusTrack ? "has-focus" : "is-searching"}`}>
        {focusTrack ? (
          <div className="magnifier-lens-shell is-centered">
            <div className={`magnifier-lens magnifier-lens-${mode}`}>
              <div className="magnifier-lens-glare" />
              <div className="magnifier-lens-grain" />
              {mode === "hoof" ? (
                <div className="magnifier-track magnifier-track-hoof">
                  {["is-first", "is-second", "is-third"].map((className) => (
                    <div key={className} className={`hoof-cluster ${className}`}>
                      <span className="hoof-half hoof-half-left" />
                      <span className="hoof-half hoof-half-right" />
                    </div>
                  ))}
                </div>
              ) : null}
              {mode === "snout" ? (
                <div className="magnifier-track magnifier-track-snout">
                  <div className="snout-mark">
                    <span className="snout-ring" />
                    <span className="nostril nostril-left" />
                    <span className="nostril nostril-right" />
                  </div>
                  <div className="snout-smudge snout-smudge-a" />
                  <div className="snout-smudge snout-smudge-b" />
                </div>
              ) : null}
              <div className="magnifier-caption">{caption}</div>
            </div>
            <div className="magnifier-handle" />
          </div>
        ) : (
          <div className="magnifier-guide-badge">
            Blinkande kryss visar spar. Ga nara ett kryss och tryck Enter.
          </div>
        )}
      </div>
    </ScreenSpaceHtml>
  );
}
