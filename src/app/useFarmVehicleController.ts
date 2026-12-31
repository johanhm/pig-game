import { useMemo, useRef, useState } from "react";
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
import { updateDelivery, type TractorObservation } from "../domain/farmActivity/tow";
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
  initial,
  layout,
  paused = false,
  onBoard,
  onExit,
  onSnapshot,
}: {
  initial?: unknown;
  layout?: GeneratedFarmVehicleLayout;
  paused?: boolean;
  onBoard?: (position: Vector3Like) => void;
  onExit: (position: Vector3Like) => void;
  onSnapshot?: (snapshot: FarmVehicleSession) => void;
}) {
  const site = layout?.site ?? availableFarmVehicleSite;
  const [session, setSession] = useState(
    () => decodeFarmVehicleSession(initial, site) ?? initialFarmVehicleSession(site),
  );
  const [message, setMessage] = useState("");
  const current = useRef(session),
    lastPublish = useRef(0);
  const input = useFarmDrivingInput(session.occupied && !paused);
  const worldData = useMemo(() => buildFarmVehicleWorldData(session, layout), [session, layout]);
  const publish = (next: FarmVehicleSession, immediate: boolean) => {
    current.current = next;
    const now = performance.now();
    if (immediate || now - lastPublish.current >= 120) {
      lastPublish.current = now;
      setSession(next);
      onSnapshot?.(next);
    }
  };
  const board = (position: Vector3Like, canBoard: boolean) => {
    const previous = current.current,
      next = boardFarmVehicle(site, previous, position, canBoard);
    if (next === previous) return false;
    setMessage("");
    publish(next, true);
    onBoard?.(next.tractor.position);
    return true;
  };
  const commitFrame = (frame: FarmFrameSnapshot) => {
    const previous = current.current,
      next = acceptFarmFrame(site, previous, frame);
    if (next !== previous) publish(next, false);
  };
  const intent = (action: FarmActivityIntent) => {
    const previous = current.current;
    if (!previous.occupied) return;
    const vehicle: TractorObservation = {
      id: site.vehicleId,
      pose: previous.tractor,
      speed: previous.speed,
      occupied: true,
    };
    if (action === "start-race") {
      if (previous.race?.phase === "running") return;
      const race = beginTimeTrial(site.raceRoute, vehicle);
      if (!race) {
        setMessage("Kör till den första gula ringen för att starta.");
        return;
      }
      setMessage("");
      publish({ ...previous, race }, true);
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
  const reset = () => {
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
    reset,
  };
}
