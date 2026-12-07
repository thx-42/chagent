import type { AddressInfo } from "node:net";
import { Server, utils } from "ssh2";
import { fingerprintOf } from "./ssh-probe.ts";

/** A real SSH server in memory, accepting one client key and answering our probe. */
export type TestSshServer = {
  port: number;
  hostKey: Buffer;
  fingerprint: string;
  /** The client's private key, to put in a vault. */
  clientKey: string;
  close(): Promise<void>;
};

function keyBlob(publicKey: string): Buffer {
  const base64 = publicKey.trim().split(/\s+/)[1] ?? "";
  return Buffer.from(base64, "base64");
}

function answer(command: string): { output: string; code: number } {
  if (command === "uname -sm") {
    return { output: "Linux x86_64\n", code: 0 };
  }
  if (command.includes("/etc/os-release")) {
    return {
      output: 'PRETTY_NAME="Ubuntu 24.04.1 LTS"\nID=ubuntu\n',
      code: 0,
    };
  }
  if (command.startsWith("docker version")) {
    return { output: "27.3.1\n", code: 0 };
  }
  return { output: "", code: 127 };
}

export async function startTestSshServer(): Promise<TestSshServer> {
  const hostKey = utils.generateKeyPairSync("ed25519");
  const clientKey = utils.generateKeyPairSync("ed25519");
  const accepted = keyBlob(clientKey.public);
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
          const reply = answer(info.command);
          stream.write(reply.output);
          stream.exit(reply.code);
          stream.end();
        });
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
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
