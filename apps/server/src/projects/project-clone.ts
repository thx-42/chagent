import type { Project } from "@chagent/shared";
import type { SpawnerLink } from "../computers/link.ts";
import { AppError } from "../errors.ts";

type Link = Pick<SpawnerLink, "request">;

/** A full clone is bounded; the history stays shallow (D-139). */
const CLONE_DEPTH = 50;
const CLONE_TIMEOUT_MS = 600_000;
const CHECK_TIMEOUT_MS = 10_000;
const DETAIL_LENGTH = 500;

function badUrl(): AppError {
  return new AppError("PROJECT_BAD_URL", "projects:errors.badUrl");
}

/** Only https URLs are cloned, so nothing like `file://` or `git+ssh` sneaks in. */
function httpsUrlOf(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw badUrl();
  }
  if (url.protocol !== "https:") throw badUrl();
  // A token in the URL would reach the command and its errors: refused (rule 3).
  if (url.username !== "" || url.password !== "") throw badUrl();
  return url.toString();
}

/** Single-quotes a value for the shell; a quote inside closes, escapes and reopens. */
export function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/** The repository in /workspace, once: a public clone at the first start (D-139: private access comes with the Git helper). */
export async function cloneIfNeeded(
  link: Link,
  project: Project,
): Promise<void> {
  const source = project.source;
  if (source.kind === "empty") return;
  if (source.credential !== undefined) {
    throw new AppError("PROJECT_PRIVATE_CLONE", "projects:errors.privateClone");
  }
  const url = httpsUrlOf(source.url);
  const existing = await link.request({
    type: "project.exec",
    projectId: project.id,
    command: "test -d .git",
    timeoutMs: CHECK_TIMEOUT_MS,
  });
  if (existing.exitCode === 0) return;
  const cloned = await link.request({
    type: "project.exec",
    projectId: project.id,
    command: `git clone --depth ${CLONE_DEPTH} -- ${shellQuote(url)} .`,
    timeoutMs: CLONE_TIMEOUT_MS,
  });
  if (cloned.exitCode !== 0) {
    throw new AppError("PROJECT_CLONE_FAILED", "projects:errors.cloneFailed", {
      params: { detail: cloned.stderr.slice(-DETAIL_LENGTH) },
    });
  }
}
