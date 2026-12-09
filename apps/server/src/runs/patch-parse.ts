import { projectPathSchema } from "@chagent/shared";
import { AppError } from "../errors.ts";

/**
 * The patch format GPT models are trained on (D-141): `*** Begin Patch`,
 * then files added, deleted or updated (and moved), then `*** End Patch`.
 * No maintained library parses it on its own (D-158): this reader is strict.
 */

/** One `@@` part of an update: lines to find, and what replaces them. */
export type PatchChunk = {
  /** The text after `@@`: a line to reach before looking for the part. */
  anchor: string | undefined;
  oldLines: string[];
  newLines: string[];
  /** `*** End of File`: the part must end the file. */
  atEnd: boolean;
};

export type PatchOperation =
  | { kind: "add"; path: string; content: string }
  | { kind: "delete"; path: string }
  | {
      kind: "update";
      path: string;
      moveTo: string | undefined;
      chunks: PatchChunk[];
    };

const begin = "*** Begin Patch";
const end = "*** End Patch";
const addFile = "*** Add File: ";
const deleteFile = "*** Delete File: ";
const updateFile = "*** Update File: ";
const moveTo = "*** Move to: ";
const endOfFile = "*** End of File";

const invalid = (line: number, text: string) =>
  new AppError("PATCH_INVALID", "runs:errors.patchInvalid", {
    params: { line, text: text.slice(0, 200) },
  });

function pathOf(raw: string, line: number): string {
  const path = raw.trim();
  if (!projectPathSchema.safeParse(path).success) {
    throw new AppError("PATCH_INVALID", "runs:errors.patchPath", {
      params: { line, path },
    });
  }
  return path;
}

/** Where the reading of the patch is. */
class Cursor {
  index = 0;
  readonly lines: string[];
  constructor(lines: string[]) {
    this.lines = lines;
  }
  get line(): string | undefined {
    return this.lines[this.index];
  }
  /** One-based, for messages. */
  get number(): number {
    return this.index + 1;
  }
  isHeader(): boolean {
    const line = this.line;
    return line === undefined || line.startsWith("*** ");
  }
}

function readAdd(cursor: Cursor, path: string): PatchOperation {
  const lines: string[] = [];
  while (!cursor.isHeader()) {
    const line = cursor.line ?? "";
    if (!line.startsWith("+")) throw invalid(cursor.number, line);
    lines.push(line.slice(1));
    cursor.index += 1;
  }
  const content = lines.length === 0 ? "" : `${lines.join("\n")}\n`;
  return { kind: "add", path, content };
}

/** One `@@` part; the first one may come without its `@@` line. */
function readChunk(cursor: Cursor): PatchChunk {
  const chunk: PatchChunk = {
    anchor: undefined,
    oldLines: [],
    newLines: [],
    atEnd: false,
  };
  const header = cursor.line ?? "";
  if (header === "@@" || header.startsWith("@@ ")) {
    const anchor = header.slice(2).trim();
    chunk.anchor = anchor === "" ? undefined : anchor;
    cursor.index += 1;
  }
  while (!cursor.isHeader() && !(cursor.line ?? "").startsWith("@@")) {
    const line = cursor.line ?? "";
    const mark = line[0] ?? " ";
    const text = line.slice(1);
    if (mark === " " || line === "") {
      chunk.oldLines.push(text);
      chunk.newLines.push(text);
    } else if (mark === "-") chunk.oldLines.push(text);
    else if (mark === "+") chunk.newLines.push(text);
    else throw invalid(cursor.number, line);
    cursor.index += 1;
  }
  if (cursor.line === endOfFile) {
    chunk.atEnd = true;
    cursor.index += 1;
  }
  if (chunk.oldLines.length === 0 && chunk.newLines.length === 0) {
    throw invalid(cursor.number, header);
  }
  return chunk;
}

function readUpdate(cursor: Cursor, path: string): PatchOperation {
  let target: string | undefined;
  if (cursor.line?.startsWith(moveTo)) {
    target = pathOf(cursor.line.slice(moveTo.length), cursor.number);
    cursor.index += 1;
  }
  const chunks: PatchChunk[] = [];
  while (!cursor.isHeader()) chunks.push(readChunk(cursor));
  if (chunks.length === 0 && target === undefined) {
    throw invalid(cursor.number, cursor.line ?? "");
  }
  return { kind: "update", path, moveTo: target, chunks };
}

function readOperation(cursor: Cursor): PatchOperation {
  const line = cursor.line ?? "";
  const number = cursor.number;
  cursor.index += 1;
  if (line.startsWith(addFile)) {
    return readAdd(cursor, pathOf(line.slice(addFile.length), number));
  }
  if (line.startsWith(deleteFile)) {
    return {
      kind: "delete",
      path: pathOf(line.slice(deleteFile.length), number),
    };
  }
  if (line.startsWith(updateFile)) {
    return readUpdate(cursor, pathOf(line.slice(updateFile.length), number));
  }
  throw invalid(number, line);
}

/** The operations of a patch, or an error that names the faulty line. */
export function parsePatch(text: string): PatchOperation[] {
  const lines = text.replace(/\r\n/g, "\n").trim().split("\n");
  const cursor = new Cursor(lines);
  if (lines[0]?.trim() !== begin) throw invalid(1, lines[0] ?? "");
  if (lines.at(-1)?.trim() !== end) {
    throw invalid(lines.length, lines.at(-1) ?? "");
  }
  cursor.lines.pop();
  cursor.index = 1;
  const operations: PatchOperation[] = [];
  while (cursor.line !== undefined) operations.push(readOperation(cursor));
  if (operations.length === 0) throw invalid(1, begin);
  const touched = operations.flatMap((operation) =>
    operation.kind === "update" && operation.moveTo
      ? [operation.path, operation.moveTo]
      : [operation.path],
  );
  const twice = touched.find((path, index) => touched.indexOf(path) !== index);
  if (twice !== undefined) {
    throw new AppError("PATCH_INVALID", "runs:errors.patchTwice", {
      params: { path: twice },
    });
  }
  return operations;
}
