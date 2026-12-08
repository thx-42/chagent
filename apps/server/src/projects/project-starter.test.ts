import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { projectSourceSchema, projectStarterSchema } from "@chagent/shared";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { starterFiles, starterScript } from "./project-starter.ts";

let dir: string;

function run(command: string) {
  const done = spawnSync("bash", ["-c", command], {
    cwd: dir,
    encoding: "utf8",
  });
  return { code: done.status, out: done.stdout, err: done.stderr };
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "chagent-starter-"));
  run("git init -q -b main");
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("each language", () => {
  for (const starter of projectStarterSchema.options) {
    test(`${starter} writes its files and makes the first commit`, async () => {
      expect(run(starterScript(starter)).code).toBe(0);
      for (const [path, content] of Object.entries(starterFiles[starter])) {
        expect(await readFile(join(dir, path), "utf8")).toBe(content);
      }
      expect(run("git log --format=%s").out).toBe("Départ\n");
      expect(run("git status --porcelain").out).toBe("");
    });
  }
});

test("a folder that already holds files is left exactly as it is", async () => {
  await writeFile(join(dir, "notes.txt"), "à moi\n");
  expect(run(starterScript("rust")).code).toBe(0);
  expect(run("ls -A | grep -v '^.git$'").out).toBe("notes.txt\n");
  expect(run("git log --format=%s 2>&1").out).toContain(
    "does not have any commits",
  );
});

test("a blank project may choose a language, and only a known one", () => {
  expect(projectSourceSchema.parse({ kind: "empty", starter: "go" })).toEqual({
    kind: "empty",
    starter: "go",
  });
  expect(
    projectSourceSchema.safeParse({ kind: "empty", starter: "cobol" }).success,
  ).toBe(false);
});
