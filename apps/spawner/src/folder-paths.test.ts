import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { DriverError } from "./docker-runtime.ts";
import { hostPath } from "./folder-paths.ts";
import { folderRoots } from "./folder-roots.ts";

const projectId = "proj-1";

let base: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "felis-folder-paths-"));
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

  test("refuses a symbolic link that leads outside the project or into .git", async () => {
    const roots = folderRoots(base);
    const folder = roots.rootOf(projectId);
    const outside = await mkdtemp(join(tmpdir(), "felis-outside-"));
    await mkdir(join(folder, ".git"), { recursive: true });
    await mkdir(join(folder, "src"));
    await writeFile(join(folder, ".git", "config"), "");
    await symlink(outside, join(folder, "out"));
    await symlink(join(outside, "missing"), join(folder, "dangling"));
    await symlink(join(folder, ".git"), join(folder, "meta"));
    await symlink(join(folder, "src"), join(folder, "alias"));

    for (const path of ["out/x", "out/a/b", "out", "dangling", "meta/config"]) {
      expect(errorOf(() => hostPath(roots, projectId, path)).code).toBe(
        "BAD_REQUEST",
      );
    }
    expect(hostPath(roots, projectId, "alias/a.ts")).toBe(
      join(folder, "alias/a.ts"),
    );
    await rm(outside, { recursive: true, force: true });
  });
});
