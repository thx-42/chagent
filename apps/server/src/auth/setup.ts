import { randomBytes } from "node:crypto";
import type { RecoveryRequest, SetupRequest } from "@chagent/shared";
import { eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { passkey, setupToken, user, workspace } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import {
  hasPassword,
  resetSecondFactor,
  storePassword,
} from "./password-account.ts";
import {
  createRegistrant,
  type Registrant,
  type RegistrationGate,
  rejectRegistration,
  type Transaction,
} from "./registration.ts";
import {
  assertTokenUsable,
  consumeToken,
  hashToken,
  type TokenPurpose,
} from "./setup-token.ts";

const pendingLifetimeMs = 10 * 60 * 1000;

type Pending = {
  purpose: TokenPurpose;
  tokenHash: string;
  registrant: Registrant;
  expiresAt: number;
};

/**
 * The instance is installed once an account owns a passkey or a password. A
 * workspace proves it too, so that losing every passkey can never reopen the
 * installation.
 */
export function isInstalled(db: Database | Transaction): boolean {
  return (
    db.select({ id: passkey.id }).from(passkey).get() !== undefined ||
    hasPassword(db) ||
    db.select({ id: workspace.id }).from(workspace).get() !== undefined
  );
}

function assertNotInstalled(db: Database | Transaction): void {
  if (isInstalled(db)) rejectRegistration();
}

function soleAccount(db: Database): Registrant {
  const account = db.select().from(user).get();
  if (!account) {
    throw new AppError(
      "NO_ACCOUNT",
      "Aucun compte à récupérer. Utilisez le lien d’installation du journal.",
    );
  }
  return {
    userId: account.id,
    handle: account.handle,
    displayName: account.name,
  };
}

function commitPending(db: Database, pending: Pending): void {
  const { purpose, tokenHash, registrant } = pending;
  if (purpose === "recovery") {
    consumeToken(db, tokenHash, purpose);
    return;
  }
  createRegistrant(db, registrant, (tx) => {
    assertNotInstalled(tx);
    assertTokenUsable(tx, tokenHash, purpose);
    // Accounts left without a passkey by a failed attempt are replaced.
    tx.delete(user).run();
  });
}

function commitPassword(
  db: Database,
  pending: Pending,
  passwordHash: string,
): void {
  const { purpose, tokenHash, registrant } = pending;
  if (purpose === "setup") {
    createRegistrant(
      db,
      registrant,
      (tx) => {
        assertNotInstalled(tx);
        assertTokenUsable(tx, tokenHash, purpose);
        tx.delete(user).run();
      },
      (tx) => storePassword(tx, registrant.userId, passwordHash),
    );
    return;
  }
  db.transaction(
    (tx) => {
      assertTokenUsable(tx, tokenHash, purpose);
      tx.update(setupToken)
        .set({ usedAt: new Date() })
        .where(eq(setupToken.tokenHash, tokenHash))
        .run();
      storePassword(tx, registrant.userId, passwordHash);
      resetSecondFactor(tx, registrant.userId);
    },
    { behavior: "immediate" },
  );
}

/**
 * Exchanges an installation or recovery token for a short-lived registration
 * context, so that the token itself never appears in a request URL.
 */
export function createSetup(db: Database) {
  const pendings = new Map<string, Pending>();

  function open(entry: Omit<Pending, "expiresAt">): string {
    const now = Date.now();
    for (const [key, value] of pendings) {
      if (value.expiresAt <= now) pendings.delete(key);
    }
    const context = randomBytes(24).toString("base64url");
    pendings.set(context, { ...entry, expiresAt: now + pendingLifetimeMs });
    return context;
  }

  function find(context: string | null): Pending {
    const pending = context ? pendings.get(context) : undefined;
    if (!pending || pending.expiresAt <= Date.now()) rejectRegistration();
    return pending;
  }

  const gate: RegistrationGate = {
    async resolve(context) {
      return find(context).registrant;
    },
    commit(context) {
      commitPending(db, find(context));
      if (context) pendings.delete(context);
    },
  };

  return {
    gate,
    isInstalled: () => isInstalled(db),
    /** The account signing in by password, if this handle is a person's. */
    userIdOf(name: string): string | undefined {
      return db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.handle, name))
        .get()?.id;
    },
    start({ token, handle, displayName }: SetupRequest): string {
      assertNotInstalled(db);
      const tokenHash = hashToken(token);
      assertTokenUsable(db, tokenHash, "setup");
      const registrant = { userId: newId(), handle, displayName };
      return open({ purpose: "setup", tokenHash, registrant });
    },
    /** Ends the registration with a password instead of a passkey. */
    registerPassword(context: string, passwordHash: string): Registrant {
      const pending = find(context);
      commitPassword(db, pending, passwordHash);
      pendings.delete(context);
      return pending.registrant;
    },
    startRecovery({ token }: RecoveryRequest): string {
      const tokenHash = hashToken(token);
      assertTokenUsable(db, tokenHash, "recovery");
      const registrant = soleAccount(db);
      return open({ purpose: "recovery", tokenHash, registrant });
    },
  };
}

export type Setup = ReturnType<typeof createSetup>;
