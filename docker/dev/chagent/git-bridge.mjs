// Relay of chagent-dev for Git credentials (D-154). The spawner runs it with
// `docker exec`, stdin and stdout attached. Each ask of the credential helper,
// read on the Unix socket, becomes a JSON line on stdout; each answer read on
// stdin goes back to the helper that waits for it. No value is ever logged.
import { randomUUID } from "node:crypto";
import { chmodSync, mkdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { dirname } from "node:path";
import { createInterface } from "node:readline";

const socketPath = process.env.CHAGENT_GIT_SOCKET ?? "/run/chagent/git.sock";
const maxLineBytes = 8192;

/** The helpers waiting for an answer, by ask. */
const waiting = new Map();

const isText = (value, min, max) =>
  typeof value === "string" && value.length >= min && value.length <= max;

function validAsk(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    isText(value.protocol, 1, 16) &&
    isText(value.host, 1, 253) &&
    (value.path === undefined || isText(value.path, 0, 1024)) &&
    isText(value.command, 0, 300)
  );
}

function validCredential(value) {
  return (
    value === null ||
    (typeof value === "object" &&
      isText(value.username, 1, 256) &&
      isText(value.password, 1, 4096))
  );
}

function parse(line) {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

function forward(connection, line) {
  const ask = parse(line);
  if (!validAsk(ask)) {
    connection.destroy();
    return;
  }
  const askId = randomUUID();
  waiting.set(askId, connection);
  connection.once("close", () => waiting.delete(askId));
  const { protocol, host, path, command } = ask;
  const message = { askId, protocol, host, command };
  if (path !== undefined) message.path = path;
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function accept(connection) {
  let buffer = "";
  connection.setEncoding("utf8");
  connection.on("error", () => connection.destroy());
  const onData = (chunk) => {
    buffer += chunk;
    const end = buffer.indexOf("\n");
    if (end === -1) {
      if (buffer.length > maxLineBytes) connection.destroy();
      return;
    }
    connection.off("data", onData);
    forward(connection, buffer.slice(0, end));
  };
  connection.on("data", onData);
}

function answer(line) {
  const reply = parse(line);
  if (
    reply === null ||
    typeof reply !== "object" ||
    !isText(reply.askId, 1, 64) ||
    !validCredential(reply.credential)
  ) {
    return;
  }
  const connection = waiting.get(reply.askId);
  if (connection === undefined) return;
  waiting.delete(reply.askId);
  connection.end(`${JSON.stringify(reply.credential)}\n`);
}

mkdirSync(dirname(socketPath), { recursive: true });
rmSync(socketPath, { force: true });
// Only `dev` may ask: the socket is born private, then made so explicitly.
process.umask(0o177);
const server = createServer(accept);
server.on("error", (error) => {
  process.stderr.write(`git relay failed: ${error.message}\n`);
  process.exit(1);
});
server.listen(socketPath, () => {
  chmodSync(socketPath, 0o600);
});
const answers = createInterface({ input: process.stdin, crlfDelay: Infinity });
answers.on("line", answer);
// The spawner went away: stop, it starts a new relay when it needs one.
answers.on("close", () => {
  rmSync(socketPath, { force: true });
  process.exit(0);
});
