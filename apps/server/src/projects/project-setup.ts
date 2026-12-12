import { type ProjectSetup, projectSetupSchema } from "@felis/shared";
import type { SpawnerLink } from "../computers/link.ts";

type Link = Pick<SpawnerLink, "request">;

const TIMEOUT_MS = 10_000;
const FILE = '"$HOME/.local/share/felis/setup.status"';

/** Writes where the setup stands, for the page to read (D-223). */
export async function recordSetup(
  link: Link,
  projectId: string,
  state: "preparing" | "failed",
  detail = "",
): Promise<void> {
  const text = detail === "" ? state : `${state}\n${detail.slice(-1500)}`;
  const quoted = `'${text.replaceAll("'", "'\\''")}'`;
  await link.request({
    type: "project.exec",
    projectId,
    command: `mkdir -p "$(dirname ${FILE})" && printf %s ${quoted} > ${FILE}`,
    timeoutMs: TIMEOUT_MS,
  });
}

/** Where the setup stands: its file, first word the state, the rest what went wrong. */
export async function readSetup(
  link: Link,
  projectId: string,
): Promise<ProjectSetup> {
  const read = await link.request({
    type: "project.exec",
    projectId,
    command: `cat ${FILE} 2>/dev/null; true`,
    timeoutMs: TIMEOUT_MS,
  });
  const [first = "", ...rest] = read.stdout.trim().split("\n");
  const parsed = projectSetupSchema.safeParse({
    state: first === "" ? "none" : first.trim(),
    detail: rest.join("\n"),
  });
  return parsed.success ? parsed.data : { state: "none", detail: "" };
}
