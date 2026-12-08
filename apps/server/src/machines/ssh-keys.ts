import ssh2 from "ssh2";

const { utils } = ssh2;

export type SshKeyPair = ReturnType<typeof utils.generateKeyPairSync>;

/**
 * A new ed25519 key pair. ssh2 drops a leading zero byte of the public key
 * about once in 550 keys, and the key then reads back as malformed: such a
 * pair is made again, so a server never receives a key it cannot load.
 */
export function newEd25519Pair(): SshKeyPair {
  for (;;) {
    const pair = utils.generateKeyPairSync("ed25519");
    if (!(utils.parseKey(pair.private) instanceof Error)) return pair;
  }
}
