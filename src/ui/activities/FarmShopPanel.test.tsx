import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useReducer } from "react";
import { getActivityView } from "../../application/activityView";
import { createActivityState, reduceActivity } from "../../domain/activities";
import { ActivityPanel } from "./ActivityPanel";
function Harness() {
  const [state, dispatch] = useReducer(reduceActivity, undefined, () => {
    let s = createActivityState();
    s = reduceActivity(s, { type: "enter", id: "animal-care", phase: "morning" });
    s = reduceActivity(s, { type: "care", id: "animal-care", task: "eggs" });
    s = reduceActivity(s, { type: "leave", id: "animal-care" });
    s = reduceActivity(s, { type: "enter", id: "seasonal-garden", season: "autumn" });
    s = reduceActivity(s, { type: "tend", id: "seasonal-garden", plot: 0 });
    s = reduceActivity(s, { type: "leave", id: "seasonal-garden" });
    return reduceActivity(s, { type: "enter", id: "farm-shop" });
  });
  const view = getActivityView(state);
  return view ? <ActivityPanel view={view} onAction={dispatch} /> : null;
}
test("a sale requires explicit confirmation, can be cancelled, and cannot repeat after stock is gone", async () => {
  const user = userEvent.setup();
  render(<Harness />);
  expect(screen.getByRole("status")).toHaveTextContent("Plånbok: 0 mynt");
  const sell = screen.getByRole("button", { name: "Sälj äpplen" });
  await user.click(sell);
  expect(screen.getByRole("group", { name: "Bekräfta försäljning" })).toBeVisible();
  expect(screen.getByRole("status")).toHaveTextContent("0 mynt");
  await user.click(screen.getByRole("button", { name: "Avbryt" }));
  expect(sell).toBeEnabled();
  await user.click(sell);
  await user.click(screen.getByRole("button", { name: "Bekräfta försäljning" }));
  expect(screen.getByRole("status")).toHaveTextContent("3 mynt");
  expect(sell).toBeDisabled();
  const egg = screen.getByRole("button", { name: "Sälj ägg" });
  await user.click(egg);
  await user.click(screen.getByRole("button", { name: "Bekräfta försäljning" }));
  expect(screen.getByRole("status")).toHaveTextContent("5 mynt");
  expect(egg).toBeEnabled();
  await user.click(egg);
  await user.click(screen.getByRole("button", { name: "Bekräfta försäljning" }));
  expect(egg).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent("7 mynt");
});
