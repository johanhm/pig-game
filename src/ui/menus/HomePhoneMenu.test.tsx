import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HomePhoneMenu } from "./HomePhoneMenu";

it("has a repeatable fictional call with season-appropriate replies and a hang-up action", async () => {
  const user = userEvent.setup(),
    onHangUp = vi.fn();
  render(<HomePhoneMenu season="winter" onHangUp={onHangUp} />);
  expect(screen.getByRole("dialog", { name: "Ring mamma och pappa" })).toBeVisible();
  expect(screen.getByText("☏ Samtal i spelvärlden")).toBeVisible();
  expect(screen.getByText("Mamma:")).toBeVisible();
  expect(screen.getByText("Pappa:")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Prata om årstiden" }));
  expect(screen.getByText(/Håll dig varm/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Berätta om gården" }));
  expect(screen.getByText(/djuren och odlingarna/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Prata om dagen" }));
  expect(screen.getByText(/Vad mysigt att du ringde/)).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Lägg på" }));
  expect(onHangUp).toHaveBeenCalledOnce();
});
