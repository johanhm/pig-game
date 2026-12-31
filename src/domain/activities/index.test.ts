import { describe, expect, it } from "vitest";
import {
  createActivityState,
  decodeActivityProgress,
  reduceActivity,
  type ActivityAction,
  type ActivityId,
  type ActivityState,
  type Direction,
} from ".";

function enter(id: ActivityId): ActivityState {
  return reduceActivity(createActivityState(), { type: "enter", id });
}

function roll(state: ActivityState, ...directions: Direction[]): ActivityState {
  return directions.reduce(
    (current, direction) =>
      reduceActivity(current, { type: "roll", id: "toy-ball-target", direction }),
    state,
  );
}

describe("optional activities", () => {
  it("uses deterministic bounded movement, blocks rocks and edges, and completes only at the goal", () => {
    const start = enter("toy-ball-target");
    expect(roll(start, "left")).toBe(start);
    const beforeRock = roll(start, "right");
    expect(roll(beforeRock, "right")).toBe(beforeRock);
    expect(beforeRock.progress.completed).toEqual([]);
    const route: Direction[] = ["down", "right", "right", "down", "right", "right", "up", "up"];
    const full = roll(start, ...route);
    expect(full).toEqual(roll(start, ...route));
    expect(full.active).toMatchObject({ ball: { x: 4, y: 2 }, won: true });
    expect(full.progress.completed).toEqual(["toy-ball-target"]);
    expect(roll(full, "left")).toBe(full);
    expect(start.active).toMatchObject({ ball: { x: 0, y: 2 }, won: false });
  });

  it("balances all three weights, not the empty or incomplete scale", () => {
    let state = enter("balance-scale");
    expect(state.progress.completed).toEqual([]);
    state = reduceActivity(state, {
      type: "place-weight",
      id: "balance-scale",
      weight: 1,
      position: "left",
    });
    state = reduceActivity(state, {
      type: "place-weight",
      id: "balance-scale",
      weight: 2,
      position: "left",
    });
    expect(state.active).toMatchObject({ won: false });
    state = reduceActivity(state, {
      type: "place-weight",
      id: "balance-scale",
      weight: 3,
      position: "right",
    });
    expect(state.active).toMatchObject({ won: true });
    expect(state.progress.completed).toEqual(["balance-scale"]);
  });

  it("rotates three distinct blocks; only the full visible pattern opens the toy gate", () => {
    let state = enter("toy-gate");
    const sequence: ActivityAction[] = [
      { type: "rotate", id: "toy-gate", block: 0 },
      { type: "rotate", id: "toy-gate", block: 1 },
      { type: "rotate", id: "toy-gate", block: 1 },
      { type: "rotate", id: "toy-gate", block: 1 },
      { type: "rotate", id: "toy-gate", block: 2 },
      { type: "rotate", id: "toy-gate", block: 2 },
    ];
    for (const action of sequence.slice(0, -1)) state = reduceActivity(state, action);
    expect(state.progress.completed).toEqual([]);
    state = reduceActivity(state, sequence[5]);
    expect(state.active).toMatchObject({ turns: [1, 3, 2], won: true });
    expect(state.progress.completed).toEqual(["toy-gate"]);
  });

  it("reset, replay, reload and leave preserve completion without duplicating receipts", () => {
    const route: Direction[] = ["down", "right", "right", "down", "right", "right", "up", "up"];
    const won = roll(enter("toy-ball-target"), ...route);
    const reset = reduceActivity(won, { type: "reset", id: "toy-ball-target" });
    expect(reset.active).toMatchObject({ won: false });
    expect(reset.progress).toBe(won.progress);
    const replay = roll(reset, ...route);
    expect(replay.progress).toBe(won.progress);
    expect(reduceActivity(replay, { type: "leave", id: "toy-ball-target" })).toEqual({
      active: null,
      progress: won.progress,
    });
    const decoded = decodeActivityProgress(JSON.parse(JSON.stringify(won.progress)));
    expect(decoded).toEqual(won.progress);
    if (!decoded) throw new Error("Missing progress");
    expect(createActivityState(decoded)).toEqual({ active: null, progress: won.progress });
    expect(decodeActivityProgress({ schemaVersion: 2, completed: [] })).toBeNull();
    expect(
      decodeActivityProgress({ schemaVersion: 1, completed: ["toy-gate", "toy-gate"] }),
    ).toBeNull();
    expect(decodeActivityProgress({ schemaVersion: 1, completed: ["fake"] })).toBeNull();
  });

  it("everyday actions toggle locally; stale commands and occupied entry cannot change an active toy", () => {
    let state = enter("fika");
    expect(reduceActivity(state, { type: "enter", id: "toy-gate" })).toBe(state);
    expect(reduceActivity(state, { type: "rotate", id: "toy-gate", block: 0 })).toBe(state);
    expect(reduceActivity(state, { type: "reset", id: "rest" })).toBe(state);
    state = reduceActivity(state, { type: "perform", id: "fika" });
    expect(state.active).toMatchObject({ performed: true });
    state = reduceActivity(state, { type: "perform", id: "fika" });
    expect(state.active).toMatchObject({ performed: false });
    state = reduceActivity(state, { type: "leave", id: "fika" });
    expect(state.progress.completed).toEqual([]);
  });
});
