import { useMemo, useCallback, useState, useEffect } from "react";
import { clockDayPhase, gameDayAt, nextMorning, seasonAt } from "../domain/season";
import { loadWorldClock, saveWorldClock } from "../platform/worldClockPersistence";
function project(identity: string | null, seconds: number) {
  return {
    identity,
    gameDay: gameDayAt(seconds),
    dayPhase: clockDayPhase(seconds),
    season: seasonAt(seconds),
  };
}
/** One clock ref per world. Weather updates the ref each frame, while the app
 * observes only time boundaries and periodic save checkpoints. A world switch
 * projects the new identity synchronously, never another world's care day. */
export function useWorldClock(identity: string | null) {
  const clock = useMemo(() => ({ current: loadWorldClock(identity) }), [identity]);
  const [last, setLast] = useState(() => project(identity, clock.current));
  const view = last.identity === identity ? last : project(identity, clock.current);
  const [storageError, setStorageError] = useState(false);
  const checkpoint = useCallback(
    (seconds: number) => {
      const value = project(identity, seconds);
      setLast((prev) =>
        prev.identity === value.identity &&
        prev.gameDay === value.gameDay &&
        prev.dayPhase === value.dayPhase &&
        prev.season === value.season
          ? prev
          : value,
      );
      if (identity) setStorageError(!saveWorldClock(identity, seconds));
    },
    [identity],
  );
  useEffect(() => {
    if (!identity) return;
    const save = () => {
      saveWorldClock(identity, clock.current);
    };
    const onVisibility = () => {
      if (document.hidden) save();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", save);
    };
  }, [identity, clock]);
  const sleep = useCallback(() => {
    const morning = nextMorning(clock.current);
    if (morning === null) return false;
    clock.current = morning;
    checkpoint(morning);
    return true;
  }, [clock, checkpoint]);
  return { ...view, clock, checkpoint, sleep, storageError };
}
