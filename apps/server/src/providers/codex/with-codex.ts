import { AppError } from "../../errors.ts";
import type { CodexPool } from "./pool.ts";
import type { RpcConnection } from "./rpc.ts";

/** Runs one request on a subscription's app-server, then lets it idle. */
export async function withCodex<T>(
  pool: CodexPool | undefined,
  providerId: string,
  use: (rpc: RpcConnection) => Promise<T>,
): Promise<T> {
  if (!pool) {
    throw new AppError(
      "NO_CODEX",
      "Codex n’est pas disponible sur ce serveur.",
    );
  }
  const link = await pool.acquire(providerId);
  try {
    return await use(link.rpc);
  } finally {
    link.release();
  }
}
