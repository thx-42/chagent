import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq, sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { AppError } from "../errors.ts";
import { type Database, openDatabase } from "./database.ts";
import { newId } from "./id.ts";
import * as schema from "./schema.ts";
import { createTestDatabase } from "./testing.ts";

async function withDatabase<T>(
  run: (db: Database, filePath: string) => T | Promise<T>,
): Promise<T> {
  const testDb = await createTestDatabase();
  try {
    return await run(testDb.db, testDb.filePath);
  } finally {
    await testDb.cleanup();
  }
}

function seedConversation(db: Database, workspaceId: string) {
  db.insert(schema.workspace)
    .values({
      id: workspaceId,
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "UTC",
      createdAt: new Date(),
    })
    .run();
  const channelId = newId();
  db.insert(schema.channel)
    .values({ id: channelId, workspaceId, kind: "room", name: "général" })
    .run();
  const threadId = newId();
  db.insert(schema.thread)
    .values({
      id: threadId,
      channelId,
      title: "Bienvenue",
      createdByMemberId: newId(),
      createdAt: new Date(),
    })
    .run();
  db.insert(schema.message)
    .values({
      id: newId(),
      threadId,
      authorMemberId: newId(),
      bodyMd: "Bonjour",
      createdAt: new Date(),
    })
    .run();
  return { channelId, threadId };
}

test("opens with WAL and foreign keys enforced", async () => {
  await withDatabase((db) => {
    const journal = db.get<{ journal_mode: string }>(sql`pragma journal_mode`);
    const foreignKeys = db.get<{ foreign_keys: number }>(
      sql`pragma foreign_keys`,
    );
    expect(journal?.journal_mode).toBe("wal");
    expect(foreignKeys?.foreign_keys).toBe(1);
  });
});

test("keeps data across a close and reopen", async () => {
  const directory = await mkdtemp(join(tmpdir(), "chagent-test-"));
  try {
    const filePath = join(directory, "chagent.db");
    const id = newId();
    const first = openDatabase(filePath);
    first.db
      .insert(schema.workspace)
      .values({
        id,
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })
      .run();
    first.close();

    const reopened = openDatabase(filePath);
    try {
      const row = reopened.db
        .select()
        .from(schema.workspace)
        .where(eq(schema.workspace.id, id))
        .get();
      expect(row?.name).toBe("Maison");
    } finally {
      reopened.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("refuses a duplicate handle", async () => {
  await withDatabase((db) => {
    db.insert(schema.handle)
      .values({ handle: "minou", agentId: newId() })
      .run();
    expect(() =>
      db
        .insert(schema.handle)
        .values({ handle: "minou", userId: newId() })
        .run(),
    ).toThrow();
  });
});

test("refuses a member with both a user and an agent", async () => {
  await withDatabase((db) => {
    const workspaceId = newId();
    db.insert(schema.workspace)
      .values({
        id: workspaceId,
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })
      .run();
    expect(() =>
      db
        .insert(schema.member)
        .values({
          id: newId(),
          workspaceId,
          userId: newId(),
          agentId: newId(),
          role: "member",
        })
        .run(),
    ).toThrow();
  });
});

test("deleting a workspace cascades to channels, threads and messages", async () => {
  await withDatabase((db) => {
    const workspaceId = newId();
    seedConversation(db, workspaceId);

    db.delete(schema.workspace)
      .where(eq(schema.workspace.id, workspaceId))
      .run();

    expect(db.select().from(schema.channel).all()).toHaveLength(0);
    expect(db.select().from(schema.thread).all()).toHaveLength(0);
    expect(db.select().from(schema.message).all()).toHaveLength(0);
  });
});

test("increments event sequence", async () => {
  await withDatabase((db) => {
    const workspaceId = newId();
    seedConversation(db, workspaceId);
    for (const type of ["thread.created", "message.created"] as const) {
      db.insert(schema.event)
        .values({
          workspaceId,
          type,
          payloadJson: {},
          createdAt: new Date(),
        })
        .run();
    }
    const seqs = db
      .select({ seq: schema.event.seq })
      .from(schema.event)
      .all()
      .map((row) => row.seq);
    expect(seqs[1]).toBeGreaterThan(seqs[0] ?? 0);
  });
});

test("reports an impossible path as DATABASE_OPEN_FAILED", () => {
  const open = () => openDatabase("/dev/null/chagent.db");
  expect(open).toThrow(AppError);
  try {
    open();
  } catch (error) {
    expect(error).toMatchObject({ code: "DATABASE_OPEN_FAILED" });
  }
});
