import { canDoFarmChores } from "../domain/farmRoles";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Vector3Like } from "../domain/model";
import {
  acceptFarmFrame,
  boardFarmVehicle,
  decodeFarmVehicleSession,
  exitFarmVehicle,
  farmFrameFits,
  initialFarmVehicleSession,
  type FarmFrameSnapshot,
  type FarmVehicleSession,
} from "../domain/farmActivity/worldSession";
import {
  FARM_STOP_SPEED,
  updateDelivery,
  type TractorObservation,
} from "../domain/farmActivity/tow";
import { beginTimeTrial } from "../domain/farmActivity/timeTrial";
import {
  availableFarmVehicleSite,
  type GeneratedFarmVehicleLayout,
  buildFarmVehicleWorldData,
} from "../application/farmVehicleWorld";
import {
  useFarmDrivingInput,
  type FarmActivityIntent,
} from "../ui/farmActivity/FarmActivityControls";

/** App-owned optional activity controller, independent of detective/car state. */
export function useFarmVehicleController({
  characterId,
  initial,
  layout,
  paused = false,
  onBoard,
  onExit,
  onSnapshot,
}: {
  characterId: unknown;
  initial?: unknown;
  layout?: GeneratedFarmVehicleLayout;
  paused?: boolean;
  onBoard?: (position: Vector3Like) => void;
  onExit: (position: Vector3Like) => void;
  onSnapshot?: (snapshot: FarmVehicleSession) => void;
}) {
  const farmRole = canDoFarmChores(characterId);
  const farmRoleRef = useRef(farmRole);
  useLayoutEffect(() => {
    farmRoleRef.current = farmRole;
  }, [farmRole]);
  const site = layout?.site ?? availableFarmVehicleSite;
  const [session, setSession] = useState(
    () => decodeFarmVehicleSession(initial, site) ?? initialFarmVehicleSession(site),
  );
  const [message, setMessage] = useState("");
  const current = useRef(session),
    published = useRef(session),
    lastPublish = useRef(0);
  const input = useFarmDrivingInput(farmRole && session.occupied && !paused);
  const worldData = useMemo(() => {
    const data = buildFarmVehicleWorldData(session, layout);
    return farmRole ? data : { ...data, interactions: [], bindings: [] };
  }, [session, layout, farmRole]);
  const publish = (next: FarmVehicleSession, immediate: boolean) => {
    current.current = next;
    const now = performance.now();
    if (immediate || now - lastPublish.current >= 120) {
      lastPublish.current = now;
      published.current = next;
      setSession(next);
      onSnapshot?.(next);
    }
  };
  const board = (position: Vector3Like, canBoard: boolean) => {
    if (!farmRoleRef.current) return false;
    const previous = current.current,
      next = boardFarmVehicle(site, previous, position, canBoard);
    if (next === previous) return false;
    setMessage("");
    publish(next, true);
    onBoard?.(next.tractor.position);
    return true;
  };
  const commitFrame = (frame: FarmFrameSnapshot) => {
    if (!farmRoleRef.current) return;
    const previous = current.current,
      next = acceptFarmFrame(site, previous, frame);
    // The last physical frame of a braking manoeuvre may fall inside the HUD
    // throttle window. Once stationary, every next frame can be identical to
    // current; flush the accepted but unpublished snapshot anyway, or the HUD
    // and saved tractor position can remain stale indefinitely.
    if (next !== published.current) {
      const wasStopped = Math.abs(published.current.speed) <= FARM_STOP_SPEED;
      const isStopped = Math.abs(next.speed) <= FARM_STOP_SPEED;
      publish(
        next,
        wasStopped !== isStopped || next.winningRaceMs !== published.current.winningRaceMs,
      );
    }
  };
  const intent = (action: FarmActivityIntent) => {
    if (!farmRoleRef.current) return;
    const previous = current.current;
    if (!previous.occupied) return;
    const vehicle: TractorObservation = {
      id: site.vehicleId,
      pose: previous.tractor,
      speed: previous.speed,
      occupied: true,
    };
    if (action === "start-race" || action === "start-neighbor-race") {
      if (previous.race?.phase === "running") return;
      if (action === "start-neighbor-race" && previous.delivery.trailer.attachedTo) {
        setMessage("Koppla loss släpet innan racet.");
        return;
      }
      const race = beginTimeTrial(site.raceRoute, vehicle, action === "start-neighbor-race");
      if (!race) {
        setMessage("Kör till den första gula ringen för att starta.");
        return;
      }
      setMessage("");
      publish({ ...previous, race }, true);
      return;
    }
    if (previous.race?.phase === "running" && previous.race.competition) {
      setMessage("Avsluta varvet innan du kopplar eller lastar släpet.");
      return;
    }
    const delivery = updateDelivery(
      previous.delivery,
      action === "load" || action === "deliver"
        ? { type: action, vehicle, route: site.deliveryRoute }
        : { type: action, vehicle },
    );
    if (delivery === previous.delivery || !farmFrameFits(site, previous.tractor, delivery)) {
      setMessage(
        action === "attach"
          ? "Backa försiktigt mot släpet och stanna."
          : action === "detach"
            ? "Stanna och räta ut släpet först."
            : action === "load"
              ? "Stanna med släpet vid höbalarna."
              : "Stanna med det lastade släpet vid avlastningen.",
      );
      return;
    }
    setMessage("");
    publish({ ...previous, delivery }, true);
  };
  const exit = () => {
    const result = exitFarmVehicle(site, current.current);
    if (!result) {
      setMessage("Stanna på fältet med plats bredvid traktorn.");
      return false;
    }
    setMessage("");
    publish(result.session, true);
    onExit(result.position);
    return true;
  };
  const recover = () => {
    const previous = current.current;
    if (!previous.occupied) return;
    setMessage("");
    publish(
      {
        ...previous,
        occupied: false,
        speed: 0,
        race:
          previous.race?.phase === "running"
            ? { ...previous.race, phase: "cancelled" }
            : previous.race,
      },
      true,
    );
  };
  const reset = () => {
    if (!farmRoleRef.current) return;
    setMessage("");
    publish(initialFarmVehicleSession(site), true);
  };
  return {
    site,
    session,
    readSession: () => current.current,
    worldData,
    input,
    message,
    board,
    commitFrame,
    intent,
    exit,
    recover,
    reset,
  };
}
