import { describe, expect, it } from "vitest";
import {
  emptyHistory,
  type HistoryEvent,
  nextHistory,
} from "./design-history.ts";

const run = (...events: HistoryEvent[]) =>
  events.reduce(nextHistory, emptyHistory);

describe("design history", () => {
  it("pushes the version a retouch leaves and empties redo", () => {
    const state = run(
      { kind: "seen", version: 1 },
      { kind: "edited", to: 2 },
      { kind: "edited", to: 3 },
    );
    expect(state).toEqual({ undo: [1, 2], redo: [], current: 3 });
  });

  it("undoes then redoes through new versions", () => {
    const undone = run(
      { kind: "seen", version: 1 },
      { kind: "edited", to: 2 },
      { kind: "undone", to: 3 },
    );
    expect(undone).toEqual({ undo: [], redo: [2], current: 3 });
    expect(nextHistory(undone, { kind: "redone", to: 4 })).toEqual({
      undo: [3],
      redo: [],
      current: 4,
    });
  });

  it("drops redo after a new retouch", () => {
    const state = run(
      { kind: "seen", version: 1 },
      { kind: "edited", to: 2 },
      { kind: "undone", to: 3 },
      { kind: "edited", to: 4 },
    );
    expect(state.redo).toEqual([]);
    expect(state.undo).toEqual([3]);
  });

  it("empties both stacks when a version comes from elsewhere", () => {
    const state = run(
      { kind: "seen", version: 1 },
      { kind: "edited", to: 2 },
      { kind: "seen", version: 2 },
      { kind: "seen", version: 5 },
    );
    expect(state).toEqual({ undo: [], redo: [], current: 5 });
  });
});
