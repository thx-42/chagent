import { randomUUID } from "node:crypto";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename } from "node:path";
import type { ChosenFolder, PickedFolder } from "@chagent/shared";
import { z } from "zod";

/** The file chagent-node reads: which project lives in which folder (D-196). */
const chosenFoldersSchema = z.object({
  folders: z.record(z.string(), z.string()),
});

/** `/Users/teo/Code/x` reads `~/Code/x`. */
export function shownPath(path: string, home = homedir()): string {
  return path === home || path.startsWith(`${home}/`)
    ? `~${path.slice(home.length)}`
    : path;
}

export class FolderError extends Error {
  readonly code: "ticket" | "not-folder";

  constructor(code: "ticket" | "not-folder") {
    super(code);
    this.code = code;
  }
}

/**
 * The folders the person gave to projects. Only they choose one, by the native
 * picker or a drop: the instance never names a path, it only gets a ticket.
 */
export class ChosenFolders {
  readonly #file: string;
  /** Picked folders waiting for their project, by ticket. */
  readonly #picked = new Map<string, string>();

  constructor(file: string) {
    this.#file = file;
  }

  /** A ticket for a folder the person just picked or dropped. */
  async pick(path: string): Promise<PickedFolder> {
    const found = await stat(path).catch(() => undefined);
    if (found === undefined || !found.isDirectory()) {
      throw new FolderError("not-folder");
    }
    const ticket = randomUUID();
    this.#picked.set(ticket, path);
    return { ticket, name: basename(path), path: shownPath(path) };
  }

  async attach(ticket: string, projectId: string): Promise<void> {
    const path = this.#picked.get(ticket);
    if (path === undefined) throw new FolderError("ticket");
    this.#picked.delete(ticket);
    const folders = await this.#read();
    await this.#write({ ...folders, [projectId]: path });
  }

  async forget(projectId: string): Promise<void> {
    const { [projectId]: _gone, ...rest } = await this.#read();
    await this.#write(rest);
  }

  async pathOf(projectId: string): Promise<string | undefined> {
    return (await this.#read())[projectId];
  }

  async list(): Promise<ChosenFolder[]> {
    return Object.entries(await this.#read()).map(([projectId, path]) => ({
      projectId,
      path: shownPath(path),
      name: basename(path),
    }));
  }

  async #read(): Promise<Record<string, string>> {
    const raw = await readFile(this.#file, "utf8").catch((error: unknown) => {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return undefined;
      }
      throw error;
    });
    if (raw === undefined) return {};
    return chosenFoldersSchema.parse(JSON.parse(raw)).folders;
  }

  /** Written whole then renamed: chagent-node never reads half a file. */
  async #write(folders: Record<string, string>): Promise<void> {
    const temporary = `${this.#file}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify({ folders })}\n`, {
      mode: 0o600,
    });
    await rename(temporary, this.#file);
  }
}
