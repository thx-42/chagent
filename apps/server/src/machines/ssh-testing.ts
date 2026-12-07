import type { AddressInfo } from "node:net";
import { Server, type Session, utils } from "ssh2";
import { nodeRelease } from "./ssh-install.ts";
import { fingerprintOf } from "./ssh-probe.ts";

/** A real SSH server in memory, accepting one client key and answering our commands. */
export type TestSshServer = {
  port: number;
  hostKey: Buffer;
  fingerprint: string;
  /** The client's private key, to put in a vault. */
  clientKey: string;
  /** Every command the client ran, in order. */
  commands: string[];
  /** Every file received over SFTP, by absolute path. */
  files: Map<string, { data: Buffer; mode: number }>;
  close(): Promise<void>;
};

export type TestSshOptions = {
  architecture?: string;
  linger?: boolean;
  /** Overrides the SHA-256 reported for the Node tarball. */
  sha256?: string;
  serviceActive?: boolean;
  home?: string;
};

type Reply = { output: string; code: number };
type TestState = {
  commands: string[];
  files: Map<string, { data: Buffer; mode: number }>;
  nodeInstalled: boolean;
};

/** SFTP's STATUS_CODE.OK: written out, the ssh2 named export is not seen by Vite. */
const statusOk = 0;

function keyBlob(publicKey: string): Buffer {
  const base64 = publicKey.trim().split(/\s+/)[1] ?? "";
  return Buffer.from(base64, "base64");
}

function expectedSha(options: TestSshOptions): string {
  return (options.architecture ?? "x86_64") === "aarch64"
    ? nodeRelease.aarch64.sha256
    : nodeRelease.x86_64.sha256;
}

function answer(
  options: TestSshOptions,
  state: TestState,
  command: string,
): Reply {
  state.commands.push(command);
  const arch = options.architecture ?? "x86_64";
  if (command === "uname -sm") {
    return { output: `Linux ${arch}\n`, code: 0 };
  }
  if (command === "uname -m") return { output: `${arch}\n`, code: 0 };
  if (command.includes("/etc/os-release")) {
    return {
      output: 'PRETTY_NAME="Ubuntu 24.04.1 LTS"\nID=ubuntu\n',
      code: 0,
    };
  }
  if (command.startsWith("docker version")) {
    return { output: "27.3.1\n", code: 0 };
  }
  if (command === 'loginctl show-user "$USER" -p Linger') {
    const linger = options.linger ?? true;
    return { output: `Linger=${linger ? "yes" : "no"}\n`, code: 0 };
  }
  if (command === "id -un") return { output: "dev\n", code: 0 };
  if (command === 'printf %s "$HOME"') {
    return { output: options.home ?? "/home/dev", code: 0 };
  }
  if (command.startsWith("docker info")) {
    return { output: "27.3.1\n", code: 0 };
  }
  if (command === "~/.chagent-node/node/bin/node --version") {
    return {
      output: state.nodeInstalled ? `v${nodeRelease.version}\n` : "",
      code: state.nodeInstalled ? 0 : 127,
    };
  }
  if (command === "systemctl --user is-active chagent-node") {
    const active = options.serviceActive ?? false;
    return { output: active ? "active\n" : "", code: active ? 0 : 3 };
  }
  if (command.startsWith("sha256sum ")) {
    const path = command.slice("sha256sum ".length);
    return {
      output: `${options.sha256 ?? expectedSha(options)}  ${path}\n`,
      code: 0,
    };
  }
  if (command.startsWith("tar ")) {
    state.nodeInstalled = true;
    return { output: "", code: 0 };
  }
  if (
    command.startsWith("mkdir ") ||
    command.startsWith("curl ") ||
    command.startsWith("rm ") ||
    command.startsWith("systemctl ")
  ) {
    return { output: "", code: 0 };
  }
  return { output: "", code: 127 };
}

/** Keeps received files in memory; the client's writeFile sends OPEN, WRITE then CLOSE. */
function attachSftp(session: Session, state: TestState): void {
  session.on("sftp", (accept) => {
    const channel = accept();
    const open = new Map<
      number,
      { path: string; chunks: Buffer[]; mode: number }
    >();
    let next = 0;
    channel.on("OPEN", (reqId, path, _flags, attrs) => {
      const handle = Buffer.alloc(4);
      handle.writeUInt32BE(next, 0);
      open.set(next, {
        path,
        chunks: [],
        mode: typeof attrs.mode === "number" ? attrs.mode : 0o644,
      });
      next += 1;
      channel.handle(reqId, handle);
    });
    channel.on("WRITE", (reqId, handle, _offset, data) => {
      const file = open.get(handle.readUInt32BE(0));
      if (file) file.chunks.push(data);
      channel.status(reqId, statusOk);
    });
    channel.on("FSETSTAT", (reqId, handle, attrs) => {
      const file = open.get(handle.readUInt32BE(0));
      if (file && typeof attrs.mode === "number") file.mode = attrs.mode;
      channel.status(reqId, statusOk);
    });
    channel.on("CLOSE", (reqId, handle) => {
      const id = handle.readUInt32BE(0);
      const file = open.get(id);
      if (file) {
        state.files.set(file.path, {
          data: Buffer.concat(file.chunks),
          mode: file.mode,
        });
      }
      open.delete(id);
      channel.status(reqId, statusOk);
    });
  });
}

export async function startTestSshServer(
  options: TestSshOptions = {},
): Promise<TestSshServer> {
  const hostKey = utils.generateKeyPairSync("ed25519");
  const clientKey = utils.generateKeyPairSync("ed25519");
  const accepted = keyBlob(clientKey.public);
  const state: TestState = {
    commands: [],
    files: new Map(),
    nodeInstalled: false,
  };
  const server = new Server({ hostKeys: [hostKey.private] }, (connection) => {
    // A refused host key aborts the handshake: expected here, not a failure.
    connection.on("error", () => {});
    connection.on("authentication", (context) => {
      if (context.method === "publickey" && context.key.data.equals(accepted)) {
        context.accept();
      } else {
        context.reject();
      }
    });
    connection.on("ready", () => {
      connection.on("session", (accept) => {
        const session = accept();
        session.on("exec", (acceptExec, _reject, info) => {
          const stream = acceptExec();
          const reply = answer(options, state, info.command);
          stream.write(reply.output);
          stream.exit(reply.code);
          stream.end();
        });
        attachSftp(session, state);
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const hostKeyBlob = keyBlob(hostKey.public);
  return {
    port,
    hostKey: hostKeyBlob,
    fingerprint: fingerprintOf(hostKeyBlob),
    clientKey: clientKey.private,
    commands: state.commands,
    files: state.files,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
