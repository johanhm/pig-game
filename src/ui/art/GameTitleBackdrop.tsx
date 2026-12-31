import { useState } from "react";
import { publicAsset } from "../publicAsset";
/** Original decorative Nordic storybook artwork, not a map or a screenshot of
 * generated terrain. Browser selects the portrait crop on narrow vertical
 * screens; the lightweight vector landscape is a same-origin fallback. */
export function GameTitleBackdrop({ className }: { className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <picture
      className={["game-title-backdrop", className].filter(Boolean).join(" ")}
      aria-hidden="true"
    >
      {!failed ? (
        <source
          media="(max-width: 700px) and (orientation: portrait)"
          srcSet={publicAsset("/ui-art/title-countryside-mobile.webp")}
        />
      ) : null}
      <img
        className="game-title-backdrop__image"
        src={publicAsset(
          failed ? "/ui-art/title-countryside.svg" : "/ui-art/title-countryside.webp",
        )}
        alt=""
        draggable={false}
        onError={() => setFailed(true)}
      />
    </picture>
  );
}
