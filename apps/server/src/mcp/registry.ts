import type { RegistryEntry } from "@chagent/shared";
import { asc, count, max, ne, sql } from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { Logger } from "pino";
import { z } from "zod";
import type { Database } from "../db/database.ts";
import { mcpRegistry } from "../db/mcp-schema.ts";

const pageLimit = 100;
/** A guard against a looping cursor, well above the registry’s size. */
const maxPages = 2000;
const syncEveryMs = 24 * 60 * 60 * 1000;
const defaultSearchLimit = 30;

export type RegistrySyncOptions = {
  baseUrl: string;
  fetch?: typeof fetch;
  logger: Pick<Logger, "info" | "warn">;
};

const remoteSchema = z.object({ type: z.string(), url: z.url() });

const packageSchema = z.object({
  registryType: z.string(),
  identifier: z.string(),
  transport: z.object({ type: z.string() }).optional(),
});

const serverSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  title: z.string().optional(),
  version: z.string(),
  remotes: z.array(remoteSchema).optional(),
  packages: z.array(packageSchema).optional(),
});

const entrySchema = z.object({
  server: serverSchema,
  _meta: z
    .object({
      "io.modelcontextprotocol.registry/official": z
        .object({ status: z.string() })
        .optional(),
    })
    .optional(),
});

/** Unknown fields are stripped: a registry page may grow fields we ignore. */
const pageSchema = z.object({
  servers: z.array(z.unknown()),
  metadata: z
    .object({ nextCursor: z.string().optional(), count: z.number().optional() })
    .optional(),
});

type RegistryServer = z.infer<typeof serverSchema>;
type RegistryRow = typeof mcpRegistry.$inferInsert;

function installOf(
  server: RegistryServer,
): RegistryEntry["install"] | undefined {
  if (server.remotes?.some((remote) => remote.url)) return "remote";
  const found = server.packages?.find(
    (entry) =>
      entry.transport?.type === "stdio" &&
      (entry.registryType === "npm" || entry.registryType === "pypi"),
  );
  return found?.registryType === "npm" || found?.registryType === "pypi"
    ? found.registryType
    : undefined;
}

function statusOf(entry: z.infer<typeof entrySchema>): string | undefined {
  return entry._meta?.["io.modelcontextprotocol.registry/official"]?.status;
}

function toRow(
  entry: z.infer<typeof entrySchema>,
  now: Date,
): RegistryRow | undefined {
  if (statusOf(entry) === "deleted") return undefined;
  if (!installOf(entry.server)) return undefined;
  return {
    name: entry.server.name,
    version: entry.server.version,
    title: entry.server.title ?? null,
    description: entry.server.description,
    server: entry.server,
    syncedAt: now,
  };
}

function pageUrl(baseUrl: string, cursor: string | undefined): string {
  const url = new URL("/v0.1/servers", baseUrl);
  url.searchParams.set("limit", String(pageLimit));
  url.searchParams.set("version", "latest");
  if (cursor) url.searchParams.set("cursor", cursor);
  return url.href;
}

async function readPage(
  request: typeof fetch,
  url: string,
): Promise<z.infer<typeof pageSchema>> {
  const response = await request(url, {
    headers: { "user-agent": "chagent", accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`MCP registry answered ${response.status} for ${url}`);
  }
  const parsed = pageSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error(`MCP registry returned an unreadable page at ${url}`);
  }
  return parsed.data;
}

/** Reads every page, keeping installable entries; unreadable ones are skipped. */
async function collectRows(
  options: RegistrySyncOptions,
  now: Date,
): Promise<Map<string, RegistryRow>> {
  const request = options.fetch ?? fetch;
  const rows = new Map<string, RegistryRow>();
  let cursor: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const data = await readPage(request, pageUrl(options.baseUrl, cursor));
    let skipped = 0;
    for (const value of data.servers) {
      const entry = entrySchema.safeParse(value);
      if (!entry.success) {
        skipped += 1;
        continue;
      }
      const row = toRow(entry.data, now);
      if (row) rows.set(row.name, row);
    }
    if (skipped > 0) {
      options.logger.warn({ skipped, page }, "MCP registry entries unreadable");
    }
    cursor = data.metadata?.nextCursor;
    if (!cursor) break;
  }
  // Truncating here would delete entries we simply did not read.
  if (cursor) throw new Error(`MCP registry has more than ${maxPages} pages`);
  return rows;
}

