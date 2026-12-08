import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { DriverError } from "./docker-runtime.ts";
import { hostPath, projectFolder } from "./folder-paths.ts";

const projectId = "proj-1";

let base: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "chagent-folder-paths-"));
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

function errorOf(run: () => unknown): DriverError {
  try {
    run();
  } catch (error) {
    if (error instanceof DriverError) return error;
    throw error;
  }
  throw new Error("expected a DriverError");
}

describe("projectFolder", () => {
  test("puts a project under base/projects", () => {
    expect(projectFolder(base, projectId)).toBe(
      join(base, "projects", projectId),
    );
  });

  test("refuses an id Docker could not name safely", () => {
    expect(() => projectFolder(base, "Bad_ID")).toThrow(/Invalid project/);
  });
});

describe("hostPath", () => {
  test("translates /workspace, /workspace/src/a.ts and src/a.ts", () => {
    const folder = projectFolder(base, projectId);
    expect(hostPath(base, projectId, "/workspace")).toBe(folder);
    expect(hostPath(base, projectId, "/workspace/src/a.ts")).toBe(
      join(folder, "src/a.ts"),
    );
    expect(hostPath(base, projectId, "src/a.ts")).toBe(
      join(folder, "src/a.ts"),
    );
  });

  test("refuses another absolute root", () => {
    const error = errorOf(() => hostPath(base, projectId, "/etc/passwd"));
    expect(error.code).toBe("BAD_REQUEST");
  });

  test("refuses a path that leaves the project folder", () => {
    expect(errorOf(() => hostPath(base, projectId, "../x")).code).toBe(
      "BAD_REQUEST",
    );
    expect(
      errorOf(() => hostPath(base, projectId, "/workspace/../../x")).code,
    ).toBe("BAD_REQUEST");
  });
});
