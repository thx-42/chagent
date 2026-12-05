import { parseDocument, stringify } from "yaml";
import { z } from "zod";
import { invalid } from "./note-errors.ts";

const headerSchema = z.record(z.string(), z.unknown());

export type ParsedNote = {
  header: Record<string, unknown>;
  body: string;
};

/** Splits a Markdown file into its optional YAML header and its body. */
export function parseNoteContent(content: string, path: string): ParsedNote {
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  if ((lines[0] ?? "").trimEnd() !== "---") {
    return { header: {}, body: normalized };
  }
  const closing = lines.findIndex(
    (line, index) => index > 0 && line.trimEnd() === "---",
  );
  if (closing === -1) throw invalid("noteUnclosedHeader", { path });
  const source = lines.slice(1, closing).join("\n");
  let raw: unknown;
  try {
    const document = parseDocument(source, { uniqueKeys: true });
    const [error] = document.errors;
    if (error) throw error;
    raw = document.toJS();
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw invalid("noteInvalidYaml", { path, detail }, cause);
  }
  const parsed =
    raw === null
      ? ({ success: true, data: {} } as const)
      : headerSchema.safeParse(raw);
  if (!parsed.success) {
    throw invalid("noteInvalidHeader", { path }, parsed.error);
  }
  return {
    header: parsed.data,
    body: lines.slice(closing + 1).join("\n"),
  };
}

export function serializeNoteContent(
  header: Record<string, unknown>,
  body: string,
): string {
  if (Object.keys(header).length === 0) return body;
  return `---\n${stringify(header, { lineWidth: 0 })}---\n${body}`;
}
