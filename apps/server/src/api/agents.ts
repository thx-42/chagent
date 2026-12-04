import {
  type AgentDetail,
  type AgentSummary,
  createAgentSchema,
  type Sidebar,
  type SidebarMember,
  type SidebarRoom,
  updateAgentSchema,
} from "@chagent/shared";
import { and, asc, eq } from "drizzle-orm";
import { Hono } from "hono";
import { readAgentFile } from "../agents/agent-store.ts";
import {
  createAgent,
  loadAgentForUser,
  updateAgent,
} from "../agents/create-agent.ts";
import { inChannel, readsThread } from "../chat/access.ts";
import { listRoomCategories } from "../chat/room-categories.ts";
import { roomMemberIds } from "../chat/room-members.ts";
import type { Database } from "../db/database.ts";
import { agent, channel, member, thread, user } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { toAppearance, toAvatarUrl } from "../profile/avatar.ts";
import type { RunService } from "../runs/service.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

async function listAgents(
  db: Database,
  userId: string,
): Promise<AgentSummary[]> {
  const rows = db
    .select({
      id: agent.id,
      workspaceId: agent.workspaceId,
      filePath: agent.filePath,
    })
    .from(agent)
    .innerJoin(
      member,
      and(eq(member.workspaceId, agent.workspaceId), eq(member.userId, userId)),
    )
    .orderBy(asc(agent.id))
    .all();
  return Promise.all(
    rows.map(async (row) => {
      const file = await readAgentFile(row.filePath);
      return {
        id: row.id,
        workspaceId: row.workspaceId,
        handle: file.header.handle,
        name: file.header.name,
        title: file.header.title ?? "",
        description: file.header.description,
        appearance: file.header.appearance,
        provider: file.header.provider,
        model: file.header.model,
      };
    }),
  );
}

function roomRows(
  db: Database,
  workspaceId: string,
  reader: string,
): SidebarRoom[] {
  return db
    .select()
    .from(channel)
    .where(and(eq(channel.workspaceId, workspaceId), eq(channel.kind, "room")))
    .orderBy(asc(channel.position), asc(channel.id))
    .all()
    .filter((room) => inChannel(db, room, reader))
    .map((room) => {
      const threads = db
        .select()
        .from(thread)
        .where(eq(thread.channelId, room.id))
        .orderBy(asc(thread.createdAt), asc(thread.id))
        .all()
        .filter((entry) =>
          readsThread(db, { channel: room, thread: entry }, reader),
        );
      const main = threads.find((entry) => entry.isMain);
      if (!main) {
        throw new AppError(
          "ROOM_INVALID",
          "Un salon n’a pas de conversation. Vérifiez la base de données.",
        );
      }
      return {
        id: room.id,
        name: room.name,
        description: room.description,
        mainThreadId: main.id,
        memberIds: room.restricted ? roomMemberIds(db, room.id) : null,
        principalAgentMemberId: room.principalAgentMemberId,
        categoryId: room.categoryId,
        threads: threads
          .filter((entry) => !entry.isMain)
          .map(({ id, title, temporary }) => ({
            id,
            title,
            ...(temporary && { temporary }),
          })),
      };
    });
}

async function memberRows(
  db: Database,
  workspaceId: string,
): Promise<SidebarMember[]> {
  const rows = db
    .select({
      id: member.id,
      userId: member.userId,
      agentId: member.agentId,
      userHandle: user.handle,
      userDisplayName: user.name,
      userImage: user.image,
      userAppearance: user.appearance,
      agentFilePath: agent.filePath,
    })
    .from(member)
    .leftJoin(user, eq(user.id, member.userId))
    .leftJoin(agent, eq(agent.id, member.agentId))
    .where(eq(member.workspaceId, workspaceId))
    .orderBy(asc(member.id))
    .all();
  return Promise.all(rows.map((row) => toSidebarMember(row)));
}

function appearanceOf(stored: unknown) {
  const appearance = toAppearance(stored);
  return appearance ? { appearance } : {};
}

async function toSidebarMember(row: {
  id: string;
  userId: string | null;
  agentId: string | null;
  userHandle: string | null;
  userDisplayName: string | null;
  userImage: string | null;
  userAppearance: unknown;
  agentFilePath: string | null;
}): Promise<SidebarMember> {
  if (row.userId && row.userHandle && row.userDisplayName) {
    return {
      id: row.id,
      kind: "human",
      handle: row.userHandle,
      displayName: row.userDisplayName,
      avatarUrl: toAvatarUrl(row.userImage),
      ...appearanceOf(row.userAppearance),
    };
  }
  if (row.agentId && row.agentFilePath) {
    const { header } = await readAgentFile(row.agentFilePath);
    return {
      id: row.id,
      kind: "agent",
      handle: header.handle,
      displayName: header.name,
      agentId: row.agentId,
      appearance: header.appearance,
      ...(header.title ? { title: header.title } : {}),
      description: header.description,
      ...(header.nascent && { nascent: true }),
    };
  }
  throw new AppError(
    "MEMBER_INVALID",
    "Un membre de l'espace de travail n'a ni utilisateur ni agent valide. Vérifiez la base de données.",
  );
}

async function sidebar(
  db: Database,
  workspaceId: string,
  reader: string,
): Promise<Sidebar> {
  return {
    categories: listRoomCategories(db, workspaceId),
    rooms: roomRows(db, workspaceId, reader),
    members: await memberRows(db, workspaceId),
  };
}

export async function agentDetail(
  db: Database,
  userId: string,
  agentId: string,
): Promise<AgentDetail> {
  const row = loadAgentForUser(db, userId, agentId);
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    file: await readAgentFile(row.filePath),
  };
}

export function agentRoutes(db: Database, dataDir: string, runs: RunService) {
  return new Hono<SessionEnv>()
    .get("/agents", async (context) =>
      context.json({
        agents: await listAgents(db, context.var.userId),
      }),
    )
    .get("/agents/:id", async (context) =>
      context.json(
        await agentDetail(db, context.var.userId, context.req.param("id")),
      ),
    )
    .put("/agents/:id", jsonBody(updateAgentSchema), async (context) =>
      context.json(
        await updateAgent(
          db,
          context.var.userId,
          context.req.param("id"),
          context.req.valid("json"),
        ),
      ),
    )
    .post(
      "/workspaces/:ws/agents",
      jsonBody(createAgentSchema),
      async (context) => {
        const workspaceId = context.req.param("ws");
        requireMember(db, context.var.userId, workspaceId);
        const created = await createAgent(
          db,
          dataDir,
          workspaceId,
          context.req.valid("json"),
        );
        // The first agent opens #général by introducing itself.
        if (created.threadId) runs.respond(created.threadId);
        return context.json(created, 201);
      },
    )
    .get("/workspaces/:ws/sidebar", async (context) => {
      const workspaceId = context.req.param("ws");
      const reader = requireMember(db, context.var.userId, workspaceId);
      return context.json(await sidebar(db, workspaceId, reader.id));
    });
}
