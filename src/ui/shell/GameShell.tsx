import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { GameButton, GamePanel, type GamePanelProps } from "../art";
import "./shell.css";

export type OverlayOwner =
  | "none"
  | "pause"
  | "settings"
  | "wardrobe"
  | "farmDiary"
  | "companion"
  | "homePhone"
  | "controls"
  | "saveStatus"
  | "notebook"
  | "map"
  | "inventory"
  | "conversation"
  | "build"
  | "scanner"
  | "puzzle"
  | "reveal"
  | "recovery"
  | "saveError";

export type OverlayIntent = "pause" | "back";
export const overlayOwnsInput = (owner: OverlayOwner) => owner !== "none";
const FullscreenContext = createContext<{
  available: boolean;
  full: boolean;
  error: boolean;
  toggle: () => Promise<void>;
} | null>(null);
export function FullscreenSetting() {
  const value = useContext(FullscreenContext);
  if (!value) return null;
  if (!value.available) return <p>Helskärm stöds inte här. Hela webbläsarvyn används.</p>;
  return (
    <>
      <GameButton
        icon={value.full ? "menu.fullscreen.exit" : "menu.fullscreen.enter"}
        className="pig-button"
        onClick={() => void value.toggle()}
      >
        {value.full ? "Avsluta helskärm" : "Helskärm"}
      </GameButton>
      {value.error && <p role="status">Helskärm inte tillgänglig. Hela webbläsarvyn används.</p>}
    </>
  );
}

function isTextEntry(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    !!target.closest("input,textarea,select,[contenteditable=true]")
  );
}

/** UI ownership is supplied by App, never stored a second time here. */
export function GameShell({
  world,
  hud,
  notices,
  overlay,
  owner,
  onIntent,
  screen,
  largeText = false,
  highContrast = false,
  reducedMotion = false,
  children,
}: {
  world?: ReactNode;
  hud?: ReactNode;
  notices?: ReactNode;
  overlay?: ReactNode;
  owner: OverlayOwner;
  onIntent: (intent: OverlayIntent) => void;
  screen: "title" | "world" | "loading" | "finale";
  largeText?: boolean;
  highContrast?: boolean;
  reducedMotion?: boolean;
  children?: ReactNode;
}) {
  const shell = useRef<HTMLDivElement>(null);
  const background = useRef<HTMLDivElement>(null);
  const hudLayer = useRef<HTMLDivElement>(null);
  const screenLayer = useRef<HTMLDivElement>(null);
  const previousOwner = useRef<OverlayOwner>("none");
  const invokingControl = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (previousOwner.current === "none" && owner !== "none") {
      invokingControl.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    for (const element of [background.current, hudLayer.current, screenLayer.current]) {
      if (element) element.inert = overlayOwnsInput(owner);
    }
    if (previousOwner.current !== "none" && owner === "none") {
      const target = invokingControl.current;
      invokingControl.current = null;
      queueMicrotask(() => {
        if (target?.isConnected && !target.closest("[inert]")) target.focus();
      });
    }
    previousOwner.current = owner;
  }, [owner]);
  const [full, setFull] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    const update = () => {
      const target = document.getElementById("root") ?? shell.current;
      setFull(document.fullscreenElement === target);
      setAvailable(!!target?.requestFullscreen && document.fullscreenEnabled !== false);
    };
    document.addEventListener("fullscreenchange", update);
    update();
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.repeat || (owner === "none" && isTextEntry(event.target)))
        return;
      if (["reveal", "recovery", "saveError"].includes(owner)) return;
      if (owner !== "none" || screen === "world") {
        event.preventDefault();
        event.stopPropagation();
        onIntent(owner === "none" ? "pause" : "back");
      }
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, [owner, screen, onIntent]);
  const toggleFullscreen = async () => {
    setFullscreenError(false);
    try {
      const target = document.getElementById("root") ?? shell.current;
      if (document.fullscreenElement === target) await document.exitFullscreen();
      else if (available && target?.requestFullscreen) await target.requestFullscreen();
      else setFullscreenError(true);
    } catch {
      setFullscreenError(true);
    }
  };
  return (
    <FullscreenContext.Provider
      value={{ available, full, error: fullscreenError, toggle: toggleFullscreen }}
    >
      <div
        ref={shell}
        className="pig-shell"
        data-screen={screen}
        data-overlay={owner}
        data-large-text={largeText}
        data-contrast={highContrast}
        data-reduced-motion={reducedMotion}
        onContextMenu={(event) => {
          if (
            !isTextEntry(event.target) &&
            ((event.nativeEvent as PointerEvent).pointerType === "touch" ||
              window.matchMedia?.("(pointer: coarse)").matches)
          ) {
            event.preventDefault();
          }
        }}
      >
        {world && (
          <div
            ref={background}
            className="pig-world"
            aria-hidden={overlayOwnsInput(owner) || undefined}
          >
            {world}
          </div>
        )}
        {children && (
          <div ref={screenLayer} className="pig-screen">
            {children}
          </div>
        )}
        {hud && (
          <div
            ref={hudLayer}
            className="pig-hud"
            aria-hidden={overlayOwnsInput(owner) || undefined}
          >
            {hud}
          </div>
        )}
        {notices && (
          <div className="pig-notices" role="status" aria-live="polite">
            {notices}
          </div>
        )}
        <div className="pig-system-controls">
          {available && (
            <GameButton
              variant="icon"
              icon={full ? "menu.fullscreen.exit" : "menu.fullscreen.enter"}
              className="pig-icon-button"
              title={full ? "Avsluta helskärm" : "Helskärm"}
              aria-label={full ? "Avsluta helskärm" : "Helskärm"}
              onClick={() => void toggleFullscreen()}
              disabled={owner !== "none"}
            />
          )}
          {(!available || fullscreenError) && (
            <span
              className="pig-fullscreen-fallback"
              data-fullscreen-error={fullscreenError}
              role="status"
            >
              {fullscreenError
                ? "Helskärm inte tillgänglig. Hela webbläsarvyn används."
                : "Webbläsarvy"}
            </span>
          )}
        </div>
        {overlay && owner !== "none" && (
          <div
            className={`pig-overlay ${["reveal", "recovery", "saveError"].includes(owner) ? "pig-overlay--critical" : ""}`}
          >
            {overlay}
          </div>
        )}
      </div>
    </FullscreenContext.Provider>
  );
}

