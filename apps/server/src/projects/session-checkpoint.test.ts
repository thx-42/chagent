import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ProjectSession, SpawnerRequest } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import type { SpawnerLink } from "../computers/link.ts";
import { runGitOrFail } from "./project-git-exec.ts";
import { sessionPath, worktreeScript } from "./project-sessions.ts";
import {
  listCheckpoints,
  restoreCheckpoint,
  takeCheckpoint,
} from "./session-checkpoint.ts";
import { sessionLink } from "./session-link.ts";

let root: string;
const local = (text: string) => text.replaceAll("/workspace", root);

function run(command: string, cwd: string) {
  const done = spawnSync("bash", ["-c", command], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "t",
      GIT_AUTHOR_EMAIL: "t@t",
      GIT_COMMITTER_NAME: "t",
      GIT_COMMITTER_EMAIL: "t@t",
    },
  });
  return {
    exitCode: done.status ?? 1,
    stdout: done.stdout,
    stderr: done.stderr,
  };
}

const base = {
  connected: () => true,
  async request(request: SpawnerRequest) {
    if (request.type !== "project.exec") throw new Error(request.type);
    const outcome = run(
      local(request.command),
      local(request.cwd ?? "/workspace"),
    );
    return { ...outcome, truncated: false, timedOut: false };
  },
} as unknown as SpawnerLink;

const session: ProjectSession = {
  id: "s1",
  projectId: "p",
  threadId: "t",
  agentMemberId: "a",
  title: "Créneaux",
  branch: "session/creneaux-s1",
  baseBranch: "main",
  path: sessionPath("s1"),
  state: "active",
  responder: { kind: "agent" },
  mode: "edits",
  activity: "idle",
  cardId: null,
  createdAt: new Date().toISOString(),
};
const link = sessionLink(base, session.path);
const sh = (command: string) => runGitOrFail(link, "p", command);
const inSession = (command: string) =>
  run(command, join(root, ".chagent/sessions/s1")).stdout;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "chagent-checkpoint-"));
  run(
    "git init -q -b main && echo one > a.txt && git add . && git commit -qm one",
    root,
  );
  await runGitOrFail(
    base,
    "p",
    worktreeScript({
      branch: "session/creneaux-s1",
      path: session.path,
      base: "main",
    }),
  );
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("each turn keeps the files, new ones included, and going back restores them without touching commits", async () => {
  await sh("echo two > a.txt && echo new > b.txt");
  expect(await takeCheckpoint(link, session, "run-1")).toBe(1);
  await sh(
    "echo three > a.txt && git commit -qam three && echo more > c.txt && rm b.txt",
  );
  expect(await takeCheckpoint(link, session, "run-2")).toBe(2);

  const kept = await listCheckpoints(link, session);
  expect(kept.map(({ n, runId }) => [n, runId])).toEqual([
    [1, "run-1"],
    [2, "run-2"],
  ]);

  await restoreCheckpoint(link, session, 1);
  expect(inSession("cat a.txt b.txt; ls")).toBe("two\nnew\na.txt\nb.txt\n");
  // The commit made after the checkpoint is still there; the repository's own files and staging are alone.
  expect(inSession("git log --format=%s")).toContain("three");
  expect(run("git status --porcelain", root).stdout).not.toContain("a.txt");
  expect(run("git branch --list 'session/*'", root).stdout).toContain(
    "session/creneaux-s1",
  );
});

test("an unknown checkpoint says so, and the working tree is left as it was", async () => {
  await sh("echo keep > a.txt");
  await expect(restoreCheckpoint(link, session, 9)).rejects.toMatchObject({
    code: "CHECKPOINT_UNKNOWN",
  });
  expect(inSession("cat a.txt")).toBe("keep\n");
});
