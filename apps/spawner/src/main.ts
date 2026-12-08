import { readFile } from "node:fs/promises";
import Docker from "dockerode";
import { pino } from "pino";
import { z } from "zod";
import { connect, type Log } from "./connection.ts";
import { createDockerDriver } from "./docker-driver.ts";
import {
  createGitBridges,
  dockerRelay,
  runningProjects,
} from "./git-bridge.ts";
import { dockerLanGuard } from "./lan-guard.ts";

const envSchema = z.object({
  CHAGENT_SPAWNER_URL: z.url({ protocol: /^wss?$/ }),
  CHAGENT_SPAWNER_TOKEN_FILE: z.string().min(1),
  CHAGENT_COMPUTER_IMAGE: z.string().default("chagent-computer"),
  CHAGENT_COMPUTER_NETWORK: z.string().default("chagent-computers"),
  CHAGENT_COMPUTER_MEMORY_MB: z.coerce.number().int().min(256).default(1024),
  CHAGENT_COMPUTER_CPUS: z.coerce.number().min(0.25).default(1),
});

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

const env = envSchema.safeParse(process.env);
if (!env.success) {
  log(
    "Invalid configuration: set CHAGENT_SPAWNER_URL (ws://…) and CHAGENT_SPAWNER_TOKEN_FILE.",
    env.error.issues,
  );
  process.exit(1);
}
const config = env.data;
const docker = new Docker();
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
const stopping = new AbortController();
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => stopping.abort());
}
connect({
  url: config.CHAGENT_SPAWNER_URL,
  token: await waitForToken(config.CHAGENT_SPAWNER_TOKEN_FILE),
  driver,
  git,
  log,
  signal: stopping.signal,
});
