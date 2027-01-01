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
      <button onClick={() => dispatch({ type: "enter", id: "mushroom-forage", season: "autumn" })}>
        Höstskog
      </button>
      <button onClick={() => dispatch({ type: "enter", id: "preserve-kitchen" })}>Köket</button>
      <button onClick={() => dispatch({ type: "enter", id: "root-cellar" })}>Källaren</button>
    </>
  );
}
test("pick real game mushrooms, process them in the kitchen and store/retrieve exact portions", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Höstskog" }));
  await user.click(screen.getByRole("button", { name: /Spelsvamp 1 Plocka/ }));
  expect(screen.getByRole("button", { name: /Spelsvamp 1.*Plockad/ })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Köket" }));
  await user.click(screen.getByRole("button", { name: "Förväll spelsvamp" }));
  expect(screen.getByRole("button", { name: "Förväll spelsvamp" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
  await user.click(screen.getByRole("button", { name: "Källaren" }));
  await user.click(screen.getByRole("button", { name: "Lagra förvälld spelsvamp" }));
  expect(screen.getByRole("button", { name: "Lagra förvälld spelsvamp" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "Hämta förvälld spelsvamp" }));
  expect(screen.getByRole("button", { name: "Hämta förvälld spelsvamp" })).toBeDisabled();
});
