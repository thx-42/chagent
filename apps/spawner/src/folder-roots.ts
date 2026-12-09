import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import { DriverError } from "./docker-runtime.ts";
import { errorCodeOf, messageOf } from "./folder-state.ts";
import { assertProjectId } from "./project-names.ts";

/** The file the Mac app writes: which project lives in which folder of this computer (D-196). */
export const chosenFoldersSchema = z.object({
  folders: z.record(z.string(), z.string()),
});

/** Where each project lives: a chosen folder, else `<base>/projects/<projectId>`. */
export type FolderRoots = {
  rootOf(projectId: string): string;
  chosen(projectId: string): boolean;
};

const HELP = "Reopen the folder from the Mac app, or fix that file.";

function chosenFailure(file: string, detail: string): DriverError {
  return new DriverError(
    "BAD_REQUEST",
    `Cannot use the chosen folders in "${file}": ${detail}. ${HELP}`,
  );
}

/** The project-to-folder map, read again on every call: the app may change it at any time. */
function readChosen(file: string): Record<string, string> {
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch (error) {
    if (errorCodeOf(error) === "ENOENT") return {};
    throw chosenFailure(file, `it cannot be read (${messageOf(error)})`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw chosenFailure(file, "it is not valid JSON");
  }
  const result = chosenFoldersSchema.safeParse(parsed);
  if (!result.success) {
    throw chosenFailure(
      file,
      'it must look like {"folders": {"<projectId>": "/absolute/folder"}}',
    );
  }
  return result.data.folders;
}

function folderOf(
  folders: Record<string, string>,
  projectId: string,
): string | undefined {
  const folder = folders[projectId];
  if (folder === undefined) return undefined;
  if (!isAbsolute(folder)) {
    throw new DriverError(
      "BAD_REQUEST",
      `The folder chosen for project "${projectId}" is not absolute: "${folder}". Choose it again from the Mac app.`,
    );
  }
  return folder;
}

export function folderRoots(base: string, chosenFile?: string): FolderRoots {
  const defaultRoot = (projectId: string) => join(base, "projects", projectId);
  return {
    rootOf(projectId) {
      assertProjectId(projectId);
      if (chosenFile === undefined) return defaultRoot(projectId);
      const folder = folderOf(readChosen(chosenFile), projectId);
      return folder ?? defaultRoot(projectId);
    },
    chosen(projectId) {
      assertProjectId(projectId);
      if (chosenFile === undefined) return false;
      return folderOf(readChosen(chosenFile), projectId) !== undefined;
    },
  };
}
