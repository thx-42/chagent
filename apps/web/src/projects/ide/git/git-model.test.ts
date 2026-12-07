import type { GitBranches } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  allChecked,
  changeList,
  diffStaged,
  diffTabKey,
  filterBranches,
  neighbour,
  parseDiffTab,
  splitPath,
  stagedCount,
  timeAgo,
} from "./git-model.ts";

describe("changeList", () => {
  const entries = changeList([
    {
      path: "src/pages/Book.tsx",
      origPath: "src/pages/Reservation.tsx",
      index: "renamed",
      worktree: "modified",
    },
    { path: "notes.md", index: "untracked", worktree: "untracked" },
    { path: "src/api.ts", index: "conflicted", worktree: "conflicted" },
    { path: "README.md", index: "deleted", worktree: "unmodified" },
    { path: "dist/a.js", index: "ignored", worktree: "ignored" },
  ]);

  it("lists each file once, checked when fully staged and mixed when half", () => {
    expect(entries.map((e) => [e.name, e.dir, e.letter, e.checked])).toEqual([
      ["Book.tsx", "src/pages", "M", "mixed"],
      ["notes.md", "", "?", false],
      ["api.ts", "src", "U", false],
      ["README.md", "", "D", true],
    ]);
  });

  it("counts what a commit takes and sums the boxes up", () => {
    expect(stagedCount(entries)).toBe(2);
    expect(allChecked(entries)).toBe("mixed");
    expect(allChecked(entries.slice(3))).toBe(true);
    expect(allChecked(entries.slice(1, 3))).toBe(false);
    expect(allChecked([])).toBe(false);
  });

  it("shows the staged side only once nothing is left unstaged", () => {
    expect(entries.map(diffStaged)).toEqual([false, false, false, true]);
  });

  it("steps through the files in order and stops at both ends", () => {
    expect(neighbour(entries, "notes.md", 1)).toBe("src/api.ts");
    expect(neighbour(entries, "notes.md", -1)).toBe("src/pages/Book.tsx");
    expect(neighbour(entries, "README.md", 1)).toBeNull();
    expect(neighbour(entries, "gone.ts", 1)).toBeNull();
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
    expect(parseDiffTab(diffTabKey("src/a.ts"))).toBe("src/a.ts");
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
