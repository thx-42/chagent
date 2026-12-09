// Signs an update archive for the app's updater (D-199): writes <zip>.sig, the
// ed25519 signature of the archive's SHA-256, in base64.
// Usage: CHAGENT_UPDATE_PRIVATE_KEY=<pem> node scripts/sign-update.ts <zip>...
//        node scripts/sign-update.ts --public   (prints the matching public key)
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign,
} from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const pem = process.env.CHAGENT_UPDATE_PRIVATE_KEY;
if (!pem) {
  process.stderr.write(
    "CHAGENT_UPDATE_PRIVATE_KEY is not set: run scripts/mac-release-keys.sh once.\n",
  );
  process.exit(1);
}
const key = createPrivateKey(pem);
const args = process.argv.slice(2);
if (args[0] === "--public") {
  process.stdout.write(
    createPublicKey(key).export({ type: "spki", format: "pem" }).toString(),
  );
} else {
  for (const archive of args) {
    const digest = createHash("sha256").update(readFileSync(archive)).digest();
    writeFileSync(
      `${archive}.sig`,
      `${sign(null, digest, key).toString("base64")}\n`,
    );
    process.stdout.write(`signed ${archive}\n`);
  }
}
