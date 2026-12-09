import { execFileSync } from "node:child_process";

// Usage: node scripts/release-notes.ts [from-tag] [to-ref]
// Groups the conventional commits between two refs into patch notes (docs/releases.md).
// Without arguments: from the latest tag to HEAD. Prints Markdown on stdout.

const git = (...args: string[]): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim();

const sections = [
  { title: "Nouveautés", types: ["feat"] },
  { title: "Modifications", types: ["refactor", "perf"] },
  { title: "Corrections", types: ["fix"] },
  { title: "Ajustements", types: ["style"] },
] as const;

const commitPattern = /^(\w+)(?:\(([^)]+)\))?(!)?: (.+)$/;

const from = process.argv[2] ?? git("describe", "--tags", "--abbrev=0");
const to = process.argv[3] ?? "HEAD";
const subjects = git("log", "--no-merges", "--format=%s", `${from}..${to}`)
  .split("\n")
  .filter(Boolean);

const lines = new Map<string, string[]>();
const add = (title: string, line: string): void => {
  lines.set(title, [...(lines.get(title) ?? []), line]);
};

for (const subject of subjects) {
  const match = commitPattern.exec(subject);
  if (!match) continue;
  const [, type, scope, breaking, description] = match;
  const line = `- ${scope ? `**${scope}** : ` : ""}${description}`;
  if (breaking) add("Changements incompatibles", line);
  const section = sections.find((s) =>
    (s.types as readonly string[]).includes(type ?? ""),
  );
  if (section) add(section.title, line);
}

const order = ["Changements incompatibles", ...sections.map((s) => s.title)];
const body = order
  .filter((title) => lines.has(title))
  .map((title) => `## ${title}\n\n${(lines.get(title) ?? []).join("\n")}`)
  .join("\n\n");

process.stdout.write(
  `${body || "Aucun changement visible."}\n\nChangements complets : ${from}...${to}\n`,
);
