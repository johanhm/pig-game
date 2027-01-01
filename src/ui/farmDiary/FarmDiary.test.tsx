import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { test, expect, vi } from "vitest";
import { buildFarmDiaryView } from "../../application/farmDiary";
import { FarmDiary } from "./FarmDiary";

test("mobile-friendly diary section headings, clearly written task status and close control", async () => {
  const back = vi.fn();
  const view = buildFarmDiaryView({ schemaVersion: 1, completed: [] }, "spring", 3);
  render(<FarmDiary view={view} onBack={back} />);
  expect(screen.getByRole("dialog", { name: "Gårdsdagbok" })).toBeVisible();
  expect(screen.getByText("Äppelgläntans gård")).toBeVisible();
  expect(screen.getByText("Dag 3 · Vår")).toBeVisible();
  for (const name of [
    "Djurens sysslor idag",
    "Skördat hittills",
    "Tillagat hittills",
    "Tillgängligt i köket",
    "I jordkällaren just nu",
    "Recept som kan tillagas nu",
  ])
    expect(screen.getByRole("heading", { name })).toBeVisible();
  expect(screen.getByText("Jordkällaren är tom just nu.")).toBeVisible();
  expect(screen.getByText("0 av 9 odlingar klara den här säsongen.")).toBeVisible();
  expect(screen.getByText("Mata djuren")).toBeVisible();
  expect(screen.getAllByText("Kvar")).toHaveLength(2);
  expect(screen.getByText("Till kvällen")).toBeVisible();
  const close = screen.getByRole("button", { name: "Stäng" });
  close.focus();
  await userEvent.keyboard("{Enter}");
  expect(back).toHaveBeenCalledOnce();
});
