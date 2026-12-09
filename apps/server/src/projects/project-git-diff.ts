import {
  GIT_DIFF_PAGE_LINES,
  type GitDiffLine,
  type GitDiffLines,
  gitDiffLineSchema,
} from "@chagent/shared";
import { shellQuote } from "./project-clone.ts";
import { GIT, type Link, runGit } from "./project-git-exec.ts";

/** Under the spawner's 64 KiB output cap: a page of long lines stops early. */
const OUTPUT_BUDGET = 56_000;
const LINE_TEXT_LENGTH = 2_000;

/**
 * Numbers the unified diff's lines and prints only the window asked for, then
 * the total: the diff is read whole inside the container, never sent whole.
 */
const windowScript = `
function emit(k, a, b, t,   line) {
  if (i >= s && i < s + n && !stop) {
    line = k "\\t" a "\\t" b "\\t" substr(t, 1, ${LINE_TEXT_LENGTH})
    if (used + length(line) > ${OUTPUT_BUDGET}) stop = 1
    else { print line; used += length(line) + 1 }
  }
  i++
}
/^Binary files / && !body { print "B"; next }
/^@@ / {
  body = 1; split($2, o, ","); split($3, m, ",")
  ol = substr(o[1], 2) + 0; nl = substr(m[1], 2) + 0
  emit("hunk", "", "", $0); next
}
!body { next }
/^\\\\/ { next }
{
  c = substr($0, 1, 1); t = substr($0, 2)
  if (c == "+") { emit("add", "", nl, t); nl++ }
  else if (c == "-") { emit("del", ol, "", t); ol++ }
  else { emit("context", ol, nl, t); ol++; nl++ }
}
END { print "T\\t" i }
`;

function diffCommand(path: string, staged: boolean): string {
  const file = shellQuote(path);
  const diff = `${GIT} diff --no-color --no-ext-diff -U3`;
  if (staged) return `${diff} --cached -- ${file}`;
  // An untracked file has no diff against the index: compare it with nothing.
  return `if ${GIT} ls-files --error-unmatch -- ${file} >/dev/null 2>&1; then ${diff} -- ${file}; else ${diff} --no-index -- /dev/null ${file}; fi`;
}

function numberOf(value: string | undefined): number | null {
  return value === undefined || value === "" ? null : Number(value);
}

function lineOf(row: string): GitDiffLine | undefined {
  const [kind, oldLine, newLine, ...text] = row.split("\t");
  const parsed = gitDiffLineSchema.safeParse({
    kind,
    oldLine: numberOf(oldLine),
    newLine: numberOf(newLine),
    text: text.join("\t"),
  });
  return parsed.success ? parsed.data : undefined;
}

/** A window of a file's diff: at most a page of lines from `start`. */
export function gitDiffLines(
  link: Link,
  projectId: string,
  input: { path: string; staged: boolean; start: number },
): Promise<GitDiffLines> {
  return gitDiffWindow(link, projectId, {
    command: diffCommand(input.path, input.staged),
    path: input.path,
    start: input.start,
  });
}

/** The window of whatever unified diff `command` prints (D-178: also a session's). */
export async function gitDiffWindow(
  link: Link,
  projectId: string,
  input: { command: string; path: string; start: number },
): Promise<GitDiffLines> {
  const command = `{ ${input.command}; } | awk -v s=${input.start} -v n=${GIT_DIFF_PAGE_LINES} ${shellQuote(windowScript)}`;
  const result = await runGit(link, projectId, command);
  const lines: GitDiffLine[] = [];
  let total = 0;
  let binary = false;
  for (const row of result.stdout.split("\n")) {
    if (row === "B") binary = true;
    else if (row.startsWith("T\t")) total = Number(row.slice(2)) || 0;
    else if (row !== "") {
      const line = lineOf(row);
      if (line) lines.push(line);
    }
  }
  return { path: input.path, start: input.start, total, binary, lines };
}
