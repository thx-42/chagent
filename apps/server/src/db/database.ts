import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import BetterSqlite3 from "better-sqlite3";
import {
  type BetterSQLite3Database,
  drizzle,
} from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { AppError } from "../errors.ts";
import * as schema from "./schema.ts";

export type Database = BetterSQLite3Database<typeof schema>;

const migrationsFolder = fileURLToPath(
  new URL("../../drizzle/", import.meta.url),
);

export function openDatabase(filePath: string): {
  db: Database;
  close(): void;
} {
  let sqlite: BetterSqlite3.Database | undefined;
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    sqlite = new BetterSqlite3(filePath);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    sqlite.pragma("busy_timeout = 5000");
    const db = drizzle(sqlite, { schema });
    migrate(db, { migrationsFolder });
    return {
      db,
      close: () => {
        if (sqlite?.open) sqlite.close();
      },
    };
  } catch (error) {
    if (sqlite?.open) sqlite.close();
    throw new AppError(
      "DATABASE_OPEN_FAILED",
      `Impossible d'ouvrir la base de données dans « ${filePath} ». Vérifiez que le dossier existe et qu'il est accessible en écriture.`,
      { cause: error },
    );
  }
}
