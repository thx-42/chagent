import {
  agentSecretNameSchema,
  agentSecretsSchema,
  agentSecretViewSchema,
  saveAgentSecretSchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import {
  agentSecretRows,
  agentSecretView,
  deleteAgentSecret,
  saveAgentSecret,
} from "../secrets/agent-secrets.ts";
import type { createVault } from "../vault/vault.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type Vault = ReturnType<typeof createVault>;
type SecretContext = Context<SessionEnv>;

function placeOf(db: Database, context: SecretContext) {
  const workspaceId = context.req.param("ws");
  if (!workspaceId) throw new AppError("NOT_FOUND", "api:errors.notFound");
  const member = requireMember(db, context.var.userId, workspaceId);
  return { workspaceId, memberId: member.id };
}

function nameOf(context: SecretContext): string {
  const name = agentSecretNameSchema.safeParse(context.req.param("name"));
  if (!name.success) {
    throw new AppError("INVALID_SECRET_NAME", "api:errors.secretName");
  }
  return name.data;
}

/**
 * ⚙ › Vault (D-096): the logins a human keeps for the agents. A value goes
 * in and never comes back out.
 */
export function agentSecretRoutes(db: Database, vault: Vault) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/agent-secrets", (context) => {
      const { workspaceId } = placeOf(db, context);
      const secrets = agentSecretRows(db, workspaceId).map(agentSecretView);
      return context.json(agentSecretsSchema.parse({ secrets }));
    })
    .put(
      "/workspaces/:ws/agent-secrets/:name",
      jsonBody(saveAgentSecretSchema),
      (context) => {
        const place = placeOf(db, context);
        const row = saveAgentSecret(
          { db, vault },
          { ...place, name: nameOf(context) },
          context.req.valid("json"),
        );
        return context.json(agentSecretViewSchema.parse(agentSecretView(row)));
      },
    )
    .delete("/workspaces/:ws/agent-secrets/:name", (context) => {
      const { workspaceId } = placeOf(db, context);
      deleteAgentSecret({ db, vault }, workspaceId, nameOf(context));
      return context.body(null, 204);
    });
}
