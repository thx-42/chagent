import { stringify } from "yaml";

/** The user chagent connects as on the servers it creates. */
export const vmUsername = "chagent";

export type CloudInitInput = {
  /** The OpenSSH public line of chagent's key. */
  sshPublicKey: string;
  /** The ed25519 host key chagent generated: its fingerprint is known in advance (D-149). */
  hostKey: { private: string; public: string };
};

/** Docker Engine from Docker's own apt repository, as docs.docker.com/engine/install/ubuntu does it. */
const installDocker = [
  "install -m 0755 -d /etc/apt/keyrings",
  "curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc",
  "chmod a+r /etc/apt/keyrings/docker.asc",
  'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list',
  "apt-get update",
  "DEBIAN_FRONTEND=noninteractive apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin",
];

/**
 * The cloud-init user data of a server chagent creates (Ubuntu): its user
 * with chagent's key, the host key chagent generated and no other, Docker,
 * and a lasting session for chagent-node's user service.
 */
export function cloudInit(input: CloudInitInput): string {
  const document = {
    users: [
      {
        name: vmUsername,
        shell: "/bin/bash",
        lock_passwd: true,
        ssh_authorized_keys: [input.sshPublicKey.trim()],
      },
    ],
    ssh_pwauth: false,
    disable_root: true,
    ssh_deletekeys: true,
    // Only our ed25519 key: the server can present no other host key.
    ssh_genkeytypes: [],
    ssh_keys: {
      ed25519_private: input.hostKey.private.trim(),
      ed25519_public: input.hostKey.public.trim(),
    },
    runcmd: [
      ...installDocker,
      `usermod -aG docker ${vmUsername}`,
      `loginctl enable-linger ${vmUsername}`,
    ],
  };
  return `#cloud-config\n${stringify(document, { lineWidth: 0 })}`;
}
