import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useReducer } from "react";
import { describe, expect, it } from "vitest";
import { getActivityView } from "../../application/activityView";
import { createActivityState, reduceActivity, type ActivityId } from "../../domain/activities";
import { ActivityPanel } from "./ActivityPanel";

function Harness({
  id,
  season,
}: {
  id: ActivityId;
  season?: import("../../domain/season").Season;
}) {
  const [state, dispatch] = useReducer(
    reduceActivity,
    reduceActivity(createActivityState(), { type: "enter", id, season }),
  );
  const view = getActivityView(state);
  return (
    <>
      {view ? <ActivityPanel view={view} onAction={dispatch} /> : <p>Ute på gården igen.</p>}
      <output aria-label="Lösta pussel">{state.progress.completed.length}</output>
    </>
  );
}

describe("activity panel with real domain actions", () => {
  it("solves ball puzzle using actual click and keyboard input, resets and exits with completion retained", async () => {
    const user = userEvent.setup();
    render(<Harness id="toy-ball-target" />);
    await user.click(screen.getByRole("button", { name: "Vänster" }));
    expect(screen.getByRole("img", { name: /Boll på rad 3, kolumn 1/ })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Ned" }));
    screen.getByRole("region", { name: "Rulla bollen" }).focus();
    await user.keyboard(
      "{ArrowRight}{ArrowRight}{ArrowDown}{ArrowRight}{ArrowRight}{ArrowUp}{ArrowUp}",
    );
    expect(screen.getByText("Mitt i prick! Bollen hittade stjärnan.")).toBeVisible();
    expect(screen.getByLabelText("Lösta pussel")).toHaveTextContent("1");
    await user.click(screen.getByRole("button", { name: "Börja om" }));
    expect(screen.getByRole("img", { name: /Boll på rad 3, kolumn 1/ })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getByText("Ute på gården igen.")).toBeVisible();
    expect(screen.getByLabelText("Lösta pussel")).toHaveTextContent("1");
  });

  it("places actual weights and visually demonstrates equality", async () => {
    const user = userEvent.setup();
    render(<Harness id="balance-scale" />);
    await user.click(
      within(screen.getByRole("group", { name: "Vikt 1" })).getByRole("button", {
        name: "Vänster",
      }),
    );
    await user.click(
      within(screen.getByRole("group", { name: "Vikt 2" })).getByRole("button", {
        name: "Vänster",
      }),
    );
    expect(screen.getByText("Vänster: 3")).toBeVisible();
    expect(screen.getByText("Höger: 0")).toBeVisible();
    await user.click(
      within(screen.getByRole("group", { name: "Vikt 3" })).getByRole("button", { name: "Höger" }),
    );
    expect(screen.getByText("Perfekt balans!")).toBeVisible();
    expect(screen.getByLabelText("Lösta pussel")).toHaveTextContent("1");
  });

  it("rotates visible blocks with user input and opens the toy gate only after alignment", async () => {
    const user = userEvent.setup();
    render(<Harness id="toy-gate" />);
    for (const block of [1, 2, 2, 2, 3, 3]) {
      await user.click(screen.getByRole("button", { name: new RegExp(`Vrid kloss ${block}\\.`) }));
    }
    expect(screen.getByLabelText("Öppen grind")).toBeVisible();
    expect(screen.getByText("Klick! Leksaksgrinden är öppen.")).toBeVisible();
  });

  it.each([
    ["fika", "Ta en bulle", "Mums! En ny bulle dyker upp i korgen."],
    ["rest", "Sätt dig", "Plats för två. Så skönt att vila en stund."],
    ["squeaky-drawer", "Öppna lådan", "KVACK! En liten gummianka tittar fram."],
  ] as const)("performs %s without granting puzzle progress", async (id, name, feedback) => {
    const user = userEvent.setup();
    render(<Harness id={id} />);
    await user.click(screen.getByRole("button", { name }));
    expect(screen.getByText(feedback)).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Tillbaka till gården" }));
    expect(screen.getByText("Ute på gården igen.")).toBeVisible();
    expect(screen.getByLabelText("Lösta pussel")).toHaveTextContent("0");
  });
});

test("garden cells work with native click and keyboard and announce real completion", async () => {
  const user = userEvent.setup();
  render(<Harness id="seasonal-garden" />);
  const orchard = screen.getByRole("region", { name: "Fruktträd, bär och grönsaker" });
  const apple = within(orchard).getByRole("button", { name: /Äppelträd Beskär/ });
  apple.focus();
  await user.keyboard("{Enter}");
  expect(within(orchard).getByRole("button", { name: /Äppelträd Täck jorden/ })).toBeEnabled();
  for (const button of within(orchard).getAllByRole("button")) {
    while (!(button as HTMLButtonElement).disabled) await user.click(button);
  }
  expect(within(orchard).getByRole("status")).toHaveTextContent("Trädgården är redo för sommaren!");
  expect(screen.getByLabelText("Lösta pussel")).toHaveTextContent("0");
});

test("garden harvest uses Swedish singular for one basket", async () => {
  const user = userEvent.setup();
  render(<Harness id="seasonal-garden" season="summer" />);
  await user.click(screen.getByRole("button", { name: /Körsbärsträd Vattna/ }));
  await user.click(screen.getByRole("button", { name: /Körsbärsträd Skörda/ }));
  expect(screen.getByRole("button", { name: /Körsbärsträd.*1 korg$/ })).toBeDisabled();
  expect(screen.queryByText("1 korgar")).not.toBeInTheDocument();
});
