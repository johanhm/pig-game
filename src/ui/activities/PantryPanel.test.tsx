import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useReducer } from "react";
import { getActivityView } from "../../application/activityView";
import { createActivityState, reduceActivity } from "../../domain/activities";
import { ActivityPanel } from "./ActivityPanel";
function Harness() {
  const [state, dispatch] = useReducer(reduceActivity, undefined, () => createActivityState());
  const view = getActivityView(state);
  return view ? (
    <ActivityPanel view={view} onAction={dispatch} />
  ) : (
    <>
      <button onClick={() => dispatch({ type: "enter", id: "seasonal-garden", season: "autumn" })}>
        Höstskörd
      </button>
      <button onClick={() => dispatch({ type: "enter", id: "preserve-kitchen" })}>Köket</button>
      <button onClick={() => dispatch({ type: "enter", id: "root-cellar" })}>Källaren</button>
    </>
  );
}
it("lets a player pick apples, make juice, store it and retrieve it from the real cellar inventory", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Höstskörd" }));
  await user.click(screen.getByRole("button", { name: /Äppelträd Skörda/ }));
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Köket" }));
  expect(screen.getByRole("button", { name: "Gör jordgubbssylt" })).toBeDisabled();
  expect(screen.getByText("1 korg äpplen · 1 korg tillgänglig")).toBeVisible();
  expect(screen.getByText("1 korg jordgubbar · 0 korgar tillgängliga")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Gör äppeljuice" }));
  expect(screen.getByRole("button", { name: "Gör äppeljuice" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("Färdiga burkar och flaskor: 1");
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Källaren" }));
  await user.click(screen.getByRole("button", { name: "Lagra äppeljuice" }));
  expect(screen.getByRole("button", { name: "Lagra äppeljuice" })).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("burkar och flaskor 1");
  await user.click(screen.getByRole("button", { name: "Hämta äppeljuice" }));
  expect(screen.getByRole("button", { name: "Hämta äppeljuice" })).toBeDisabled();
});
