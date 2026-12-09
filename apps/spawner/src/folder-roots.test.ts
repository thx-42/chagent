import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { DriverError } from "./docker-runtime.ts";
import { folderRoots } from "./folder-roots.ts";

const projectId = "proj-1";

let base: string;
let chosenFile: string;

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "chagent-folder-roots-"));
  chosenFile = join(base, "folders.json");
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

async function choose(folders: Record<string, string>): Promise<void> {
  await writeFile(chosenFile, JSON.stringify({ folders }), "utf8");
}

function errorOf(run: () => unknown): DriverError {
  try {
    run();
  } catch (error) {
    if (error instanceof DriverError) return error;
    throw error;
  }
  throw new Error("expected a DriverError");
}

describe("folderRoots", () => {
  test("falls back to base/projects without a file", () => {
    const roots = folderRoots(base);
    expect(roots.rootOf(projectId)).toBe(join(base, "projects", projectId));
    expect(roots.chosen(projectId)).toBe(false);
  });

  test("uses the folder the file chooses", async () => {
    const folder = join(base, "code", "kumo-web");
    await choose({ [projectId]: folder });
    const roots = folderRoots(base, chosenFile);
    expect(roots.rootOf(projectId)).toBe(folder);
    expect(roots.chosen(projectId)).toBe(true);
    expect(roots.chosen("other")).toBe(false);
  });

  test("reads the file again on every call", async () => {
    const roots = folderRoots(base, chosenFile);
    await choose({ [projectId]: join(base, "first") });
    expect(roots.rootOf(projectId)).toBe(join(base, "first"));
    await choose({ [projectId]: join(base, "second") });
    expect(roots.rootOf(projectId)).toBe(join(base, "second"));
  });

  test("refuses an invalid file", async () => {
    const roots = folderRoots(base, chosenFile);
    await writeFile(chosenFile, "{oops", "utf8");
    expect(errorOf(() => roots.rootOf(projectId)).code).toBe("BAD_REQUEST");
    await writeFile(
      chosenFile,
      JSON.stringify({ folders: { [projectId]: 3 } }),
    );
    expect(errorOf(() => roots.chosen(projectId)).code).toBe("BAD_REQUEST");
  });

  test("refuses a relative chosen folder", async () => {
    await choose({ [projectId]: "code/kumo-web" });
    const roots = folderRoots(base, chosenFile);
    expect(errorOf(() => roots.rootOf(projectId)).code).toBe("BAD_REQUEST");
  });

  test("refuses an id Docker could not name safely", () => {
    expect(() => folderRoots(base).rootOf("Bad_ID")).toThrow(/Invalid project/);
  });
});
