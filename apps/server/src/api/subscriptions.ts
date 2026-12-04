import { mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import {
  type ConnectClaude,
  connectClaudeSchema,
  providerSchema,
} from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { provider } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import type { ClaudeAccess } from "../providers/claude/access.ts";
import type { createVault } from "../vault/vault.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Vault = ReturnType<typeof createVault>;
type SubscriptionContext = Context<SessionEnv>;

export function subscriptionDir(dataDir: string, providerId: string): string {
  return join(dataDir, "subscriptions", providerId);
}

function requiredParam(context: SubscriptionContext, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "Ressource introuvable.");
  return value;
}

async function connectClaude(
  db: Database,
  vault: Vault,
  dataDir: string,
  claude: ClaudeAccess,
  context: SubscriptionContext,
  input: ConnectClaude,
) {
  const workspaceId = requiredParam(context, "ws");
  requireMember(db, context.var.userId, workspaceId);
  const duplicate = db
    .select({ id: provider.id })
    .from(provider)
    .where(
      and(eq(provider.workspaceId, workspaceId), eq(provider.name, "claude")),
    )
    .get();
  if (duplicate) {
    throw new AppError(
      "PROVIDER_EXISTS",
      "Un abonnement Claude est déjà connecté. Déconnectez-le d'abord.",
    );
  }
  const id = newId();
  const configDir = subscriptionDir(dataDir, id);
  await mkdir(configDir, { recursive: true, mode: 0o700 });
  try {
    await claude.verify({ configDir, token: input.token });
  } catch (cause) {
    await rm(configDir, { recursive: true, force: true });
    throw cause;
  }
  const secretName = `provider_${id.replaceAll("-", "")}`;
  const apiKeyRef = vault.set(workspaceId, secretName, input.token);
  try {
    db.insert(provider)
      .values({
        id,
        workspaceId,
        preset: "claude",
        name: "claude",
        baseUrl: "",
        apiKeyRef,
      })
      .run();
  } catch (cause) {
    vault.remove(workspaceId, secretName);
    await rm(configDir, { recursive: true, force: true });
    throw cause;
  }
  const created = providerSchema.parse({
    id,
    preset: "claude",
    name: "claude",
    baseUrl: "",
    apiKeyRef,
  });
  return context.json(created, 201);
}

export function subscriptionRoutes(
  db: Database,
  vault: Vault,
  dataDir: string,
  claude: ClaudeAccess,
): Hono<SessionEnv> {
  return new Hono<SessionEnv>().post(
    "/workspaces/:ws/subscriptions/claude",
    jsonBody(connectClaudeSchema),
    (context) =>
      connectClaude(
        db,
        vault,
        dataDir,
        claude,
        context,
        context.req.valid("json"),
      ),
  );
}
