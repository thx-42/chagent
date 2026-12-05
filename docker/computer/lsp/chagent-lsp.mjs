#!/usr/bin/env node
import { readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startSession, stopSession } from "./lib/client.mjs";
import { CliError, usageError } from "./lib/errors.mjs";
import {
  findWorkspaceRoot,
  languageFor,
  SUPPORTED_EXTENSIONS,
} from "./lib/languages.mjs";
import { runOperation } from "./lib/operations.mjs";
import { createSourceReader, uriFor } from "./lib/output.mjs";

const SCRIPT_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const TIMEOUT_MS = 60_000;
const COMMANDS = new Set([
  "diagnostics",
  "definition",
  "references",
  "hover",
  "symbols",
]);
const POSITION_COMMANDS = new Set(["definition", "references", "hover"]);

const USAGE = `Usage: chagent-lsp <diagnostics|definition|references|hover|symbols> <file> [<line> <column>]

  diagnostics   Report the diagnostics of <file>.
  definition    Show the definition at <line> <column>.
  references    Show the references at <line> <column>.
  hover         Show the hover text at <line> <column>.
  symbols       List the symbols of <file>.

Supported extensions: ${SUPPORTED_EXTENSIONS.join(", ")}`;

async function main(argv) {
  const args = parseArgs(argv);
  const language = languageFor(args.file);
  const file = targetFile(args.file);
  const text = readFileSync(file, "utf8");
  const root = findWorkspaceRoot(file, language.family);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const timeout = timeoutError(controller.signal);
  let session = null;
  try {
    session = await Promise.race([
      startSession({
        language,
        root,
        file,
        text,
        scriptDirectory: SCRIPT_DIRECTORY,
        signal: controller.signal,
      }),
      timeout,
    ]);
    const output = await Promise.race([
      runOperation(args.command, {
        session,
        uri: uriFor(file),
        position: args.position,
        cwd: process.cwd(),
        reader: createSourceReader(),
      }),
      timeout,
    ]);
    process.stdout.write(output);
  } finally {
    clearTimeout(timer);
    if (session) await stopSession(session);
  }
}

function parseArgs(argv) {
  const [command, file, ...rest] = argv;
  if (!command || !file) {
    throw usageError("Expected a command and a file.");
  }
  if (!COMMANDS.has(command)) {
    throw usageError(`Unknown command "${command}".`);
  }
  if (POSITION_COMMANDS.has(command)) {
    if (rest.length !== 2) {
      throw usageError(`${command} needs <line> <column>.`);
    }
    return { command, file, position: parsePosition(rest[0], rest[1]) };
  }
  if (rest.length !== 0) {
    throw usageError(`${command} does not take a line and column.`);
  }
  return { command, file, position: null };
}

function parsePosition(lineText, columnText) {
  if (!isPositiveInteger(lineText) || !isPositiveInteger(columnText)) {
    throw usageError("Line and column must be positive integers (1-based).");
  }
  return { line: Number(lineText), column: Number(columnText) };
}

function isPositiveInteger(value) {
  return /^\d+$/.test(value) && Number(value) >= 1;
}

function targetFile(file) {
  const absolute = path.resolve(process.cwd(), file);
  let stats;
  try {
    stats = statSync(absolute);
  } catch {
    throw new CliError(`Cannot read "${file}": no such file.`);
  }
  if (!stats.isFile()) throw new CliError(`"${file}" is not a file.`);
  return realpathSync(absolute);
}

function timeoutError(signal) {
  return new Promise((_, reject) => {
    const rejectWithMessage = () =>
      reject(
        new CliError("Timed out after 60 s waiting for the language server."),
      );
    if (signal.aborted) {
      rejectWithMessage();
      return;
    }
    signal.addEventListener("abort", rejectWithMessage, { once: true });
  });
}

main(process.argv.slice(2)).catch((error) => {
  const failure =
    error instanceof CliError
      ? error
      : new CliError(error instanceof Error ? error.message : String(error));
  process.stderr.write(`chagent-lsp: ${failure.message}\n`);
  if (failure.exitCode === 2) process.stderr.write(`${USAGE}\n`);
  process.exitCode = failure.exitCode;
});
