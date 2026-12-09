import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import Docker from "dockerode";
import { pino } from "pino";
import { z } from "zod";
import { connect, type Log } from "./connection.ts";
import { loadDeviceConfig } from "./device-config.ts";
import { createDockerDriver, type DockerDriver } from "./docker-driver.ts";
import { createFolderDriver } from "./folder-driver.ts";
import { noGitBridges } from "./folder-git.ts";
import { folderRoots } from "./folder-roots.ts";
import {
  createGitBridges,
  dockerRelay,
  type GitBridges,
  runningProjects,
} from "./git-bridge.ts";
import { appHostBridge } from "./host-bridge.ts";
import { dockerLanGuard } from "./lan-guard.ts";
import { pairDevice } from "./pair-command.ts";

const envSchema = z.object({
  /** Set by chagent for a server it installed (D-152); a paired computer has neither. */
  CHAGENT_SPAWNER_URL: z.url({ protocol: /^wss?$/ }).optional(),
  CHAGENT_SPAWNER_TOKEN_FILE: z.string().min(1).optional(),
  /** Where folder-mode projects live; defaults to ~/chagent (D-174). */
  CHAGENT_FOLDER_BASE: z.string().min(1).optional(),
  /** Which project lives in which folder; written by the Mac app (D-196). */
  CHAGENT_FOLDERS_FILE: z.string().min(1).optional(),
  CHAGENT_COMPUTER_IMAGE: z.string().default("chagent-computer"),
  CHAGENT_COMPUTER_NETWORK: z.string().default("chagent-computers"),
  CHAGENT_COMPUTER_MEMORY_MB: z.coerce.number().int().min(256).default(1024),
  CHAGENT_COMPUTER_CPUS: z.coerce.number().min(0.25).default(1),
});
type Config = z.infer<typeof envSchema>;

const logger = pino({ name: "spawner" });
const log: Log = (message, detail) => {
  if (detail === undefined) logger.info(message);
  else logger.warn({ err: detail }, message);
};

/** The token the server wrote in the shared volume, once it exists. */
async function waitForToken(path: string): Promise<string> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return (await readFile(path, "utf8")).trim();
    } catch {
      if (attempt === 0) log("Waiting for the server's token…");
      await new Promise((done) => setTimeout(done, 2000));
    }
  }
}

/** `chagent-node pair <code> --server <url> [--name <name>]` (D-174). */
async function pairCommand(args: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      server: { type: "string" },
      name: { type: "string" },
    },
  });
  const [code] = positionals;
  if (code === undefined || values.server === undefined) {
    log(
      "Usage: chagent-node pair <code> --server <https://your-chagent> [--name <name>]. Get the code in Settings > Machines > Add this computer.",
    );
    process.exit(2);
  }
  try {
    const saved = await pairDevice({
      server: values.server,
      code,
      name: values.name,
    });
    log(`Paired. Start chagent-node to connect to ${saved.url}.`);
  } catch (error) {
    log("Pairing failed.", error);
    process.exit(1);
  }
}

async function dockerAnswers(docker: Docker): Promise<boolean> {
  try {
    await docker.ping();
    return true;
  } catch {
    return false;
  }
}

/** Projects as containers, with the local network rules and the Git relay. */
async function dockerSetup(
  docker: Docker,
  config: Config,
): Promise<{ driver: DockerDriver; git: GitBridges }> {
  const lan = dockerLanGuard(docker, (error) =>
    log(
      "The local network rules could not be set: projects are not isolated.",
      error,
    ),
  );
  // Set once at start; each project start tries again until they hold (D-156).
  void lan.ensure();
  const driver = createDockerDriver(
    docker,
    {
      image: config.CHAGENT_COMPUTER_IMAGE,
      network: config.CHAGENT_COMPUTER_NETWORK,
      memoryBytes: config.CHAGENT_COMPUTER_MEMORY_MB * 1024 * 1024,
      nanoCpus: Math.round(config.CHAGENT_COMPUTER_CPUS * 1e9),
    },
    lan,
  );
  const git = createGitBridges({ open: dockerRelay(docker), log });
  // Projects left running by a previous spawner get their Git relay back.
  try {
    for (const projectId of await runningProjects(docker)) git.start(projectId);
  } catch (error) {
    log("Docker does not list the running projects: no Git relay yet.", error);
  }
  return { driver, git };
}

/** Where to connect: the installed server's files, else the pairing's. */
async function linkOf(config: Config): Promise<{ url: string; token: string }> {
  if (config.CHAGENT_SPAWNER_URL && config.CHAGENT_SPAWNER_TOKEN_FILE) {
    return {
      url: config.CHAGENT_SPAWNER_URL,
      token: await waitForToken(config.CHAGENT_SPAWNER_TOKEN_FILE),
    };
  }
  const device = await loadDeviceConfig();
  if (device) return device;
  log(
    "This computer is not paired: run chagent-node pair <code> --server <url>, or set CHAGENT_SPAWNER_URL and CHAGENT_SPAWNER_TOKEN_FILE.",
  );
  process.exit(1);
}

async function run(): Promise<void> {
  const env = envSchema.safeParse(process.env);
  if (!env.success) {
    log("Invalid configuration.", env.error.issues);
    process.exit(1);
  }
  const config = env.data;
  const link = await linkOf(config);
  const docker = new Docker();
  const base = config.CHAGENT_FOLDER_BASE ?? join(homedir(), "chagent");
  // A chosen-folders file means the Mac app drives this node: always folder mode.
  const folderMode =
    config.CHAGENT_FOLDERS_FILE !== undefined ||
    (config.CHAGENT_SPAWNER_URL === undefined &&
      !(await dockerAnswers(docker)));
  if (folderMode) {
    log(
      config.CHAGENT_FOLDERS_FILE === undefined
        ? "Docker is not available: projects run as folders of this computer."
        : "The Mac app chose folders: projects run as folders of this computer.",
    );
  }
  const { driver, git } = folderMode
    ? {
        driver: createFolderDriver(
          base,
          folderRoots(base, config.CHAGENT_FOLDERS_FILE),
        ),
        git: noGitBridges,
      }
    : await dockerSetup(docker, config);
  const stopping = new AbortController();
  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => stopping.abort());
  }
  connect({
    ...link,
    driver,
    git,
    log,
    host: appHostBridge(),
    signal: stopping.signal,
  });
}

if (process.argv[2] === "pair") await pairCommand(process.argv.slice(3));
else await run();
