import type { AgentEdit } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  agentClass,
  anyRecent,
  lastWriteAt,
  recentEdits,
  writesByFile,
} from "./agent-edits-model.ts";

const now = Date.parse("2026-12-08T10:00:00.000Z");
const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();
const edit = (
  path: string,
  seconds: number,
  lines: [number, number],
  agent = "m-milo",
): AgentEdit => ({
  projectId: "p1",
  path,
  startLine: lines[0],
  endLine: lines[1],
  agentMemberId: agent,
  at: ago(seconds),
});

const edits = [
  edit("src/a.ts", 300, [1, 2]),
  edit("src/b.ts", 30, [11, 18]),
  edit("src/a.ts", 10, [5, 9]),
  edit("src/a.ts", 5, [40, 41], "m-ada"),
];

describe("agent edits", () => {
  it("keeps one entry per file for an agent, newest file first", () => {
    expect(writesByFile(edits, "m-milo")).toEqual([
      {
        path: "src/a.ts",
        startLine: 5,
        endLine: 9,
        at: ago(10),
        count: 2,
      },
      { path: "src/b.ts", startLine: 11, endLine: 18, at: ago(30), count: 1 },
    ]);
  });

  it("marks only the writes of the last two minutes in a file", () => {
    expect(
      recentEdits(edits, "src/a.ts", now).map((e) => e.agentMemberId),
    ).toEqual(["m-ada", "m-milo"]);
    expect(recentEdits(edits, "src/a.ts", now + 112_000)).toHaveLength(1);
    expect(anyRecent(edits, now + 3 * 60_000)).toBe(false);
  });

  it("finds the newest write of a file, whoever made it", () => {
    expect(lastWriteAt(edits, "src/a.ts")).toBe(ago(5));
    expect(lastWriteAt(edits, "README.md")).toBeNull();
  });

  it("turns any member id into a class name", () => {
    expect(agentClass("m:1/é")).toBe("agent-edit-m_1__");
  });
});