const focusable =
  'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
/** The mounted owner traps focus, and restores the invoking element on exit. */
export function GameModal({
  title,
  children,
  onBack,
  footer,
  wide = false,
  motif = "pig",
  initialFocus,
}: {
  title: string;
  children: ReactNode;
  onBack?: () => void;
  footer?: ReactNode;
  wide?: boolean;
  motif?: GamePanelProps["motif"];
  initialFocus?: RefObject<HTMLElement>;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (initialFocus?.current ?? titleRef.current)?.focus();
    return () => {
      queueMicrotask(() => {
        if (previous?.isConnected && !previous.closest("[inert]")) previous.focus();
      });
    };
  }, [initialFocus]);
  useEffect(() => {
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !panel.current) return;
      const available = Array.from(panel.current.querySelectorAll<HTMLElement>(focusable)).filter(
        (el) => !el.hidden && el.getClientRects().length > 0,
      );
      if (!available.length) {
        e.preventDefault();
        titleRef.current?.focus();
        return;
      }
      const first = available[0],
        last = available[available.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !available.includes(active as HTMLElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !available.includes(active as HTMLElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", trap, true);
    return () => window.removeEventListener("keydown", trap, true);
  }, []);
  return (
    <GamePanel
      variant="modal"
      motif={motif}
      ref={panel}
      className={`pig-modal${wide ? " pig-modal--wide" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="pig-modal-header">
        <h2 ref={titleRef} tabIndex={-1}>
          {title}
        </h2>
        {onBack && (
          <GameButton
            icon="menu.close"
            className="pig-button"
            type="button"
            onClick={onBack}
            aria-label="Stäng"
          >
            Stäng
          </GameButton>
        )}
      </header>
      <div className="pig-modal-body">{children}</div>
      {footer && <footer className="pig-modal-footer">{footer}</footer>}
    </GamePanel>
  );
}
