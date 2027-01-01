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
      <button onClick={() => dispatch({ type: "enter", id: "animal-care", phase: "day" })}>
        Djur dag
      </button>
      <button onClick={() => dispatch({ type: "enter", id: "animal-care", phase: "evening" })}>
        Djur kväll
      </button>
      <button onClick={() => dispatch({ type: "next-care-day", day: 2 })}>Ny morgon</button>
    </>
  );
}
test("the real panel feeds, collects two eggs, gates evening tasks and resets at next day", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Djur dag" }));
  expect(screen.getByRole("button", { name: "Natta djuren" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Mata djuren" }));
  await user.click(screen.getByRole("button", { name: "Plocka ägg" }));
  expect(screen.getByRole("button", { name: "Plocka ägg" })).toBeDisabled();
  expect(screen.getByText("Plockade ägg totalt: 2")).toBeVisible();
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Djur kväll" }));
  await user.click(screen.getByRole("button", { name: "Natta djuren" }));
  expect(screen.getByRole("status")).toHaveTextContent("Alla dagens sysslor är klara!");
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Ny morgon" }));
  await user.click(screen.getByRole("button", { name: "Djur dag" }));
  expect(screen.getByRole("heading", { name: "Dag 2" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Mata djuren" })).toBeEnabled();
  expect(screen.getByText("Plockade ägg totalt: 2")).toBeVisible();
});
