import type { Logger } from "pino";
import type { SpawnerLink } from "../computers/link.ts";
import { shellQuote } from "./project-clone.ts";
import { recordSetup } from "./project-setup.ts";

type Link = Pick<SpawnerLink, "request">;

const LAUNCH_TIMEOUT_MS = 10_000;

/**
 * What the project's language needs (D-173): the tools its mise file names,
 * else the ones its files suggest (Rust, Go), installed for the project's
 * user, never written into the repository; then its packages when it has a
 * `package.json` and no `node_modules` (D-223). It runs in the background:
 * the project is usable at once, the terminal finds each tool once installed.
 * What it did is in ~/.local/share/felis/toolchain.log, where it stands in
 * setup.status (read by `readSetup`).
 */
const body = `
status="$HOME/.local/share/felis/setup.status"
if [ -f mise.toml ] || [ -f .mise.toml ] || [ -f .tool-versions ]; then
  mise install
else
  tools=""
  [ -f Cargo.toml ] && tools="$tools rust@stable"
  [ -f go.mod ] && tools="$tools go@latest"
  [ -z "$tools" ] || mise use --global $tools
fi
if [ -f package.json ] && [ ! -d node_modules ]; then
  echo dependencies > "$status"
  if npm install --no-audit --no-fund; then
    echo done > "$status"
  else
    { echo failed; tail -c 1500 "$HOME/.local/share/felis/toolchain.log"; } > "$status"
  fi
else
  echo done > "$status"
fi
`;

const script = `
dir="$HOME/.local/share/felis"
mkdir -p "$dir"
printf %s ${shellQuote(body)} > "$dir/setup.sh"
setsid bash "$dir/setup.sh" </dev/null >"$dir/toolchain.log" 2>&1 &
`;

/** Starts installing the project's tools and packages; a refused launch is logged, never fatal. */
export async function installToolchain(
  link: Link,
  projectId: string,
  logger?: Logger,
): Promise<void> {
  const advice =
    "Project tools not installed: the terminal can still run mise install";
  try {
    const launched = await link.request({
      type: "project.exec",
      projectId,
      command: script,
      timeoutMs: LAUNCH_TIMEOUT_MS,
    });
    if (launched.exitCode !== 0) {
      logger?.warn({ projectId, stderr: launched.stderr.slice(-300) }, advice);
      await recordSetup(link, projectId, "failed", launched.stderr);
    }
  } catch (error) {
    // The project is on and usable: its start does not fail for its tools.
    logger?.warn({ err: error, projectId }, advice);
    await recordSetup(
      link,
      projectId,
      "failed",
      error instanceof Error ? error.message : String(error),
    ).catch((failure: unknown) =>
      logger?.warn({ err: failure, projectId }, "Setup state not written"),
    );
  }
}
