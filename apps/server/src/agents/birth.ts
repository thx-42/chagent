import { agentAppearanceSchema, type BirthResponse } from "@chagent/shared";
import { openDm } from "../chat/dms.ts";
import { isHandleAvailable } from "../chat/handles.ts";
import type { Database } from "../db/database.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { createAgent } from "./create-agent.ts";

function placeholderHandle(db: Database, prefix: string): string {
  let index = 1;
  while (!isHandleAvailable(db, `${prefix}${index}`)) index += 1;
  return `${prefix}${index}`;
}

/**
 * Creates an agent that has no identity yet and opens the private conversation
 * where it works one out with its human.
 */
export async function giveBirth(
  db: Database,
  dataDir: string,
  input: {
    userId: string;
    workspaceId: string;
    provider: string;
    model: string;
    personal?: boolean | undefined;
  },
): Promise<BirthResponse> {
  const locale = workspaceLocale(db, input.workspaceId);
  const created = await createAgent(db, dataDir, input.workspaceId, {
    handle: placeholderHandle(
      db,
      translate(locale, "agents:birth.handlePrefix"),
    ),
    name: translate(locale, "agents:birth.name"),
    description: translate(locale, "agents:birth.description"),
    appearance: agentAppearanceSchema.parse({
      hue: Math.floor(Math.random() * 360),
      pattern: "solid",
    }),
    provider: input.provider,
    model: input.model,
    body: translate(locale, "agents:birth.body"),
    nascent: true,
    ...(input.personal && { ownerUserId: input.userId }),
  });
  const { threadId } = openDm(db, input.userId, created.id);
  return { agentId: created.id, threadId };
}
