import { posix } from "node:path";
import type { SpawnerLink } from "../computers/link.ts";

type Link = Pick<SpawnerLink, "request" | "connected">;
type Request = Parameters<SpawnerLink["request"]>[0];

/** Where a project's repository is, and a session on the current branch works. */
export const WORKSPACE_ROOT = "/workspace";

/** A relative path is the session's; an absolute one is taken as written. */
function within(root: string, path: string): string {
  return posix.isAbsolute(path) ? path : posix.join(root, path);
}

/**
 * The same request, run from the session's folder: commands start there and
 * relative paths of files are its own. Every other request is left alone.
 */
function rerooted<R extends Request>(request: R, root: string): R {
  const value: Request = request;
  switch (value.type) {
    case "project.exec":
      return {
        ...value,
        cwd: value.cwd === undefined ? root : within(root, value.cwd),
      } as R;
    case "project.file.read":
    case "project.file.write":
      return { ...value, path: within(root, value.path) } as R;
    default:
      return request;
  }
}

/**
 * The link of a project as a session sees it (D-172): an agent in its own
 * branch works in its worktree with the same tools, unchanged.
 */
export function sessionLink(link: Link, root: string): Link {
  if (root === WORKSPACE_ROOT) return link;
  return {
    connected: () => link.connected(),
    request: (request) => link.request(rerooted(request, root)),
  };
}
