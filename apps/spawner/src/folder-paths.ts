import { lstatSync, realpathSync } from "node:fs";
import {
  basename,
  dirname,
  isAbsolute,
  join,
  normalize,
  relative,
  sep,
} from "node:path";
import { isGitMetadataPath } from "@felis/shared";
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

function leaves(back: string): boolean {
  return back === ".." || back.startsWith(`..${sep}`) || isAbsolute(back);
}

/**
 * Where a path really leads once symbolic links are followed, for a file that
 * may not exist yet. A link to nowhere is refused: writing it creates its target.
 */
function followed(path: string, given: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    if (code !== "ENOENT" && code !== "ENOTDIR") {
      throw badPath(given, "it cannot be resolved");
    }
    if (code === "ENOENT" && lstatSync(path, { throwIfNoEntry: false })) {
      throw badPath(given, "it goes through a broken symbolic link");
    }
    const parent = dirname(path);
    if (parent === path) return path;
    return join(followed(parent, given), basename(path));
  }
}

function contained(folder: string, rest: string, given: string): string {
  const target = normalize(join(folder, rest));
  const asked = relative(folder, target);
  if (leaves(asked)) throw badPath(given, "it leaves the project folder");
  const real = relative(followed(folder, given), followed(target, given));
  if (leaves(real)) {
    throw badPath(given, "a symbolic link takes it out of the project folder");
  }
  if (isGitMetadataPath(real) && !isGitMetadataPath(asked)) {
    throw badPath(given, "a symbolic link takes it into git's own folder");
  }
  return asked === "" ? folder : target;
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
