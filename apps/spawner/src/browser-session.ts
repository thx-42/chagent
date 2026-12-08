import type { Duplex } from "node:stream";
import type { SpawnerRequest } from "@chagent/shared";
import type Docker from "dockerode";
import type WebSocket from "ws";
import { failed, HOME, runCommand, stderrText } from "./docker-runtime.ts";
import { relayProcess } from "./process.ts";
import { runningBrowser } from "./project-browser.ts";
import { serverSocket } from "./server-socket.ts";

type OpenPage = Omit<
  Extract<SpawnerRequest, { type: "project.browser.open" }>,
  "id" | "type"
>;

/**
 * Opens the page as an app window (no tabs to pile up): the previous window
 * closes first. The URL is an argument, never part of the script.
 */
const pageScript = `
for i in $(seq 100); do xdpyinfo -display :1 >/dev/null 2>&1 && break; sleep 0.2; done
pkill -x chromium || true
for i in $(seq 50); do pgrep -x chromium >/dev/null || break; sleep 0.1; done
setsid chagent-browser --app="$1" --window-position="$2" --window-size="$3" \\
  </dev/null >/dev/null 2>&1 &
`;

/** The desktop is 1280×800: a phone width sits in its middle. */
function geometry(mobile: boolean): [position: string, size: string] {
  return mobile ? ["445,0", "390,800"] : ["0,0", "1280,800"];
}

export async function openPage(docker: Docker, input: OpenPage) {
  const container = await runningBrowser(docker, input.projectId);
  const outcome = await runCommand(docker, {
    container,
    cmd: [
      "bash",
      "-c",
      pageScript,
      "page",
      input.url,
      ...geometry(input.mobile),
    ],
    user: "agent",
    cwd: HOME,
    stdoutLimit: 4096,
  });
  if (outcome.exitCode !== 0) {
    throw failed("opening the page", new Error(stderrText(outcome)));
  }
  return {};
}

/**
 * The VNC port lives in the project's network, which the spawner cannot
 * reach: a small Node relay inside the browser carries it over Docker exec,
 * once the desktop has opened it (up to 20 s).
 */
const vncRelay = `
const net = require("net");
const deadline = Date.now() + 20000;
const go = () => {
  const socket = net.connect(5900, "127.0.0.1");
  let up = false;
  socket.on("connect", () => {
    up = true;
    process.stdin.pipe(socket);
    socket.pipe(process.stdout);
  });
  socket.on("error", () => {
    if (up || Date.now() > deadline) process.exit(1);
    setTimeout(go, 500);
  });
  socket.on("close", () => { if (up) process.exit(0); });
};
go();
`;

/** Joins the browser's screen to the server's screen relay for this session. */
export async function openBrowserScreen(
  docker: Docker,
  input: {
    spawnerUrl: string;
    token: string;
    projectId: string;
    sessionId: string;
  },
): Promise<void> {
  const container = await runningBrowser(docker, input.projectId);
  let stream: Duplex;
  try {
    const exec = await container.exec({
      Cmd: ["node", "-e", vncRelay],
      User: "agent",
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
      Tty: false,
    });
    stream = await exec.start({ hijack: true, stdin: true });
  } catch (error) {
    throw failed("reaching the browser's screen", error);
  }
  const url = `${input.spawnerUrl}/screen/${encodeURIComponent(input.sessionId)}`;
  let socket: WebSocket;
  try {
    socket = await serverSocket(url, input.token, "Screen");
  } catch (error) {
    stream.destroy();
    throw error;
  }
  relayProcess(stream, socket, (source, stdout, stderr) =>
    docker.modem.demuxStream(source, stdout, stderr),
  );
}
