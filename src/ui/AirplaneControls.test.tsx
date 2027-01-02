import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AirplaneControls, useAirplaneInput } from "./AirplaneControls";
import type { AirplaneFlight } from "../domain/airplane/flight";
const flight: AirplaneFlight = {
  position: { x: 1, y: 10, z: 2 },
  yaw: 0,
  pitch: 0,
  bank: 0,
  speed: 0,
  throttle: 0,
  phase: "taxi",
};
function Harness({ ready, onExit }: { ready: boolean; onExit: () => boolean }) {
  return (
    <AirplaneControls
      flight={flight}
      input={useAirplaneInput(true)}
      height={0}
      exitReady={ready}
      onLand={() => {}}
      onExit={onExit}
    />
  );
}
it("keeps the player aboard and shows guidance if the live exit check rejects an enabled button", () => {
  const exit = vi.fn(() => false);
  const { rerender } = render(<Harness ready onExit={exit} />);
  fireEvent.click(screen.getByRole("button", { name: "Stig ur flygplanet" }));
  expect(exit).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Stanna och välj en fri plats att kliva ur.",
  );
  expect(screen.getByRole("region", { name: "Flygplansreglage" })).toBeVisible();
  rerender(<Harness ready={false} onExit={exit} />);
  expect(screen.getByRole("button", { name: "Stig ur flygplanet" })).toBeDisabled();
});
