import { z } from "zod";
import type { SpawnerLink } from "../computers/link.ts";

type Link = Pick<SpawnerLink, "request">;

const READ_TIMEOUT_MS = 10_000;

/** The part of package.json the detection reads. */
const packageJsonSchema = z.object({
  scripts: z.record(z.string(), z.unknown()).optional(),
});

/** The package manager a lock file names; npm when there is none. */
function managerOf(files: readonly string[]): string {
  if (files.includes("pnpm-lock.yaml")) return "pnpm";
  if (files.includes("yarn.lock")) return "yarn";
  if (files.includes("bun.lockb") || files.includes("bun.lock")) return "bun";
  return "npm";
}

function scriptsOf(packageJson: string): Record<string, unknown> {
  let json: unknown;
  try {
    json = JSON.parse(packageJson);
  } catch {
    // Not JSON: nothing to detect, the user writes the command.
    return {};
  }
  const parsed = packageJsonSchema.safeParse(json);
  return parsed.success ? (parsed.data.scripts ?? {}) : {};
}

/** The first of `names` among the scripts, run by the package manager of the lock file. */
function detectScript(
  names: readonly string[],
  packageJson: string | null,
  files: readonly string[],
): string | null {
  if (packageJson === null) return null;
  const scripts = scriptsOf(packageJson);
  const script = names.find((name) => typeof scripts[name] === "string");
  if (script === undefined) return null;
  const manager = managerOf(files);
  if (manager === "pnpm" || manager === "yarn") return `${manager} ${script}`;
  return `${manager} run ${script}`;
}

/** The kinds of command read from package.json: « Lancer » and « Problèmes ». */
const scriptsFor = {
  run: ["dev", "start"],
  check: ["typecheck", "lint", "check"],
} as const;

export type DetectedCommand = keyof typeof scriptsFor;

/**
 * The command that starts the project: its `dev` script, else its `start`
 * script, run by the package manager of its lock file. Null when neither exists.
 */
export function detectRunCommand(
  packageJson: string | null,
  files: readonly string[],
): string | null {
  return detectScript(scriptsFor.run, packageJson, files);
}

/** The command that checks the project: `typecheck`, else `lint`, else `check`. */
export function detectCheckCommand(
  packageJson: string | null,
  files: readonly string[],
): string | null {
  return detectScript(scriptsFor.check, packageJson, files);
}

async function execOut(
  link: Link,
  projectId: string,
  command: string,
): Promise<string | null> {
  const result = await link.request({
    type: "project.exec",
    projectId,
    command,
    timeoutMs: READ_TIMEOUT_MS,
  });
  return result.exitCode === 0 ? result.stdout : null;
}

/** The command of a kind detected in the project's package.json (commands run in /workspace). */
export async function detectProjectCommand(
  link: Link,
  projectId: string,
  kind: DetectedCommand = "run",
): Promise<string | null> {
  const [packageJson, listing] = await Promise.all([
    execOut(link, projectId, "cat package.json"),
    execOut(link, projectId, "ls -1A"),
  ]);
  const files = (listing ?? "").split("\n").filter((line) => line !== "");
  return detectScript(scriptsFor[kind], packageJson, files);
}
