import { artifactPathSchema, artifactTypes } from "@felis/shared";
import { Hono } from "hono";
import { getArtifact, readFile } from "../artifacts/artifact-store.ts";
import { markElements } from "../artifacts/design-dom.ts";
import { withEditor } from "../artifacts/editor-script.ts";
import { filesPolicy, withBridge } from "../artifacts/page.ts";
import { publicCanvas } from "../artifacts/public-canvas.ts";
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
    // Taking the public link back cuts the addresses it handed out.
    const revoked =
      grant?.public === true &&
      getArtifact(db, grant.artifactId)?.visibility !== "public";
    const content =
      !revoked &&
      grant &&
      path.success &&
      readFile(db, grant.artifactId, grant.version, path.data);
    if (!path.success || content === undefined || content === false) {
      return context.text("", 404);
    }
    const extension = path.data.split(".").pop() ?? "";
    const html = extension === "html";
    // A design's boards can be picked apart in the editor (D-126).
    const design = getArtifact(db, grant.artifactId)?.kind === "design";
    const page = html && design ? withEditor(markElements(content)) : content;
    const hidden = design && grant.public && path.data === "canvas.json";
    const body = hidden ? publicCanvas(content.toString()) : page;
    return context.body(html ? withBridge(page) : body, 200, {
      "content-type": artifactTypes[extension] ?? "text/plain; charset=utf-8",
      "content-security-policy": filesPolicy(
        filesPrefix(origin, token),
        design,
      ),
      "x-frame-options": "SAMEORIGIN",
      // The page runs in an opaque origin: its own scripts, styles and data
      // are cross-origin requests to it. The token alone grants them.
      "cross-origin-resource-policy": "cross-origin",
      "access-control-allow-origin": "*",
      "cache-control": "private, max-age=3600",
    });
  });
}
