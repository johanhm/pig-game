import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { createDelivery } from "../../domain/farmActivity/tow";
import {
  FarmActivityControls,
  useFarmDrivingInput,
  type FarmActivityIntent,
} from "./FarmActivityControls";
const delivery = createDelivery({ position: { x: 0, y: 0, z: -4.49 }, yaw: 0 })!;
function Controls({ onIntent }: { onIntent: (action: FarmActivityIntent) => void }) {
  const input = useFarmDrivingInput();
  return (
    <FarmActivityControls
      delivery={delivery}
      race={null}
      checkpointCount={3}
      input={input}
      onIntent={onIntent}
    />
  );
}
it("emits optional interaction commands but disables impossible cargo actions", () => {
  const onIntent = vi.fn();
  render(<Controls onIntent={onIntent} />);
  expect(screen.getByRole("button", { name: "Lasta hö" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Lämna hö" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Koppla släp" }));
  expect(onIntent).toHaveBeenCalledWith("attach");
  fireEvent.click(screen.getByRole("button", { name: "Starta tidtagning" }));
  expect(onIntent).toHaveBeenCalledWith("start-race");
  expect(screen.getByRole("button", { name: "Framåt" })).toBeVisible();
});
