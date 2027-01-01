import { initialVolvoGearbox, shiftVolvoGear, volvoGearTelemetry } from "./volvoGear";
it("automatically shifts and revs drop when manually shifting up at unchanged speed", () => {
  const first = volvoGearTelemetry(initialVolvoGearbox, 0.13, 1, false);
  const second = volvoGearTelemetry(shiftVolvoGear(first.gearbox, 1), 0.13, 1, false);
  expect(second.gearbox).toEqual({ automatic: false, gear: 2 });
  expect(second.rpm).toBeLessThan(first.rpm);
  expect(volvoGearTelemetry(initialVolvoGearbox, 0.9, 1, false).gearbox.gear).toBe(5);
  expect(volvoGearTelemetry(second.gearbox, 0.89, 0, true).gearbox.gear).toBe(1);
  expect(shiftVolvoGear(second.gearbox, "automatic").automatic).toBe(true);
});

it("bounds heavy truck RPM separately from petrol engines", () => {
  const truck = volvoGearTelemetry(initialVolvoGearbox, 1, 1, false, "diesel-v8");
  const petrol = volvoGearTelemetry(initialVolvoGearbox, 1, 1, false, "v8");
  expect(truck.rpm).toBeLessThanOrEqual(2150);
  expect(petrol.rpm).toBeGreaterThan(truck.rpm);
});
