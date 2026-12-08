import { utils } from "ssh2";
import { expect, test } from "vitest";
import { parse } from "yaml";
import { cloudInit } from "./cloud-init.ts";

test("the cloud-init document sets the user, our host key, Docker and linger", () => {
  const client = utils.generateKeyPairSync("ed25519");
  const hostKey = utils.generateKeyPairSync("ed25519");

  const text = cloudInit({ sshPublicKey: client.public, hostKey });

  expect(text.startsWith("#cloud-config\n")).toBe(true);
  const document = parse(text);
  expect(document.users).toEqual([
    expect.objectContaining({
      name: "chagent",
      lock_passwd: true,
      ssh_authorized_keys: [client.public],
    }),
  ]);
  expect(document.ssh_keys).toEqual({
    ed25519_private: hostKey.private.trim(),
    ed25519_public: hostKey.public,
  });
  expect(document.ssh_genkeytypes).toEqual([]);
  expect(document.ssh_pwauth).toBe(false);
  const commands: string[] = document.runcmd;
  expect(commands).toContain(
    "curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc",
  );
  expect(commands.some((line) => line.includes("docker-ce "))).toBe(true);
  expect(commands.slice(-2)).toEqual([
    "usermod -aG docker chagent",
    "loginctl enable-linger chagent",
  ]);
});
