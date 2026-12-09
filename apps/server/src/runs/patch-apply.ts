import type { Locale } from "@chagent/shared";
import type { ComputerAccess } from "../computers/access.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { shellQuote } from "../projects/project-clone.ts";
import { type PatchChunk, parsePatch } from "./patch-parse.ts";
import { plain, type ToolOutcome } from "./tool-outcome.ts";

const maxBytes = 1_000_000;

const notFound = (path: string, lines: string[]) =>
  new AppError("PATCH_MISMATCH", "runs:errors.patchMismatch", {
    params: { path, lines: lines.join("\n").slice(0, 500) },
  });

/** Where `wanted` appears in `lines`, from `from`, as is. */
function findLines(
  lines: string[],
  wanted: string[],
  from: number,
  atEnd: boolean,
): number {
  const last = lines.length - wanted.length;
  if (atEnd) {
    const fits = last >= from && wanted.every((w, i) => lines[last + i] === w);
    return fits ? last : -1;
  }
  for (let start = from; start <= last; start += 1) {
    if (wanted.every((line, offset) => lines[start + offset] === line)) {
      return start;
    }
  }
  return -1;
}

/**
 * The file once its parts are replaced, in order. Each part's lines must be
 * found exactly, after the previous part; else nothing is changed.
 */
export function applyChunks(
  path: string,
  content: string,
  chunks: PatchChunk[],
): string {
  const lines = content === "" ? [] : content.replace(/\n$/, "").split("\n");
  let from = 0;
  for (const chunk of chunks) {
    if (chunk.anchor !== undefined) {
      const anchor = chunk.anchor;
      const at = lines.findIndex(
        (line, index) => index >= from && line.trim() === anchor,
      );
      if (at === -1) throw notFound(path, [anchor]);
      from = at + 1;
    }
    // A part with no line to find adds at the end of the file.
    const start =
      chunk.oldLines.length === 0
        ? lines.length
        : findLines(lines, chunk.oldLines, from, chunk.atEnd);
    if (start === -1) throw notFound(path, chunk.oldLines);
    lines.splice(start, chunk.oldLines.length, ...chunk.newLines);
    from = start + chunk.newLines.length;
  }
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

async function readWhole(access: ComputerAccess, path: string) {
  const read = await access.readFile("", { path, maxBytes });
  // Writing back a cut or undecodable file would destroy the rest of it.
  if (read.truncated || read.content.includes("�")) {
    throw new AppError("PATCH_UNREADABLE", "runs:errors.patchUnreadable", {
      params: { path },
    });
  }
  return read.content;
}

type Plan = {
  writes: { path: string; content: string }[];
  removals: string[];
  summary: string[];
};

/** Everything the patch does, computed before anything is written. */
async function planPatch(access: ComputerAccess, patch: string) {
  const plan: Plan = { writes: [], removals: [], summary: [] };
  for (const operation of parsePatch(patch)) {
    if (operation.kind === "add") {
      plan.writes.push(operation);
      plan.summary.push(`A ${operation.path}`);
    } else if (operation.kind === "delete") {
      await readWhole(access, operation.path);
      plan.removals.push(operation.path);
      plan.summary.push(`D ${operation.path}`);
    } else {
      const before = await readWhole(access, operation.path);
      const content = applyChunks(operation.path, before, operation.chunks);
      const target = operation.moveTo ?? operation.path;
      plan.writes.push({ path: target, content });
      if (operation.moveTo) plan.removals.push(operation.path);
      plan.summary.push(
        operation.moveTo
          ? `R ${operation.path} -> ${operation.moveTo}`
          : `M ${operation.path}`,
      );
    }
  }
  return plan;
}

/**
 * Applies a patch in GPT's format (D-141): every file is read and every part
 * found first, so that a part that fails leaves all files as they were.
 */
export async function runApplyPatch(
  access: ComputerAccess,
  patch: string,
  locale: Locale,
): Promise<ToolOutcome> {
  const plan = await planPatch(access, patch);
  for (const write of plan.writes) await access.writeFile("", write);
  if (plan.removals.length > 0) {
    const removed = await access.exec("", {
      command: `rm -- ${plan.removals.map(shellQuote).join(" ")}`,
      timeoutMs: 30_000,
    });
    if (removed.exitCode !== 0) {
      throw new AppError("PATCH_REMOVE_FAILED", "runs:errors.patchRemove", {
        params: { output: removed.stderr.slice(0, 500) },
      });
    }
  }
  const done = translate(locale, "runs:projectTools.patched");
  return plain(`${done}\n${plan.summary.join("\n")}`);
}
