import type { GitAccessAskView } from "@chagent/shared";

const longest = 40;
/** Options of `git` that take the next word as their value. */
const withValue = new Set(["-c", "-C", "--git-dir", "--work-tree"]);

/** The asks, oldest first: the card shows the first one and counts the rest. */
export function accessQueue(asks: GitAccessAskView[]): {
  first: GitAccessAskView | null;
  more: number;
} {
  const sorted = [...asks].sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  return { first: sorted[0] ?? null, more: Math.max(0, sorted.length - 1) };
}

/** `git push` out of the command line that asked, such as `/usr/bin/git -c x=y push -u origin HEAD`. */
export function commandLabel(command: string): string {
  const words = command.trim().split(/\s+/);
  const program = words[0]?.split("/").at(-1) ?? "";
  if (program === "git") {
    for (let index = 1; index < words.length; index += 1) {
      const word = words[index] ?? "";
      if (withValue.has(word)) index += 1;
      else if (!word.startsWith("-")) return `git ${word}`;
    }
    return "git";
  }
  const label = [program, ...words.slice(1)].join(" ");
  if (label === "") return "git";
  return label.length > longest ? `${label.slice(0, longest - 1)}…` : label;
}
