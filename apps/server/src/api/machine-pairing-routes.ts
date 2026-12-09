import { machinePairingSchema } from "@chagent/shared";
import { Hono } from "hono";
import type { Database } from "../db/database.ts";
import type { DevicePairing } from "../machines/device-pairing.ts";
import { requireAdmin } from "./machines.ts";
import type { SessionEnv } from "./session.ts";

/** An administrator opens the code a computer will exchange for a token (D-174). */
export function machinePairingRoutes(
  db: Database,
  pairing: Pick<DevicePairing, "open">,
) {
  return new Hono<SessionEnv>().post("/machines/pairing", (context) => {
    requireAdmin(db, context.var.userId);
    const { code, expiresAt } = pairing.open();
    return context.json(
      machinePairingSchema.parse({ code, expiresAt: expiresAt.toISOString() }),
      201,
    );
  });
}
