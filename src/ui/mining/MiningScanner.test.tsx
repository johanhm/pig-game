import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { MiningScanner, type ScannerReadingView } from "./MiningScanner";
it("displays only supplied coarse slice with accessible uncertainty and scanner intent", () => {
  const onScan = vi.fn();
  const view = render(<MiningScanner field={null} onScan={onScan} />);
  expect(screen.getByRole("status")).toHaveTextContent("Tryck på Sök igen");
  fireEvent.click(screen.getByRole("button", { name: "Sök igen" }));
  expect(onScan).toHaveBeenCalledOnce();
  const field: ScannerReadingView = {
    origin: [0, 0, 0],
    radius: 12,
    stride: 3,
    samples: [
      { offset: [-3, 0, 3], kind: "cavity" },
      { offset: [5, 0, -3], kind: "unknown" },
      { offset: [0, -3, 6], kind: "gem" },
    ],
  };
  view.rerender(<MiningScanner field={field} onScan={onScan} />);
  expect(screen.getByRole("img")).toHaveAccessibleName(/Grovt rutnät/);
  const svg = screen.getByRole("img");
  expect(svg.querySelectorAll("title")).toHaveLength(2);
  expect(svg.querySelector("title")?.textContent).toBe("Möjligt hålrum");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "-3" } });
  expect(svg.querySelectorAll("title")).toHaveLength(1);
  expect(svg.querySelector("title")?.textContent).toBe("Glittrande fynd");
  view.rerender(<MiningScanner field={field} onScan={onScan} disabled />);
  expect(screen.getByRole("button", { name: "Sök igen" })).toBeDisabled();
});
