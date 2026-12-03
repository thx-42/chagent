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
  resolve(context: string | null): Promise<Registrant>;
  complete(context: string | null, registrant: Registrant): void;
};

function rejectRegistration(): never {
  throw new AppError(
    "REGISTRATION_CLOSED",
    "L’inscription est fermée. Contactez l’administrateur de l’instance.",
  );
}

export const closedRegistration: RegistrationGate = {
  async resolve() {
    return rejectRegistration();
  },
  complete: rejectRegistration,
};

export function createRegistrant(
  db: Database,
  registration: RegistrationGate,
  context: string | null,
  registrant: Registrant,
): void {
  db.transaction(
    (tx) => {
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
          email: `${registrant.userId}@users.chagent.invalid`,
          name: registrant.displayName,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      tx.insert(handle)
        .values({ handle: registrant.handle, userId: registrant.userId })
        .run();
      registration.complete(context, registrant);
    },
    { behavior: "immediate" },
  );
}
