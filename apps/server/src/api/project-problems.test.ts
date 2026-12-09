import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectProblemsSchema } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import { gitServer } from "./project-git-testing.ts";

let repo: Awaited<ReturnType<typeof gitServer>>;
let base: string;

beforeEach(async () => {
  repo = await gitServer();
  base = `/api/workspaces/${repo.workspaceId}/projects/${repo.project.id}`;
});

afterEach(async () => {
  await repo.cleanup();
});

async function check() {
  const response = await repo.server.browser.post(`${base}/problems`, {});
  expect(response.status).toBe(200);
  return projectProblemsSchema.parse(await response.json());
}

test("runs the project's check command and reads what it printed", async () => {
  const printed = [
    "/workspace/src/App.tsx(3,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    "src/util.ts:9:1: warning: unused label",
  ].join("\n");
  await writeFile(join(repo.dir, "out.txt"), printed);
  const patched = await repo.server.browser.get(base, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ checkCommand: "cat out.txt >&2; exit 2" }),
  });
  expect(patched.status).toBe(200);

  const read = await check();

  expect(read.command).toBe("cat out.txt >&2; exit 2");
  expect(read.problems.map((p) => [p.path, p.line, p.severity])).toEqual([
    ["src/App.tsx", 3, "error"],
    ["src/util.ts", 9, "warning"],
  ]);
});

test("detects the lint script of package.json, and nothing without one", async () => {
  expect(await check()).toEqual({
    command: null,
    problems: [],
    truncated: false,
    timedOut: false,
  });
  await writeFile(
    join(repo.dir, "package.json"),
    JSON.stringify({
      scripts: { dev: "vite", lint: "echo 'src/a.ts:1:2: error: broken'" },
    }),
  );

  const read = await check();

  expect(read.command).toBe("npm run lint");
  expect(read.problems).toEqual([
    {
      path: "src/a.ts",
      line: 1,
      column: 2,
      severity: "error",
      message: "broken",
      source: "check",
    },
  ]);
});
