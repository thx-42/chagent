import type { GitDiffLine } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  appendPage,
  hasMoreAfter,
  hasMoreBefore,
  prependPage,
  previousStart,
  readRange,
  sideBySideRows,
  windowOf,
} from "./git-diff-window.ts";

const context = (n: number): GitDiffLine => ({
  kind: "context",
  oldLine: n,
  newLine: n,
  text: `line ${n}`,
});

/** A diff of `total` context lines, served by pages of `size` (or less). */
function diff(total: number) {
  const all = Array.from({ length: total }, (_, n) => context(n + 1));
  return (start: number, size = 1000) => ({
    start,
    total,
    lines: all.slice(start, start + size),
  });
}

describe("the sliding window of a diff", () => {
  const page = diff(4500);

  it("keeps at most 3 000 lines, dropping the oldest as pages come", () => {
    let window = windowOf(page(0));
    window = appendPage(window, page(1000));
    window = appendPage(window, page(2000));
    expect(window.start).toBe(0);
    window = appendPage(window, page(3000));

    expect(window.start).toBe(1000);
    expect(window.lines).toHaveLength(3000);
    expect(window.lines[0]?.text).toBe("line 1001");
    expect(window.lines.at(-1)?.text).toBe("line 4000");
    expect(hasMoreAfter(window)).toBe(true);
    expect(hasMoreBefore(window)).toBe(true);
    expect(previousStart(window)).toBe(0);
  });

  it("reads earlier lines back, dropping the last ones", () => {
    let window = windowOf(page(1500));
    window = appendPage(window, page(2500));
    window = appendPage(window, page(3500));
    expect(window.lines).toHaveLength(3000);

    window = prependPage(window, page(previousStart(window)));

    expect(window.start).toBe(500);
    expect(window.lines[0]?.text).toBe("line 501");
    expect(window.lines.at(-1)?.text).toBe("line 3500");
    // The page before 500 starts at 0 and overlaps: only the missing lines join.
    window = prependPage(window, page(previousStart(window)));
    expect(window.start).toBe(0);
    expect(window.lines[0]?.text).toBe("line 1");
    expect(window.lines[500]?.text).toBe("line 501");
    expect(hasMoreBefore(window)).toBe(false);
  });

  it("joins short pages until the range is whole", async () => {
    const short = diff(50);
    const range = await readRange(async (start) => short(start, 7), 10, 40);

    expect(range.start).toBe(10);
    expect(range.lines[0]?.text).toBe("line 11");
    // Five pages of 7 reach past line 40, with no gap.
    expect(range.lines.map((one) => one.oldLine)).toEqual(
      Array.from({ length: 35 }, (_, n) => n + 11),
    );
  });

  it("ends at the last line of the diff", () => {
    const window = windowOf(diff(12)(0));
    expect(hasMoreAfter(window)).toBe(false);
  });
});

describe("side-by-side rows", () => {
  const line = (
    kind: GitDiffLine["kind"],
    oldLine: number | null,
    newLine: number | null,
    text: string,
  ): GitDiffLine => ({ kind, oldLine, newLine, text });

  it("pairs removals with the additions after them", () => {
    const rows = sideBySideRows([
      line("hunk", null, null, "@@ -1,4 +1,3 @@"),
      line("context", 1, 1, "import"),
      line("del", 2, null, "a"),
      line("del", 3, null, "b"),
      line("add", null, 2, "A"),
      line("context", 4, 3, "end"),
      line("add", null, 4, "tail"),
    ]);

    expect(rows).toEqual([
      { kind: "hunk", at: 0, text: "@@ -1,4 +1,3 @@" },
      {
        kind: "pair",
        at: 1,
        left: line("context", 1, 1, "import"),
        right: line("context", 1, 1, "import"),
      },
      {
        kind: "pair",
        at: 2,
        left: line("del", 2, null, "a"),
        right: line("add", null, 2, "A"),
      },
      { kind: "pair", at: 3, left: line("del", 3, null, "b"), right: null },
      {
        kind: "pair",
        at: 5,
        left: line("context", 4, 3, "end"),
        right: line("context", 4, 3, "end"),
      },
      { kind: "pair", at: 6, left: null, right: line("add", null, 4, "tail") },
    ]);
  });
});
