import { utils } from "ssh2";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fingerprintOf, probeSsh, type SshTarget } from "./ssh-probe.ts";
import { startTestSshServer, type TestSshServer } from "./ssh-testing.ts";

let ssh: TestSshServer;

beforeEach(async () => {
  ssh = await startTestSshServer();
});

afterEach(async () => {
  await ssh.close();
});

function target(overrides: Partial<SshTarget> = {}): SshTarget {
  return {
    host: "127.0.0.1",
    port: ssh.port,
    username: "dev",
    privateKey: ssh.clientKey,
    ...overrides,
  };
}

test("probes the host key, the system and Docker", async () => {
  const probe = await probeSsh(target());

  expect(probe).toEqual({
    fingerprint: fingerprintOf(ssh.hostKey),
    os: "Ubuntu 24.04.1 LTS",
    arch: "x86_64",
    docker: "27.3.1",
  });
});

test("a client key the server refuses is unreachable", async () => {
  const otherKey = utils.generateKeyPairSync("ed25519");

  await expect(
    probeSsh(target({ privateKey: otherKey.private })),
  ).rejects.toMatchObject({ code: "SSH_UNREACHABLE" });
});

test("a different confirmed fingerprint is refused as changed", async () => {
  await expect(
    probeSsh(target(), {
      expectFingerprint: fingerprintOf(Buffer.from("another host key")),
    }),
  ).rejects.toMatchObject({ code: "SSH_HOST_CHANGED" });
});
