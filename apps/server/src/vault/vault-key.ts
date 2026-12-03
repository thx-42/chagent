import { join } from "node:path";
import { loadOrCreateKeyFile } from "../key-file.ts";

export async function loadVaultKey(env: {
  vaultKey: Buffer | undefined;
  dataDir: string;
}): Promise<Buffer> {
  return env.vaultKey ?? loadOrCreateKeyFile(join(env.dataDir, "vault.key"));
}
