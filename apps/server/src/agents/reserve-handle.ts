import { isHandleAvailable } from "../chat/handles.ts";
import type { Database } from "../db/database.ts";
import { AppError } from "../errors.ts";

// Handles whose file is being written: a second request must not overwrite it,
// then delete it when its own insert fails.
const reserved = new Set<string>();

/** Runs `use` while nobody else can take the handle. */
export async function withReservedHandle<T>(
  db: Database,
  name: string,
  use: () => Promise<T>,
): Promise<T> {
  if (!isHandleAvailable(db, name) || reserved.has(name)) {
    throw new AppError(
      "HANDLE_TAKEN",
      `Le handle « ${name} » est déjà utilisé. Choisissez-en un autre.`,
    );
  }
  reserved.add(name);
  try {
    return await use();
  } finally {
    reserved.delete(name);
  }
}
