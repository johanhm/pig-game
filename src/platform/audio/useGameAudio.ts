import { useCallback, useEffect, useRef } from "react";
import type { SoundtrackMood, VehicleEngineState } from "../../domain/model";
import type { EffectId } from "./soundBank";
import { AudioController } from "./audioController";

export function useGameAudio(enabled: boolean, soundtrack: SoundtrackMood) {
  const controllerRef = useRef<AudioController | null>(null);
  const settingsRef = useRef({ enabled, soundtrack });
  const getController = useCallback(() => {
    const settings = settingsRef.current;
    controllerRef.current ??= new AudioController(settings.enabled, settings.soundtrack);
    return controllerRef.current;
  }, []);
  useEffect(() => {
    settingsRef.current = { enabled, soundtrack };
    getController().setSettings(enabled, soundtrack);
  }, [enabled, soundtrack, getController]);
  useEffect(() => {
    const visibilityChanged = () => getController().setHidden(document.hidden);
    visibilityChanged();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      document.removeEventListener("visibilitychange", visibilityChanged);
      controllerRef.current?.dispose();
      controllerRef.current = null;
    };
  }, [getController]);
  return {
    playEffect: useCallback((effect: EffectId) => getController().gesture(effect), [getController]),
    playPassiveEffect: useCallback(
      (effect: EffectId) => getController().passive(effect),
      [getController],
    ),
    signalInteraction: useCallback(() => getController().gesture(), [getController]),
    setEnabledFromGesture: useCallback(
      (enable: boolean) => getController().setEnabledFromGesture(enable),
      [getController],
    ),
    setVehicleEngineState: useCallback(
      (state: VehicleEngineState) => getController().setVehicle(state),
      [getController],
    ),
  };
}
