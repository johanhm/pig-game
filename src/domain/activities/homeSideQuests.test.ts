import { expect, test } from "vitest";
import {
  createActivityState,
  decodeActivityProgress,
  reduceActivity,
  type ActivityAction,
} from "./index";
import { loadActivityProgress, saveActivityProgress } from "../../platform/activityPersistence";

function controller() {
  let state = createActivityState();
  const act = (action: ActivityAction) => {
    state = reduceActivity(state, action);
    return state;
  };
  return {
    act,
    get state() {
      return state;
    },
  };
}
test("Johan prepares a fictional ring and bouquet at home, travels to tulip garden, and chooses an unpressured answer", () => {
  const game = controller();
  game.act({ type: "enter", id: "home-side-quests", proposalRole: "johan", proposalHere: "home" });
  game.act({ type: "choose-side-quest", id: "home-side-quests", quest: "home-proposal" });
  game.act({
    type: "proposal",
    id: "home-proposal",
    action: { kind: "choose-location", location: "tulip" },
  });
  game.act({ type: "proposal", id: "home-proposal", action: { kind: "prepare", item: "flowers" } });
  game.act({ type: "proposal", id: "home-proposal", action: { kind: "prepare", item: "ring" } });
  const prepared = game.state;
  expect(game.act({ type: "proposal", id: "home-proposal", action: { kind: "ask" } })).toBe(
    prepared,
  );
  game.act({ type: "leave", id: "home-proposal" });
  game.act({ type: "enter", id: "home-proposal", proposalRole: "johan", proposalHere: "tulip" });
  game.act({ type: "proposal", id: "home-proposal", action: { kind: "ask" } });
  game.act({
    type: "proposal",
    id: "home-proposal",
    action: { kind: "answer", answer: "not-now" },
  });
  const answered = game.state;
  expect(
    game.act({ type: "proposal", id: "home-proposal", action: { kind: "answer", answer: "yes" } }),
  ).toBe(answered);
  expect(answered.progress.completed).toEqual([]);
  expect(answered.progress.proposal?.answer).toBe("not-now");
  expect(saveActivityProgress("proposal-story", answered.progress)).toBe(true);
  expect(loadActivityProgress("proposal-story")).toEqual(answered.progress);
  expect(loadActivityProgress("different-story").proposal).toBeUndefined();
});
test("Jennie prepares an independent apple juice and pie basket at the real kitchen and can invite Johan to the orchard", () => {
  const game = controller();
  game.act({ type: "enter", id: "home-side-quests", proposalRole: "jennie", proposalHere: "home" });
  game.act({ type: "choose-side-quest", id: "home-side-quests", quest: "home-picnic" });
  const before = game.state;
  expect(
    game.act({ type: "picnic", id: "home-picnic", action: { kind: "prepare", item: "juice" } }),
  ).toBe(before);
  game.act({ type: "leave", id: "home-picnic" });
  game.act({
    type: "enter",
    id: "home-picnic",
    proposalRole: "jennie",
    proposalHere: "home",
    atKitchen: true,
  });
  game.act({
    type: "picnic",
    id: "home-picnic",
    action: { kind: "choose-location", location: "home" },
  });
  game.act({ type: "picnic", id: "home-picnic", action: { kind: "prepare", item: "juice" } });
  game.act({ type: "picnic", id: "home-picnic", action: { kind: "prepare", item: "pie" } });
  const baked = game.state;
  expect(game.act({ type: "picnic", id: "home-picnic", action: { kind: "invite" } })).toBe(baked);
  game.act({ type: "leave", id: "home-picnic" });
  game.act({
    type: "enter",
    id: "home-picnic",
    proposalRole: "jennie",
    proposalHere: "home",
    atOrchard: true,
  });
  game.act({ type: "picnic", id: "home-picnic", action: { kind: "invite" } });
  game.act({ type: "picnic", id: "home-picnic", action: { kind: "answer", answer: "join" } });
  expect(game.state.progress.picnic).toMatchObject({ juice: true, pie: true, answer: "join" });
  expect(game.state.progress.proposal).toBeUndefined();
  expect(game.state.progress.pantry).toBeUndefined();
  expect(saveActivityProgress("picnic-story", game.state.progress)).toBe(true);
  expect(loadActivityProgress("picnic-story").picnic).toEqual(game.state.progress.picnic);
});
test("shared tree steps are ordered, orchard-only, persistent and idempotent", () => {
  const game = controller();
  game.act({
    type: "enter",
    id: "shared-apple-tree",
    proposalRole: "jennie",
    proposalHere: "home",
  });
  const wrongPlace = game.state;
  expect(game.act({ type: "shared-tree", id: "shared-apple-tree", action: "dig" })).toBe(
    wrongPlace,
  );
  game.act({ type: "leave", id: "shared-apple-tree" });
  game.act({
    type: "enter",
    id: "shared-apple-tree",
    proposalRole: "jennie",
    proposalHere: "home",
    atOrchard: true,
  });
  const start = game.state;
  expect(game.act({ type: "shared-tree", id: "shared-apple-tree", action: "water" })).toBe(start);
  for (const action of ["dig", "plant", "water"] as const)
    game.act({ type: "shared-tree", id: "shared-apple-tree", action });
  const planted = game.state;
  expect(planted.progress.sharedTree).toEqual({ stage: 3 });
  expect(game.act({ type: "shared-tree", id: "shared-apple-tree", action: "water" })).toBe(planted);
  expect(saveActivityProgress("tree-story", planted.progress)).toBe(true);
  expect(loadActivityProgress("tree-story")).toEqual(planted.progress);
  expect(
    decodeActivityProgress({ schemaVersion: 1, completed: [], sharedTree: { stage: 99 } }),
  ).toEqual({ schemaVersion: 1, completed: [] });
});
test("invalid roles, early answers, and invalid saved quest fields cannot create progress", () => {
  const game = controller(),
    start = game.state;
  expect(game.act({ type: "enter", id: "home-side-quests" })).toBe(start);
  expect(
    game.act({ type: "enter", id: "home-picnic", proposalRole: "johan", proposalHere: "home" }),
  ).toBe(start);
  game.act({
    type: "enter",
    id: "home-proposal",
    proposalRole: "jennie",
    proposalHere: "home",
    atOrchard: true,
  });
  const open = game.state;
  expect(
    game.act({ type: "proposal", id: "home-proposal", action: { kind: "answer", answer: "yes" } }),
  ).toBe(open);
  expect(
    decodeActivityProgress({
      schemaVersion: 1,
      completed: [],
      proposal: {
        role: "johan",
        location: "home",
        flowers: false,
        ring: false,
        walk: false,
        asked: true,
        answer: "yes",
      },
    }),
  ).toEqual({ schemaVersion: 1, completed: [] });
});
