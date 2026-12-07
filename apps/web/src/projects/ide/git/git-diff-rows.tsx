import type { GitDiffLine } from "@chagent/shared";
import type { DiffRow } from "./git-diff-window.ts";

/** How each kind of line looks: its background and its mark. */
const look: Record<GitDiffLine["kind"], { tint: string; mark: string }> = {
  add: { tint: "diff-add text-ok", mark: "+" },
  del: { tint: "diff-del text-danger", mark: "−" },
  context: { tint: "", mark: "" },
  hunk: { tint: "", mark: "" },
};

/** One side of a row: its number, its mark and its text, wrapped when long. */
function Side({
  line,
  side,
}: {
  line: GitDiffLine | null;
  side: "old" | "new";
}) {
  if (line === null) return <div className="min-w-0 bg-panel" />;
  const number = side === "old" ? line.oldLine : line.newLine;
  const { tint, mark } = look[line.kind];
  return (
    <div className={`flex min-w-0 ${tint}`}>
      <span className="t3 w-10 flex-none pr-1 text-right select-none">
        {number}
      </span>
      <span className="w-4 flex-none text-center select-none">{mark}</span>
      <span className="min-w-0 flex-1 pr-3 pl-1 text-ink break-all whitespace-pre-wrap">
        {line.text}
      </span>
    </div>
  );
}

/** The rows of the window, `start` being the index of its first line in the diff. */
export function DiffRows({ rows, start }: { rows: DiffRow[]; start: number }) {
  return rows.map((row) =>
    row.kind === "hunk" ? (
      <div
        key={start + row.at}
        data-at={start + row.at}
        className="t3 border-y border-line bg-panel px-3 whitespace-pre-wrap break-all"
      >
        {row.text}
      </div>
    ) : (
      <div
        key={start + row.at}
        data-at={start + row.at}
        className="grid grid-cols-2 [&>*:first-child]:border-r [&>*:first-child]:border-line"
      >
        <Side line={row.left} side="old" />
        <Side line={row.right} side="new" />
      </div>
    ),
  );
}
