import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { DriverError } from "./docker-runtime.ts";
import { hostPath } from "./folder-paths.ts";
import { folderRoots } from "./folder-roots.ts";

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

describe("hostPath", () => {
  test("translates /workspace, /workspace/src/a.ts and src/a.ts", () => {
    const roots = folderRoots(base);
    const folder = roots.rootOf(projectId);
    expect(hostPath(roots, projectId, "/workspace")).toBe(folder);
    expect(hostPath(roots, projectId, "/workspace/src/a.ts")).toBe(
      join(folder, "src/a.ts"),
    );
    expect(hostPath(roots, projectId, "src/a.ts")).toBe(
      join(folder, "src/a.ts"),
    );
  });

  test("refuses another absolute root", () => {
    const error = errorOf(() =>
      hostPath(folderRoots(base), projectId, "/etc/passwd"),
    );
    expect(error.code).toBe("BAD_REQUEST");
  });

  test("refuses a path that leaves the project folder", () => {
    const roots = folderRoots(base);
    expect(errorOf(() => hostPath(roots, projectId, "../x")).code).toBe(
      "BAD_REQUEST",
    );
    expect(
      errorOf(() => hostPath(roots, projectId, "/workspace/../../x")).code,
    ).toBe("BAD_REQUEST");
  });
});
