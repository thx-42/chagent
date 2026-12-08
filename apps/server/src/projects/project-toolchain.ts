import type { Logger } from "pino";
import type { SpawnerLink } from "../computers/link.ts";

type Link = Pick<SpawnerLink, "request">;

const LAUNCH_TIMEOUT_MS = 10_000;

/**
 * What the project's language needs (D-173): the tools its mise file names,
 * else the ones its files suggest (Rust, Go), installed for the project's
 * user, never written into the repository. It runs in the background: the
 * project is usable at once, the terminal finds each tool once installed.
 * What it did is in ~/.local/share/chagent/toolchain.log.
 */
const script = `
log="$HOME/.local/share/chagent/toolchain.log"
mkdir -p "$(dirname "$log")"
setsid bash -c '
  cd /workspace
  if [ -f mise.toml ] || [ -f .mise.toml ] || [ -f .tool-versions ]; then
    mise install
  else
    tools=""
    [ -f Cargo.toml ] && tools="$tools rust@stable"
    [ -f go.mod ] && tools="$tools go@latest"
    [ -z "$tools" ] || mise use --global $tools
  fi
' </dev/null >"$log" 2>&1 &
`;

/** Starts installing the project's tools; a refused launch is logged, never fatal. */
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
    }
  } catch (error) {
    // The project is on and usable: its start does not fail for its tools.
    logger?.warn({ err: error, projectId }, advice);
  }
}
