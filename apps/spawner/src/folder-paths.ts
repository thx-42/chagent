import { isAbsolute, join, normalize, relative, sep } from "node:path";
import { DriverError } from "./docker-runtime.ts";
import type { FolderRoots } from "./folder-roots.ts";

/** The virtual root of the protocol, translated to the project's folder (D-174). */
const WORKSPACE = "/workspace";

function badPath(path: string, reason: string): DriverError {
  return new DriverError(
    "BAD_REQUEST",
    `Invalid project path "${path}": ${reason}. Use "/workspace" or a relative path inside the project.`,
  );
}

/** The part of an absolute path under /workspace, or undefined for another root. */
function workspaceRest(path: string): string | undefined {
  if (path === WORKSPACE) return "";
  if (path.startsWith(`${WORKSPACE}/`)) return path.slice(WORKSPACE.length);
  return undefined;
}

function contained(folder: string, rest: string, given: string): string {
  const target = normalize(join(folder, rest));
  const back = relative(folder, target);
  if (back === "") return folder;
  if (back === ".." || back.startsWith(`..${sep}`) || isAbsolute(back)) {
    throw badPath(given, "it leaves the project folder");
  }
  return target;
}

/**
 * The real path of a project path: `/workspace` is the project's folder,
 * `/workspace/x` and `x` both are `x` inside it. Anything else is refused.
 */
export function hostPath(
  roots: FolderRoots,
  projectId: string,
  path: string,
): string {
  const folder = roots.rootOf(projectId);
  if (isAbsolute(path)) {
    const rest = workspaceRest(path);
    if (rest === undefined) {
      throw badPath(
        path,
        `${WORKSPACE} is the only absolute root a project has`,
      );
    }
    return contained(folder, rest, path);
  }
  return contained(folder, path, path);
}
