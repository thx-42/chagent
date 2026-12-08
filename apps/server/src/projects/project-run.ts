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

/**
 * The command that starts the project: its `dev` script, else its `start`
 * script, run by the package manager of its lock file. Null when neither exists.
 */
export function detectRunCommand(
  packageJson: string | null,
  files: readonly string[],
): string | null {
  if (packageJson === null) return null;
  const scripts = scriptsOf(packageJson);
  const script = ["dev", "start"].find(
    (name) => typeof scripts[name] === "string",
  );
  if (script === undefined) return null;
  const manager = managerOf(files);
  if (manager === "pnpm" || manager === "yarn") return `${manager} ${script}`;
  return `${manager} run ${script}`;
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

/** The command detected in the project's /workspace/package.json. */
export async function detectProjectRunCommand(
  link: Link,
  projectId: string,
): Promise<string | null> {
  const [packageJson, listing] = await Promise.all([
    execOut(link, projectId, "cat /workspace/package.json"),
    execOut(link, projectId, "ls -1A /workspace"),
  ]);
  const files = (listing ?? "").split("\n").filter((line) => line !== "");
  return detectRunCommand(packageJson, files);
}
