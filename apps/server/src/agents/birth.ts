import { agentAppearanceSchema, type BirthResponse } from "@chagent/shared";
import { openDm } from "../chat/dms.ts";
import { isHandleAvailable } from "../chat/handles.ts";
import type { Database } from "../db/database.ts";
import { createAgent } from "./create-agent.ts";

function placeholderHandle(db: Database): string {
  let index = 1;
  while (!isHandleAvailable(db, `nouveau${index}`)) index += 1;
  return `nouveau${index}`;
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
  },
): Promise<BirthResponse> {
  const created = await createAgent(db, dataDir, input.workspaceId, {
    handle: placeholderHandle(db),
    name: "Nouvel agent",
    description: "En train de se configurer",
    appearance: agentAppearanceSchema.parse({
      hue: Math.floor(Math.random() * 360),
      pattern: "solid",
    }),
    provider: input.provider,
    model: input.model,
    body: "Tu es un nouvel agent de ce workspace, pas encore configuré.\n",
    nascent: true,
  });
  const { threadId } = openDm(db, input.userId, created.id);
  return { agentId: created.id, threadId };
}