/** SQLite limits the values of one statement: the registry has thousands. */
const insertChunk = 500;

function store(db: Database, rows: RegistryRow[], now: Date): number {
  return db.transaction((tx) => {
    for (let start = 0; start < rows.length; start += insertChunk) {
      tx.insert(mcpRegistry)
        .values(rows.slice(start, start + insertChunk))
        .onConflictDoUpdate({
          target: mcpRegistry.name,
          set: {
            version: sql`excluded."version"`,
            title: sql`excluded."title"`,
            description: sql`excluded."description"`,
            server: sql`excluded."server_json"`,
            syncedAt: sql`excluded."synced_at"`,
          },
        })
        .run();
    }
    // Everything seen carries this sync's date; the rest is gone.
    return tx.delete(mcpRegistry).where(ne(mcpRegistry.syncedAt, now)).run()
      .changes;
  });
}

/** Full sync: upsert what was seen, delete everything else, in one transaction. */
export async function syncRegistry(
  db: Database,
  options: RegistrySyncOptions,
): Promise<{ saved: number; removed: number }> {
  const now = new Date();
  const rows = [...(await collectRows(options, now)).values()];
  const removed = store(db, rows, now);
  options.logger.info(
    { saved: rows.length, removed },
    "MCP registry synchronized",
  );
  return { saved: rows.length, removed };
}

function searchPattern(query: string): string {
  return `%${query.trim().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

function likeAll(column: AnySQLiteColumn, pattern: string) {
  return sql`lower(${column}) LIKE lower(${pattern}) ESCAPE '\\'`;
}

function anyMatch(pattern: string) {
  return sql`(${likeAll(mcpRegistry.name, pattern)} OR ${likeAll(
    mcpRegistry.title,
    pattern,
  )} OR ${likeAll(mcpRegistry.description, pattern)})`;
}

function titleOrNameMatch(pattern: string) {
  return sql`(${likeAll(mcpRegistry.name, pattern)} OR ${likeAll(
    mcpRegistry.title,
    pattern,
  )})`;
}

function toEntry(
  row: typeof mcpRegistry.$inferSelect,
): RegistryEntry | undefined {
  const server = serverSchema.safeParse(row.server);
  const install = server.success ? installOf(server.data) : undefined;
  if (!install) return undefined;
  return {
    name: row.name,
    title: row.title ?? row.name,
    description: row.description,
    version: row.version,
    install,
    publisher: row.name.split("/")[0] ?? row.name,
  };
}

export function searchRegistry(
  db: Database,
  query: string,
  limit = defaultSearchLimit,
): RegistryEntry[] {
  const pattern = searchPattern(query);
  return db
    .select()
    .from(mcpRegistry)
    .where(anyMatch(pattern))
    .orderBy(
      sql`CASE WHEN ${titleOrNameMatch(pattern)} THEN 0 ELSE 1 END`,
      asc(mcpRegistry.name),
    )
    .limit(limit)
    .all()
    .flatMap((row) => {
      const entry = toEntry(row);
      return entry ? [entry] : [];
    });
}

function lastSync(db: Database): Date | null {
  const row = db
    .select({ at: max(mcpRegistry.syncedAt) })
    .from(mcpRegistry)
    .get();
  return row?.at ?? null;
}

/** Syncs once at startup when stale, then daily; failures never stop the server. */
export function startRegistrySync(
  db: Database,
  options: RegistrySyncOptions,
): { stop(): void } {
  let running = false;
  const run = (): void => {
    if (running) return;
    running = true;
    void syncRegistry(db, options)
      .catch((error: unknown) => {
        options.logger.warn({ err: error }, "MCP registry sync failed");
      })
      .finally(() => {
        running = false;
      });
  };
  const at = lastSync(db);
  if (at === null || Date.now() - at.getTime() > syncEveryMs) run();
  const timer = setInterval(run, syncEveryMs);
  timer.unref();
  return { stop: () => clearInterval(timer) };
}

/** When the local copy was last synced, as an ISO date, or null when empty. */
export function registrySyncedAt(db: Database): string | null {
  return lastSync(db)?.toISOString() ?? null;
}

/** How many entries the local copy holds, for the search route's total. */
export function countRegistry(db: Database, query: string): number {
  return (
    db
      .select({ value: count() })
      .from(mcpRegistry)
      .where(anyMatch(searchPattern(query)))
      .get()?.value ?? 0
  );
}
