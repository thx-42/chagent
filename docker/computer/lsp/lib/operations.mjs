import {
  displayPath,
  formatUriLocation,
  oneLine,
  uriToPath,
} from "./output.mjs";

const MAX_RESULTS = 200;
const DIAGNOSTIC_QUIET_MS = 1500;
const SYMBOL_KINDS = [
  "unknown",
  "file",
  "module",
  "namespace",
  "package",
  "class",
  "method",
  "property",
  "field",
  "constructor",
  "enum",
  "interface",
  "function",
  "variable",
  "constant",
  "string",
  "number",
  "boolean",
  "array",
  "object",
  "key",
  "null",
  "enummember",
  "struct",
  "event",
  "operator",
  "typeparameter",
];

export async function runOperation(command, context) {
  switch (command) {
    case "diagnostics":
      return diagnosticsOutput(context);
    case "definition":
      return definitionOutput(context);
    case "references":
      return referencesOutput(context);
    case "hover":
      return hoverOutput(context);
    case "symbols":
      return symbolsOutput(context);
    default:
      throw new Error(`Unhandled command: ${command}`);
  }
}

async function diagnosticsOutput(context) {
  const diagnostics = await waitForDiagnostics(context.session, context.uri);
  if (diagnostics.length === 0) return "No diagnostics.\n";
  const file = uriToPath(context.uri);
  const display = file ? displayPath(file, context.cwd) : context.uri;
  const lines = diagnostics.map((diagnostic) => {
    const start = diagnostic.range?.start ?? { line: 0, character: 0 };
    return (
      `${display}:${start.line + 1}:${start.character + 1} ` +
      `${severityName(diagnostic.severity)} ${oneLine(diagnostic.message)}`
    );
  });
  return `${lines.join("\n")}\n`;
}

async function definitionOutput(context) {
  const result = await context.session.connection.sendRequest(
    "textDocument/definition",
    documentPosition(context),
  );
  return formatLocations(normalizeLocations(result), context);
}

async function referencesOutput(context) {
  const result = await context.session.connection.sendRequest(
    "textDocument/references",
    { ...documentPosition(context), context: { includeDeclaration: true } },
  );
  return formatLocations(normalizeLocations(result), context);
}

async function hoverOutput(context) {
  const result = await context.session.connection.sendRequest(
    "textDocument/hover",
    documentPosition(context),
  );
  const text = hoverText(result);
  return text ? `${text}\n` : "No results.\n";
}

async function symbolsOutput(context) {
  const result = await context.session.connection.sendRequest(
    "textDocument/documentSymbol",
    { textDocument: { uri: context.uri } },
  );
  const lines = [];
  const symbols = Array.isArray(result) ? result : [];
  for (const symbol of symbols) collectSymbol(symbol, 0, lines);
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

function documentPosition(context) {
  return {
    textDocument: { uri: context.uri },
    position: {
      line: context.position.line - 1,
      character: context.position.column - 1,
    },
  };
}

function waitForDiagnostics(session, uri) {
  return new Promise((resolve) => {
    let latest = session.latestDiagnostics(uri);
    let timer = null;
    let off = () => {};
    const cleanup = () => {
      off();
      if (timer) clearTimeout(timer);
    };
    const finish = () => {
      cleanup();
      resolve(latest ?? []);
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(finish, DIAGNOSTIC_QUIET_MS);
    };
    off = session.onDiagnostics((params) => {
      if (params.uri !== uri) return;
      latest = params.diagnostics ?? [];
      schedule();
    });
    if (latest !== undefined) schedule();
  });
}

function normalizeLocations(result) {
  const values = Array.isArray(result) ? result : result ? [result] : [];
  const locations = [];
  for (const value of values) {
    const uri = value?.targetUri ?? value?.uri;
    const range =
      value?.targetSelectionRange ?? value?.targetRange ?? value?.range;
    if (typeof uri !== "string" || !range?.start) continue;
    locations.push({ uri, start: range.start });
  }
  return locations;
}

function formatLocations(locations, context) {
  if (locations.length === 0) return "No results.\n";
  const shown = locations.slice(0, MAX_RESULTS);
  const lines = shown.map((location) =>
    formatUriLocation(
      location.uri,
      location.start,
      context.cwd,
      context.reader,
    ),
  );
  if (locations.length > MAX_RESULTS) {
    lines.push(`${locations.length - MAX_RESULTS} more results omitted.`);
  }
  return `${lines.join("\n")}\n`;
}

function hoverText(result) {
  if (!result?.contents) return "";
  return markupText(result.contents).trim();
}

function markupText(contents) {
  if (typeof contents === "string") return contents;
  if (Array.isArray(contents)) {
    return contents.map(markupText).filter(Boolean).join("\n\n");
  }
  if (typeof contents?.value === "string") return contents.value;
  return "";
}

function collectSymbol(symbol, depth, lines) {
  if (!symbol || typeof symbol.name !== "string") return;
  const range = symbol.selectionRange ?? symbol.location?.range;
  if (!range?.start) return;
  const indent = "  ".repeat(depth);
  lines.push(
    `${indent}${range.start.line + 1}:${range.start.character + 1} ` +
      `${symbolKind(symbol.kind)} ${oneLine(symbol.name)}`,
  );
  const children = Array.isArray(symbol.children) ? symbol.children : [];
  for (const child of children) collectSymbol(child, depth + 1, lines);
}

function symbolKind(kind) {
  return SYMBOL_KINDS[kind] ?? "unknown";
}

function severityName(severity) {
  switch (severity) {
    case 1:
      return "error";
    case 2:
      return "warning";
    case 3:
      return "information";
    case 4:
      return "hint";
    default:
      return "unknown";
  }
}
