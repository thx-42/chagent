/** Characters that HFS+ ignores in a file name, so that `.g‌it` is `.git` there. */
const ignorable = /[‌-‏‪-‮⁪-⁯﻿]/g;

/**
 * Whether a path goes through git's own folder. Letter case is ignored: on the
 * disks of macOS, `.GIT/config` is the repository's configuration.
 */
export function isGitMetadataPath(path: string): boolean {
  return path
    .split(/[\\/]/)
    .some((part) => part.replace(ignorable, "").toLowerCase() === ".git");
}
