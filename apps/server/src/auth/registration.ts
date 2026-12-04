import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { handle, user } from "../db/schema.ts";
import { AppError } from "../errors.ts";

export type Registrant = {
  userId: string;
  handle: string;
  displayName: string;
};

export type RegistrationGate = {
  /** Who may register a passkey in this context. Throws when nobody may. */
  resolve(context: string | null): Promise<Registrant>;
  /** Called once the passkey is verified, just before it is saved. */
  commit(context: string | null, registrant: Registrant): void;
};

export function rejectRegistration(): never {
  throw new AppError(
    "REGISTRATION_CLOSED",
    "L’inscription est fermée. Contactez l’administrateur de l’instance.",
  );
}

export const closedRegistration: RegistrationGate = {
  async resolve() {
    return rejectRegistration();
  },
  commit: rejectRegistration,
};

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Better Auth needs an e-mail: accounts get one that can never be delivered. */
export function accountEmail(userId: string): string {
  return `${userId}@users.chagent.invalid`;
}

/**
 * Creates the account and reserves its handle, atomically with `prepare`
 * (run first) and `finish` (run once the account exists).
 */
export function createRegistrant(
  db: Database,
  registrant: Registrant,
  prepare?: (tx: Transaction) => void,
  finish?: (tx: Transaction) => void,
): void {
  db.transaction(
    (tx) => {
      prepare?.(tx);
      const nameTaken = tx
        .select()
        .from(handle)
        .where(eq(handle.handle, registrant.handle))
        .get();
      const userHandleTaken = tx
        .select()
        .from(user)
        .where(eq(user.handle, registrant.handle))
        .get();
      if (nameTaken || userHandleTaken) {
        throw new AppError(
          "HANDLE_TAKEN",
          "Ce handle est déjà pris. Choisissez-en un autre.",
        );
      }
      const now = new Date();
      tx.insert(user)
        .values({
          id: registrant.userId,
          handle: registrant.handle,
          email: accountEmail(registrant.userId),
          name: registrant.displayName,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(handle)
        .values({ handle: registrant.handle, userId: registrant.userId })
        .run();
      finish?.(tx);
    },
    { behavior: "immediate" },
  );
}
