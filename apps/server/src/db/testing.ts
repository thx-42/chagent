import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Database, openDatabase } from "./database.ts";

export async function createTestDatabase(): Promise<{
  db: Database;
  filePath: string;
  cleanup(): Promise<void>;
}> {
  const directory = await mkdtemp(join(tmpdir(), "chagent-test-"));
  const filePath = join(directory, "chagent.db");
  const { db, close } = openDatabase(filePath);
  return {
    db,
    filePath,
    async cleanup() {
      close();
      await rm(directory, { recursive: true, force: true });
    },
  };
}
