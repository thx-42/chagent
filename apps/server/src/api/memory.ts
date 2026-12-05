import {
  memoriesSchema,
  memoryPreviewSchema,
  memorySchema,
  saveMemorySchema,
} from "@chagent/shared";
import { type Context, Hono } from "hono";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import { budgets, injected, isExpired } from "../memory/memory-block.ts";
import { memoryBlock } from "../memory/memory-note.ts";
import {
  addMemory,
  forgetMemory,
  listMemories,
  type MemoryRow,
  updateMemory,
} from "../memory/memory-store.ts";
import { requireMember, type SessionEnv } from "./session.ts";
import { jsonBody } from "./validate.ts";

type MemoryContext = Context<SessionEnv>;

function param(context: MemoryContext, name: string): string {
  const value = context.req.param(name);
  if (!value) throw new AppError("NOT_FOUND", "api:errors.notFound");
  return value;
}

function human(db: Database, context: MemoryContext) {
  const workspaceId = param(context, "ws");
  const memberId = requireMember(db, context.var.userId, workspaceId).id;
  return { workspaceId, memberId };
}

function view(row: MemoryRow, kept: Set<string>, now: Date) {
  return memorySchema.parse({
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    expired: isExpired(row, now),
    injected: kept.has(row.id),
  });
}

/** One scope's memories, and which of them are in the prompt right now. */
function list(db: Database, context: MemoryContext) {
  const { workspaceId } = human(db, context);
  const owner = context.req.query("owner") || null;
  const now = new Date();
  const rows = listMemories(db, { workspaceId, ownerMemberId: owner });
  const budget = owner === null ? budgets.shared : budgets.own;
  const { kept, used } = injected(rows, budget, now);
  const ids = new Set(kept.map((row) => row.id));
  return context.json(
    memoriesSchema.parse({
      memories: rows.map((row) => view(row, ids, now)),
      usedTokens: used,
      budgetTokens: budget,
    }),
  );
}

const single = (context: MemoryContext, row: MemoryRow, status: 200 | 201) =>
  context.json(view(row, new Set(), new Date()), status);

/** The Memory tab: a human sees, corrects and erases everything (D-092). */
export function memoryRoutes(db: Database) {
  return new Hono<SessionEnv>()
    .get("/workspaces/:ws/memories", (context) => list(db, context))
    .post("/workspaces/:ws/memories", jsonBody(saveMemorySchema), (context) => {
      const { workspaceId, memberId } = human(db, context);
      const row = addMemory(
        db,
        { workspaceId, authorMemberId: memberId },
        context.req.valid("json"),
      );
      return single(context, row, 201);
    })
    .put(
      "/workspaces/:ws/memories/:id",
      jsonBody(saveMemorySchema),
      (context) => {
        const { workspaceId } = human(db, context);
        const row = updateMemory(
          db,
          workspaceId,
          param(context, "id"),
          context.req.valid("json"),
        );
        return single(context, row, 200);
      },
    )
    .delete("/workspaces/:ws/memories/:id", (context) => {
      const { workspaceId } = human(db, context);
      forgetMemory(db, workspaceId, param(context, "id"));
      return context.body(null, 204);
    })
    .get("/workspaces/:ws/memory-preview", (context) => {
      const { workspaceId } = human(db, context);
      const agentMemberId = context.req.query("agent") ?? "";
      const locale = workspaceLocale(db, workspaceId);
      return context.json(
        memoryPreviewSchema.parse({
          text: memoryBlock(db, { workspaceId, agentMemberId }, locale),
        }),
      );
    });
}
