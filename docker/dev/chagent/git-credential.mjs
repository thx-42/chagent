// Git credential helper of chagent-dev (D-154). On `get`, it asks the relay
// of the container, through a Unix socket, whether a human allows this Git
// command to use the project's credential. Anything else: nothing to do.
// Without an answer, it writes nothing and Git fails cleanly.
import { readFileSync } from "node:fs";
import { createConnection } from "node:net";

const socketPath = process.env.CHAGENT_GIT_SOCKET ?? "/run/chagent/git.sock";
const answerTimeoutMs = 130_000;
const maxCommandLength = 300;

/** The `key=value` lines Git writes on stdin, up to an empty line. */
async function readRequest() {
  const fields = {};
  let text = "";
  for await (const chunk of process.stdin) {
    text += chunk;
    if (/(^|\n)\n/.test(text)) break;
  }
  for (const line of text.split("\n")) {
    if (line === "") break;
    const at = line.indexOf("=");
    if (at > 0) fields[line.slice(0, at)] = line.slice(at + 1);
  }
  return fields;
}

function parentOf(pid) {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
  const after = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  return Number(after[1]);
}

function commandLineOf(pid) {
  return readFileSync(`/proc/${pid}/cmdline`, "utf8")
    .split("\0")
    .filter((part) => part !== "")
    .join(" ");
}

/** A Git command the person typed (`git push`), not a helper such as `git-remote-https`. */
function isTopGit(argv) {
  const name = (argv[0] ?? "").split("/").at(-1);
  return name === "git" && !(argv[1] ?? "").startsWith("remote-");
}

/** The Git command that asked: the first `git …` up the process tree, or nothing. */
function askingCommand() {
  try {
    let pid = process.ppid;
    for (let depth = 0; depth < 8 && pid > 1; depth += 1) {
      const argv = commandLineOf(pid).split(" ");
      if (isTopGit(argv)) {
        // A URL may carry a user and a token: never send them on.
        return argv
          .join(" ")
          .replace(/:\/\/[^/@\s]+@/g, "://")
          .slice(0, maxCommandLength);
      }
      pid = parentOf(pid);
    }
    return "";
  } catch {
    return "";
  }
}

function ask(request) {
  return new Promise((resolve) => {
    const socket = createConnection(socketPath);
    let reply = "";
    const timer = setTimeout(() => socket.destroy(), answerTimeoutMs);
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(`${JSON.stringify(request)}\n`));
    socket.on("data", (chunk) => {
      reply += chunk;
    });
    socket.on("error", () => undefined);
    socket.on("close", () => {
      clearTimeout(timer);
      resolve(reply.split("\n")[0] ?? "");
    });
  });
}

function credentialOf(line) {
  try {
    const value = JSON.parse(line);
    if (
      value !== null &&
      typeof value === "object" &&
      typeof value.username === "string" &&
      typeof value.password === "string" &&
      !/[\n\0]/.test(value.username + value.password)
    ) {
      return value;
    }
  } catch {
    // An unreadable answer is a refusal.
  }
  return null;
}

async function get() {
  const fields = await readRequest();
  if (!fields.protocol || !fields.host) return;
  const request = {
    protocol: fields.protocol,
    host: fields.host,
    ...(fields.path === undefined ? {} : { path: fields.path }),
    command: askingCommand(),
  };
  const credential = credentialOf(await ask(request));
  if (credential === null) return;
  process.stdout.write(
    `username=${credential.username}\npassword=${credential.password}\n`,
  );
}

if (process.argv[2] === "get") await get();
process.exit(0);
