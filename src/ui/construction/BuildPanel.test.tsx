import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { getConstructionView } from "../../application/constructionView";
import {
  getBuildPreview,
  planBuild,
  rotateBuildSelection,
  type BuildAccess,
  type BuildSelection,
} from "../../domain/construction";
import type { TerrainSpec } from "../../domain/terrain";
import type { WorldSnapshot } from "../../domain/world/persistence";
import { BuildPanel, type BuildIntent } from "./BuildPanel";

const spec: TerrainSpec = { seed: 1, generatorVersion: 1 };
const world: WorldSnapshot<TerrainSpec, number> = {
  header: {
    schemaVersion: 1,
    worldId: "build-ui-test",
    spec,
    revision: 0,
    terrainRevision: 0,
    sites: [],
  },
  terrain: { revision: 0, chunks: {} },
  objects: [],
  resourceClaims: ["tree.1", "tree.2", "tree.3", "tree.4", "stone.1", "stone.2"],
};
const access: BuildAccess<TerrainSpec> = {
  readCell: (cell) => (cell[1] < 0 ? "solid" : "empty"),
  classifyClaim: (_, id) => (id.startsWith("tree.") ? "wood" : "stone"),
};
function Fixture({
  onIntent,
  pending = false,
}: {
  onIntent: (action: BuildIntent) => void;
  pending?: boolean;
}) {
  const [selection, setSelection] = useState<BuildSelection>({ piece: "wood-block", rotation: 0 });
  const [snapshot, setSnapshot] = useState(world);
  const [shown, setShown] = useState(true);
  const preview = getBuildPreview(snapshot, access, [0, 0, 0], [0, 0, 0], selection);
  return shown ? (
    <BuildPanel
      view={getConstructionView(preview)}
      pending={pending}
      removeTargetId="construction.v1:0:0:0"
      replantTargetId="tree-1"
      onIntent={(action) => {
        onIntent(action);
        if (action.type === "select") setSelection({ ...selection, piece: action.piece });
        else if (action.type === "rotate") setSelection(rotateBuildSelection(selection));
        else if (action.type === "place") {
          const proposal = planBuild(snapshot, access, [0, 0, 0], [0, 0, 0], selection);
          if (proposal.ok)
            setSnapshot({
              ...snapshot,
              header: { ...snapshot.header, revision: snapshot.header.revision + 1 },
              objects: [
                ...snapshot.objects,
                ...proposal.commit.objects.flatMap((mutation) =>
                  mutation.value ? [mutation.value] : [],
                ),
              ],
            });
        } else if (action.type === "cancel") setShown(false);
      }}
    />
  ) : (
    <p>Tillbaka på gården.</p>
  );
}

describe("construction panel", () => {
  it("uses actual selection/rotation/placement clicks, recalculates quantity and disables repeat build", async () => {
    const user = userEvent.setup(),
      onIntent = vi.fn();
    render(<Fixture onIntent={onIntent} />);
    await user.click(screen.getByRole("button", { name: /Lilla kojan/ }));
    expect(screen.getByLabelText("Byggyta 3 gånger 2 rutor, höjd 2")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Vrid 90°" }));
    expect(screen.getByLabelText("Byggyta 2 gånger 3 rutor, höjd 2")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Bygg här" }));
    expect(screen.getByText("Trä 0 · Sten 0")).toBeVisible();
    expect(screen.getByRole("button", { name: "Bygg här" })).toBeDisabled();
    expect(onIntent.mock.calls).toEqual([
      [{ type: "select", piece: "shelter" }],
      [{ type: "rotate" }],
      [{ type: "place" }],
    ]);
    await user.keyboard("{Escape}");
    expect(screen.getByText("Tillbaka på gården.")).toBeVisible();
  });
  it("removal and replant dispatch only typed target identifiers; pending commit blocks mutation controls", async () => {
    const user = userEvent.setup(),
      onIntent = vi.fn();
    const result = render(<Fixture onIntent={onIntent} />);
    await user.click(screen.getByRole("button", { name: "Ta bort bygget" }));
    await user.click(screen.getByRole("button", { name: "Plantera tillbaka trädet" }));
    expect(onIntent.mock.calls).toEqual([
      [{ type: "remove", entityId: "construction.v1:0:0:0" }],
      [{ type: "replant", entityId: "tree-1" }],
    ]);
    result.rerender(<Fixture onIntent={onIntent} pending />);
    expect(screen.getByRole("button", { name: "Bygg här" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ta bort bygget" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Plantera tillbaka trädet" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Bygget sparas");
  });
});
