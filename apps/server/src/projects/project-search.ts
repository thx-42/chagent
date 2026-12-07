import {
  type ProjectSearch,
  type ProjectSearchMatch,
  projectPathSchema,
} from "@chagent/shared";
import { z } from "zod";
import type { SpawnerLink } from "../computers/link.ts";
import { AppError } from "../errors.ts";
import { shellQuote } from "./project-clone.ts";

type Link = Pick<SpawnerLink, "request">;

const SEARCH_TIMEOUT_MS = 20_000;
const MAX_MATCHES = 500;
const MAX_QUERY_LENGTH = 200;
const LINE_LENGTH = 300;

/** The part of ripgrep's JSON `match` event the IDE needs. */
const rgMatchSchema = z.object({
  type: z.literal("match"),
  data: z.object({
    path: z.object({ text: z.string() }),
    lines: z.object({ text: z.string().optional() }),
    line_number: z.number().int().min(1),
    submatches: z.array(z.object({ start: z.number().int().min(0) })),
  }),
});

function matchOf(line: string): ProjectSearchMatch | undefined {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return undefined;
  }
  const parsed = rgMatchSchema.safeParse(json);
  if (!parsed.success) return undefined;
  const { data } = parsed.data;
  const path = data.path.text.replace(/^\.\//, "");
  if (!projectPathSchema.safeParse(path).success) return undefined;
  const text = (data.lines.text ?? "").replace(/\r?\n$/, "");
  const start = data.submatches[0]?.start ?? 0;
  // `start` counts bytes; the editor counts characters.
  const column =
    new TextDecoder().decode(new TextEncoder().encode(text).subarray(0, start))
      .length + 1;
  return {
    path,
    line: data.line_number,
    column,
    text: text.slice(0, LINE_LENGTH),
  };
}

function commandOf(
  query: string,
  options: { caseSensitive: boolean; regex: boolean },
): string {
  const flags = ["--json", "--max-count 50", "--max-columns 300"];
  if (!options.regex) flags.push("--fixed-strings");
  if (!options.caseSensitive) flags.push("--ignore-case");
  return `rg ${flags.join(" ")} -- ${shellQuote(query)}`;
}

/** Searches /workspace with ripgrep (D-140); at most 500 matches come back. */
export async function searchProject(
  link: Link,
  projectId: string,
  query: string,
  options: { caseSensitive: boolean; regex: boolean },
): Promise<ProjectSearch> {
  if (query.length < 1 || query.length > MAX_QUERY_LENGTH) {
    throw new AppError("INVALID_REQUEST", "projects:errors.searchFailed");
  }
  const result = await link.request({
    type: "project.exec",
    projectId,
    command: commandOf(query, options),
    timeoutMs: SEARCH_TIMEOUT_MS,
  });
  if (result.exitCode !== 0 && result.exitCode !== 1) {
    throw new AppError("PROJECT_SEARCH_FAILED", "projects:errors.searchFailed");
  }
  const matches: ProjectSearchMatch[] = [];
  let truncated = result.truncated;
  for (const line of result.stdout.split("\n")) {
    const match = matchOf(line);
    if (match === undefined) continue;
    if (matches.length >= MAX_MATCHES) {
      truncated = true;
      break;
    }
    matches.push(match);
  }
  return { matches, truncated };
}
