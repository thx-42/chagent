import { randomBytes } from "node:crypto";
import type { Locale, Project } from "@chagent/shared";
import { threadProject } from "../chat/project-thread.ts";
import { noteOutside } from "../guard/outside-notes.ts";
import { translate } from "../i18n/i18n.ts";
import { detectProjectCommand } from "../projects/project-run.ts";
import { sessionOfThread } from "../projects/project-sessions.ts";
import { toProject } from "../projects/project-store.ts";
import { sessionLink, WORKSPACE_ROOT } from "../projects/session-link.ts";
import type { ExecuteDeps, Job } from "./execute.ts";

/** Each reading gives up after this long: the turn does not wait for it. */
const readMs = 5000;
/** The start of the README the agent reads (D-141). */
const readmeChars = 4000;

type Link = ReturnType<NonNullable<ExecuteDeps["projects"]>["linkOf"]>;

/**
 * A reading that may not happen: the machine is offline, the file is missing,
 * it takes too long. Absent is then the expected answer, never a failed turn.
 */
async function maybe<T>(read: () => Promise<T | null>): Promise<T | null> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), readMs);
  });
  try {
    return await Promise.race([read(), late]);
  } catch {
    // Offline machine, missing file, refused command: the note leaves it out.
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function currentBranch(link: Link, projectId: string) {
  const result = await link.request({
    type: "project.exec",
    projectId,
    command: "git branch --show-current",
    timeoutMs: readMs,
  });
  const branch = result.stdout.trim();
  return result.exitCode === 0 && branch !== "" ? branch : null;
}

async function fileStart(link: Link, projectId: string, path: string) {
  const read = await link.request({
    type: "project.file.read",
    projectId,
    path,
    // UTF-8 takes at most 4 bytes a character.
    maxBytes: readmeChars * 4,
  });
  const text = read.content.slice(0, readmeChars).trim();
  return text === "" ? null : text;
}

/** The skills the repository carries: `name<TAB>description`, at most 20 (D-181). */
const repoSkillsCommand = [
  "for f in .claude/skills/*/SKILL.md; do",
  '  [ -f "$f" ] || continue',
  `  printf '%s\\t' "$(basename "$(dirname "$f")")"`,
  "  sed -n 's/^description: *//p' \"$f\" | head -1 | cut -c1-200",
  "done | head -20",
].join("\n");

async function repoSkills(link: Link, projectId: string) {
  const done = await link.request({
    type: "project.exec",
    projectId,
    command: repoSkillsCommand,
    timeoutMs: readMs,
  });
  const lines = done.stdout
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => line.replace("\t", ": ").trim());
  return done.exitCode === 0 && lines.length > 0 ? lines.join("\n") : null;
}

const noReadings = { branch: null, readme: null, rules: null, skills: null };

/** What a running project tells of itself, read from where the turn works. */
async function readings(deps: ExecuteDeps, target: Project, root: string) {
  const projectLink = deps.projects?.linkOf(target);
  const link = projectLink && sessionLink(projectLink, root);
  if (!link || target.state !== "running") {
    return { ...noReadings, command: target.runCommand };
  }
  const [branch, readme, rules, skills, detected] = await Promise.all([
    maybe(() => currentBranch(link, target.id)),
    maybe(() => fileStart(link, target.id, "README.md")),
    maybe(() => fileStart(link, target.id, "AGENTS.md")),
    maybe(() => repoSkills(link, target.id)),
    target.runCommand === null
      ? maybe(() => detectProjectCommand(link, target.id))
      : Promise.resolve(target.runCommand),
  ]);
  return { branch, readme, rules, skills, command: detected };
}

/** The project's linkOf throws when its machine is offline: nothing read then. */
async function safeReadings(deps: ExecuteDeps, target: Project, root: string) {
  const read = await maybe(() => readings(deps, target, root));
  return read ?? { ...noReadings, command: target.runCommand };
}

/**
 * In a project's conversation (D-141), what the agent is told of the project
 * once per turn: its branch, the start of its README (outside text, in a tag
 * the README cannot guess, and given to the guard, D-096), its run command.
 */
export async function projectThreadNote(
  deps: ExecuteDeps,
  job: Job,
  locale: Locale,
): Promise<string> {
  const row = threadProject(deps.db, job.threadId);
  if (!row) return "";
  const target = toProject(row);
  const session = sessionOfThread(deps.db, job.threadId);
  const own = session?.branch ? session : undefined;
  const root = own?.path ?? WORKSPACE_ROOT;
  const { branch, readme, rules, skills, command } = await safeReadings(
    deps,
    target,
    root,
  );
  noteOutside(
    job.runId,
    [readme, rules, skills].filter((text) => text !== null),
  );
  const tag = `project-readme-${randomBytes(8).toString("hex")}`;
  return [
    translate(locale, "runs:prompt.projectThread", { name: target.name }),
    own &&
      translate(locale, "runs:prompt.projectSession", {
        title: own.title,
        branch: own.branch ?? "",
        base: own.baseBranch,
        path: own.path,
      }),
    branch && translate(locale, "runs:prompt.projectBranch", { branch }),
    command && translate(locale, "runs:prompt.projectCommand", { command }),
    readme &&
      translate(locale, "runs:prompt.projectReadme", { tag, text: readme }),
    rules &&
      translate(locale, "runs:prompt.projectRules", { tag, text: rules }),
    skills &&
      translate(locale, "runs:prompt.projectSkills", { tag, text: skills }),
  ]
    .filter(Boolean)
    .join("\n");
}
