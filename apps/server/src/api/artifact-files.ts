import { artifactPathSchema, artifactTypes } from "@chagent/shared";
import { Hono } from "hono";
import { readFile } from "../artifacts/artifact-store.ts";
import { filesPolicy, withBridge } from "../artifacts/page.ts";
import { verifyFiles } from "../artifacts/token.ts";
import type { Database } from "../db/database.ts";

export const filesRoot = "/artifact-files";

function decoded(path: string): string | undefined {
  try {
    return decodeURIComponent(path);
  } catch {
    // A malformed escape names no file: the caller answers 404.
    return undefined;
  }
}

/** The address of a version's files, for the token that grants them. */
export function filesPrefix(origin: string, token: string): string {
  return `${origin}${filesRoot}/${token}/`;
}

/**
 * An artifact's files, for whoever holds a token (D-120). No session: the
 * frame is an opaque origin, and the token was handed out after the check.
 */
export function artifactFileRoutes(db: Database, key: Buffer, origin: string) {
  return new Hono().get(`${filesRoot}/:token/*`, (context) => {
    const token = context.req.param("token");
    const grant = verifyFiles(key, token);
    const rest = context.req.path.slice(filesRoot.length + token.length + 2);
    const path = artifactPathSchema.safeParse(
      rest === "" ? "index.html" : decoded(rest),
    );
    const content =
      grant &&
      path.success &&
      readFile(db, grant.artifactId, grant.version, path.data);
    if (!path.success || content === undefined || content === false) {
      return context.text("", 404);
    }
    const extension = path.data.split(".").pop() ?? "";
    const html = extension === "html";
    return context.body(html ? withBridge(content) : content, 200, {
      "content-type": artifactTypes[extension] ?? "text/plain; charset=utf-8",
      "content-security-policy": filesPolicy(filesPrefix(origin, token)),
      "x-frame-options": "SAMEORIGIN",
      // The page runs in an opaque origin: its own scripts, styles and data
      // are cross-origin requests to it. The token alone grants them.
      "cross-origin-resource-policy": "cross-origin",
      "access-control-allow-origin": "*",
      "cache-control": "private, max-age=3600",
    });
  });
}
