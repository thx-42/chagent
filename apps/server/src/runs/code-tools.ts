import { randomUUID } from "node:crypto";
import type { Locale } from "@chagent/shared";
import type { z } from "zod";
import type { ComputerAccess } from "../computers/access.ts";
import type { computerToolInputs } from "./computer-inputs.ts";
import { runCommand, type ToolOutcome } from "./tool-outcome.ts";

type Inputs = typeof computerToolInputs;

const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * Runs a script in a fresh interpreter. It goes through a file, as a command
 * is too short for it, and is read from standard input so that imports start
 * from the working folder.
 */
export async function runPython(
  access: ComputerAccess,
  agentId: string,
  input: z.infer<Inputs["python"]>,
  locale: Locale,
): Promise<ToolOutcome> {
  const path = `.cache/chagent/${randomUUID()}.py`;
  await access.writeFile(agentId, { path, content: input.code });
  const enter = input.cwd ? `cd -- ${quoted(input.cwd)} && ` : "";
  const command = `s="$PWD/${path}"; ${enter}python3 - < "$s"; c=$?; rm -f -- "$s"; exit $c`;
  const timeoutMs = (input.timeoutSeconds ?? 120) * 1000;
  return runCommand(access, agentId, { command, timeoutMs }, locale);
}

/** Asks the language server of the computer's image one question. */
export function runLsp(
  access: ComputerAccess,
  agentId: string,
  input: z.infer<Inputs["lsp"]>,
  locale: Locale,
): Promise<ToolOutcome> {
  const path = input.path.startsWith("-") ? `./${input.path}` : input.path;
  const position =
    input.line === undefined ? [] : [input.line, input.column ?? 1];
  const command = ["chagent-lsp", input.action, quoted(path), ...position].join(
    " ",
  );
  return runCommand(access, agentId, { command, timeoutMs: 90_000 }, locale);
}
