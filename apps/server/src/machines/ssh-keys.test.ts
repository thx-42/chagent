import ssh2 from "ssh2";
import { expect, test } from "vitest";
import { newEd25519Pair } from "./ssh-keys.ts";

test("every generated key reads back, private and public", () => {
  for (let i = 0; i < 2000; i += 1) {
    const pair = newEd25519Pair();
    expect(ssh2.utils.parseKey(pair.private)).not.toBeInstanceOf(Error);
    expect(ssh2.utils.parseKey(pair.public)).not.toBeInstanceOf(Error);
  }
});
