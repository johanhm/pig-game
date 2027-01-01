import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PetCompanionMenu } from "./PetCompanionMenu";

it("chooses a named cat locally and allows an existing companion to stay home", async () => {
  const user = userEvent.setup(),
    onChange = vi.fn(),
    onBack = vi.fn();
  const { rerender } = render(<PetCompanionMenu onChange={onChange} onBack={onBack} />);
  expect(screen.getByRole("button", { name: "Ta med min följeslagare" })).toBeDisabled();
  await user.click(screen.getByRole("radio", { name: "Katt" }));
  await user.type(screen.getByLabelText("Namn"), "Maja");
  await user.click(screen.getByRole("button", { name: "Ta med min följeslagare" }));
  expect(onChange).toHaveBeenLastCalledWith({ species: "cat", name: "Maja" });
  expect(onBack).toHaveBeenCalled();
  rerender(
    <PetCompanionMenu pet={{ species: "cat", name: "Maja" }} onChange={onChange} onBack={onBack} />,
  );
  await user.click(screen.getByRole("button", { name: "Låt följeslagaren stanna hemma" }));
  expect(onChange).toHaveBeenLastCalledWith(undefined);
});
