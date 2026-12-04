import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const worktrees = execFileSync(
  "git",
  ["worktree", "list", "--porcelain", "-z"],
  {
    cwd: root,
    encoding: "utf8",
  },
)
  .split("\0")
  .filter((entry) => entry.startsWith("worktree "))
  .map((entry) => entry.slice("worktree ".length));

function contains(parent: string, child: string): boolean {
  const path = relative(parent, child);
  return path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

const directories = worktrees.filter(
  (path) =>
    existsSync(path) &&
    !worktrees.some((other) => other !== path && contains(other, path)),
);
if (directories.length === 0) {
  throw new Error("Lancez pnpm disk depuis un worktree Git accessible.");
}

process.stdout.write("Dépôt Git et worktrees\n");
execFileSync("du", ["-sch", ...directories], { stdio: "inherit" });

const store = execFileSync("pnpm", ["store", "path"], {
  cwd: root,
  encoding: "utf8",
}).trim();
process.stdout.write("\nStore pnpm\n");
if (isAbsolute(store) && existsSync(store)) {
  execFileSync("du", ["-sh", store], { stdio: "inherit" });
} else {
  process.stdout.write(`Store pnpm introuvable (${store}).\n`);
}

process.stdout.write("\nImages Docker chagent\n");
const docker = spawnSync(
  "docker",
  [
    "image",
    "ls",
    "--format",
    "table {{.Repository}}:{{.Tag}}\t{{.Size}}",
    "chagent",
  ],
  {
    encoding: "utf8",
    timeout: 5000,
  },
);
if (docker.status === 0) {
  const images = docker.stdout.trim();
  process.stdout.write(
    images.includes("\n") ? `${images}\n` : "Aucune image chagent.\n",
  );
} else {
  const detail = docker.error?.message ?? docker.stderr?.trim();
  process.stdout.write(
    detail ? `Docker ne répond pas (${detail}).\n` : "Docker ne répond pas.\n",
  );
}
