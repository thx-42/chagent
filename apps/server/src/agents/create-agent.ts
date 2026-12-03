import { rm } from "node:fs/promises";
import type {
  AgentDetail,
  AgentFile,
  CreateAgent,
  CreateAgentResponse,
  UpdateAgent,
} from "@chagent/shared";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import {
  agent,
  channel,
  handle,
  member,
  provider,
  thread,
} from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { agentFilePath, readAgentFile, writeAgentFile } from "./agent-store.ts";

type AgentRow = {
  id: string;
  workspaceId: string;
  handle: string;
  filePath: string;
};

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

function assertProvider(db: Database, workspaceId: string, name: string): void {
  const found = db
    .select({ id: provider.id })
    .from(provider)
    .where(and(eq(provider.workspaceId, workspaceId), eq(provider.name, name)))
    .get();
  if (!found) {
    throw new AppError(
      "UNKNOWN_PROVIDER",
      `Le fournisseur « ${name} » n'existe pas dans cet espace de travail. Choisissez un fournisseur configuré.`,
    );
  }
}

export function loadAgentForUser(
  db: Database,
  userId: string,
  agentId: string,
): AgentRow {
  const row = db
    .select({
      id: agent.id,
      workspaceId: agent.workspaceId,
      handle: agent.handle,
      filePath: agent.filePath,
    })
    .from(agent)
    .innerJoin(
      member,
      and(eq(member.workspaceId, agent.workspaceId), eq(member.userId, userId)),
    )
    .where(eq(agent.id, agentId))
    .get();
  if (!row) {
    throw new AppError("NOT_FOUND", "Agent introuvable.");
  }
  return row;
}

async function discardFile(filePath: string, cause: unknown): Promise<never> {
  try {
    await rm(filePath, { force: true });
  } catch (cleanupError) {
    throw new AppError(
      "AGENT_CREATE_FAILED",
      "L'agent n'a pas pu être enregistré et son fichier n'a pas pu être supprimé. Vérifiez les droits du dossier de données.",
      { cause: new AggregateError([cause, cleanupError]) },
    );
  }
  throw new AppError(
    "AGENT_CREATE_FAILED",
    "L'agent n'a pas pu être enregistré. Réessayez ; si le problème persiste, consultez le journal du serveur.",
    { cause },
  );
}

function createWorkspaceRoom(
  db: Transaction,
  workspaceId: string,
  memberId: string,
): { channelId: string; threadId: string } {
  const channelId = newId();
  const threadId = newId();
  db.insert(channel)
    .values({
      id: channelId,
      workspaceId,
      kind: "room",
      name: "général",
      principalAgentMemberId: memberId,
    })
    .run();
  db.insert(thread)
    .values({
      id: threadId,
      channelId,
      title: "Bienvenue",
      createdByMemberId: memberId,
      createdAt: new Date(),
    })
    .run();
  return { channelId, threadId };
}

async function writeAndInsert(
  db: Database,
  dataDir: string,
  workspaceId: string,
  input: CreateAgent,
): Promise<CreateAgentResponse> {
  assertProvider(db, workspaceId, input.provider);

  const id = newId();
  const filePath = agentFilePath(dataDir, workspaceId, input.handle);
  const file: AgentFile = {
    header: {
      handle: input.handle,
      provider: input.provider,
      model: input.model,
      name: input.name,
      description: input.description,
      appearance: input.appearance,
    },
    body: input.body,
  };
  await writeAgentFile(filePath, file);

  try {
    return db.transaction((tx) => {
      const memberId = newId();
      tx.insert(handle).values({ handle: input.handle, agentId: id }).run();
      tx.insert(agent)
        .values({ id, workspaceId, handle: input.handle, filePath })
        .run();
      tx.insert(member)
        .values({ id: memberId, workspaceId, agentId: id, role: "agent" })
        .run();
      const hasRoom = tx
        .select({ id: channel.id })
        .from(channel)
        .where(
          and(eq(channel.workspaceId, workspaceId), eq(channel.kind, "room")),
        )
        .get();
      if (hasRoom) return { id };
      return { id, ...createWorkspaceRoom(tx, workspaceId, memberId) };
    });
  } catch (cause) {
    return discardFile(filePath, cause);
  }
}

// Handles whose file is being written: a second request must not overwrite it,
// then delete it when its own insert fails.
const beingCreated = new Set<string>();

function assertHandleFree(db: Database, name: string): void {
  const taken = db
    .select({ handle: handle.handle })
    .from(handle)
    .where(eq(handle.handle, name))
    .get();
  if (taken || beingCreated.has(name)) {
    throw new AppError(
      "HANDLE_TAKEN",
      `Le handle « ${name} » est déjà utilisé. Choisissez-en un autre.`,
    );
  }
}

export async function createAgent(
  db: Database,
  dataDir: string,
  workspaceId: string,
  input: CreateAgent,
): Promise<CreateAgentResponse> {
  assertHandleFree(db, input.handle);
  beingCreated.add(input.handle);
  try {
    return await writeAndInsert(db, dataDir, workspaceId, input);
  } finally {
    beingCreated.delete(input.handle);
  }
}

function updatedFile(current: AgentFile, input: UpdateAgent): AgentFile {
  return {
    header: {
      ...current.header,
      name: input.name,
      description: input.description,
      appearance: input.appearance,
      provider: input.provider,
      model: input.model,
    },
    body: input.body,
  };
}

export async function updateAgent(
  db: Database,
  userId: string,
  agentId: string,
  input: UpdateAgent,
): Promise<AgentDetail> {
  const row = loadAgentForUser(db, userId, agentId);
  assertProvider(db, row.workspaceId, input.provider);
  const file = updatedFile(await readAgentFile(row.filePath), input);
  await writeAgentFile(row.filePath, file);
  return { id: row.id, workspaceId: row.workspaceId, file };
}
