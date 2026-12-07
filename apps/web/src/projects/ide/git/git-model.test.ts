import type { GitBranches } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  diffTabKey,
  filterBranches,
  groupStatus,
  parseDiffTab,
  splitPath,
  timeAgo,
} from "./git-model.ts";

describe("groupStatus", () => {
  it("splits staged and unstaged sides, keeping untracked and conflicted files in changes", () => {
    const { staged, changes } = groupStatus([
      {
        path: "src/pages/Book.tsx",
        origPath: "src/pages/Reservation.tsx",
        index: "renamed",
        worktree: "modified",
      },
      { path: "notes.md", index: "untracked", worktree: "untracked" },
      { path: "src/api.ts", index: "conflicted", worktree: "conflicted" },
      { path: "README.md", index: "deleted", worktree: "unmodified" },
    ]);
    expect(staged.map((e) => [e.path, e.letter])).toEqual([
      ["src/pages/Book.tsx", "R"],
      ["README.md", "D"],
    ]);
    expect(changes.map((e) => [e.name, e.dir, e.letter, e.staged])).toEqual([
      ["Book.tsx", "src/pages", "M", false],
      ["notes.md", "", "?", false],
      ["api.ts", "src", "U", false],
    ]);
  });
});

describe("splitPath", () => {
  it("leaves the folder empty for a file at the root", () => {
    expect(splitPath("package.json")).toEqual({
      name: "package.json",
      dir: "",
    });
    expect(splitPath("a/b/c.ts")).toEqual({ name: "c.ts", dir: "a/b" });
  });
});

describe("filterBranches", () => {
  const branches: GitBranches["branches"] = [
    {
      name: "main",
      remote: false,
      upstream: "origin/main",
      lastCommitDate: "",
    },
    { name: "feat/carte", remote: false, upstream: null, lastCommitDate: "" },
    { name: "origin/main", remote: true, upstream: null, lastCommitDate: "" },
  ];

  it("filters both groups and offers no creation for an existing name", () => {
    const found = filterBranches(branches, "MAIN");
    expect(found.local.map((b) => b.name)).toEqual(["main"]);
    expect(found.remote.map((b) => b.name)).toEqual(["origin/main"]);
    expect(filterBranches(branches, "main").create).toBeNull();
  });

  it("offers to create a new valid name, never an invalid one", () => {
    expect(filterBranches(branches, "feat/").create).toBeNull();
    expect(filterBranches(branches, " fix/grid ").create).toBe("fix/grid");
    expect(filterBranches(branches, "two words").create).toBeNull();
    expect(filterBranches(branches, "").create).toBeNull();
  });
});

describe("diff tabs", () => {
  it("round-trips a diff key and ignores file paths", () => {
    expect(parseDiffTab(diffTabKey("src/a.ts", true))).toEqual({
      path: "src/a.ts",
      staged: true,
    });
    expect(parseDiffTab("src/a.ts")).toBeNull();
  });
});

describe("timeAgo", () => {
  it("picks the largest unit", () => {
    const now = Date.parse("2026-12-07T12:00:00Z");
    expect(timeAgo("2026-12-07T11:56:00Z", now)).toEqual({
      value: -4,
      unit: "minute",
    });
    expect(timeAgo("2026-12-06T10:00:00+00:00", now)).toEqual({
      value: -1,
      unit: "day",
    });
  });
});
