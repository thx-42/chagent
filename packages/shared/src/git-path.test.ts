import { expect, test } from "vitest";
import { isGitMetadataPath } from "./git-path.ts";

test("recognizes git's folder whatever the case or the characters a disk ignores", () => {
  for (const path of [
    ".git/config",
    ".GIT/config",
    "a/.Git/hooks/x",
    ".g‌it/config",
  ]) {
    expect(isGitMetadataPath(path)).toBe(true);
  }
  for (const path of [
    ".gitignore",
    "src/git/a.ts",
    ".github/workflows/ci.yml",
  ]) {
    expect(isGitMetadataPath(path)).toBe(false);
  }
});
