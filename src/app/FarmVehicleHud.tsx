import { FarmActivityControls } from "../ui/farmActivity/FarmActivityControls";
import type { useFarmVehicleController } from "./useFarmVehicleController";
export function FarmVehicleHud({
  controller,
}: {
  controller: ReturnType<typeof useFarmVehicleController>;
}) {
  if (!controller.session.occupied) return null;
  return (
    <FarmActivityControls
      delivery={controller.session.delivery}
      race={controller.session.race}
      checkpointCount={controller.site.raceRoute.checkpoints.length}
      winningRaceMs={controller.session.winningRaceMs}
      input={controller.input}
      message={controller.message}
      speed={controller.session.speed}
      onIntent={controller.intent}
      onExit={controller.exit}
    />
  );
}
