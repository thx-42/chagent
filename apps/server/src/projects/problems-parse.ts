import { stripVTControlCharacters } from "node:util";
import type { ProjectProblem } from "@chagent/shared";

/** The most problems kept from one run of the check command. */
export const MAX_PROBLEMS = 500;

type Severity = ProjectProblem["severity"];

/** A path as the IDE opens it: relative to /workspace. */
export function workspaceRelative(path: string): string {
  if (path.startsWith("/workspace/")) return path.slice("/workspace/".length);
  if (path.startsWith("./")) return path.slice(2);
  return path;
}

function problem(
  path: string,
  line: string,
  column: string,
  severity: Severity,
  message: string,
  source: string,
): ProjectProblem {
  return {
    path: workspaceRelative(path),
    line: Math.max(1, Number(line)),
    column: Math.max(1, Number(column)),
    severity,
    message: message.trim(),
    source,
  };
}

const severityOf = (word: string): Severity =>
  word.toLowerCase().startsWith("warn") ? "warning" : "error";

/** `file(l,c): error TS2322: …` (plain) and `file:l:c - error TS2322: …` (pretty). */
const tscPlain = /^(.+?)\((\d+),(\d+)\): (error|warning) (TS\d+): (.*)$/;
const tscPretty = /^(.+?):(\d+):(\d+) - (error|warning) (TS\d+): (.*)$/;
/** rustc's short form: `src/main.rs:4:13: error[E0308]: mismatched types`. */
const rustcShort =
  /^(.+?):(\d+):(\d+): (error|warning)(?:\[([A-Z]+\d+)\])?: (.*)$/;
/** Go's diagnostics, sometimes after `vet: `: `./main.go:5:2: declared and not used: x`. */
const goLine = /^(?:vet: )?(.+?):(\d+):(\d+): (.*)$/;
/** ESLint's unix rule suffix, which tells its lines apart from Go's. */
const eslintRule = /.* \[(?:Error|Warning)\/[^\]]+\]$/;
/** `file:l:c: error: message`, as gcc, clang, rustc's short form and many others print. */
const generic = /^(.+?):(\d+):(\d+): (error|warning): (.*)$/;
/** ESLint's `unix` format: `file:l:c: message [Error/rule]`. */
const eslintUnix =
  /^(.+?):(\d+):(\d+): (.*?)(?: \[(Error|Warning)\/([^\]]+)\])?$/;
/** A line of ESLint's `stylish` format, under its file's header. */
const eslintStylish =
  /^\s+(\d+):(\d+)\s+(error|warning)\s+(.+?)(?:\s{2,}(\S+))?$/;
/** Biome's header: `file:l:c category  FIXABLE  ━━━`; the message follows. */
const biomeHeader = /^(.+?):(\d+):(\d+) ([\w/.-]+)(?:\s+[A-Z]+)*\s+━/;
/** Biome's message: its first non-empty line, after a mark. */
const biomeMessage = /^\s*([✖×!⚠ℹ])\s*(.*)$/u;

/** A problem on a line by itself, in one of the one-line formats. */
function oneLine(text: string): ProjectProblem | null {
  const plain = tscPlain.exec(text) ?? tscPretty.exec(text);
  if (plain) {
    const [, path = "", l = "", c = "", word = "", code = "", message = ""] =
      plain;
    return problem(path, l, c, severityOf(word), `${message} (${code})`, "tsc");
  }
  const rust = rustcShort.exec(text);
  if (rust?.[1]?.endsWith(".rs")) {
    const [, path = "", l = "", c = "", word = "", code, message = ""] = rust;
    const shown = code === undefined ? message : `${message} (${code})`;
    return problem(path, l, c, severityOf(word), shown, "rustc");
  }
  const go = eslintRule.test(text) ? null : goLine.exec(text);
  if (go?.[1]?.endsWith(".go")) {
    const [, path = "", l = "", c = "", message = ""] = go;
    return problem(path, l, c, "error", message, "go");
  }
  const loose = generic.exec(text);
  if (loose) {
    const [, path = "", l = "", c = "", word = "", message = ""] = loose;
    return problem(path, l, c, severityOf(word), message, "check");
  }
  const unix = eslintUnix.exec(text);
  if (unix) {
    const [, path = "", l = "", c = "", message = "", word, rule] = unix;
    const shown = rule ? `${message} (${rule})` : message;
    return problem(path, l, c, severityOf(word ?? "error"), shown, "eslint");
  }
  return null;
}

/** A header of the stylish format: a path alone on its line. */
const looksLikePath = (text: string): boolean =>
  /^[^\s:]+$/.test(text) && /[/.]/.test(text);

type Reader = {
  problems: ProjectProblem[];
  /** The file whose stylish lines follow. */
  stylishFile: string | null;
  /** A biome header waiting for its message. */
  biome: { path: string; line: string; column: string; rule: string } | null;
  /** The last tsc problem, whose indented lines continue the message. */
  tsc: ProjectProblem | null;
};

function readBiome(reader: Reader, text: string): boolean {
  const pending = reader.biome;
  if (pending === null) return false;
  if (text.trim() === "") return true;
  reader.biome = null;
  const marked = biomeMessage.exec(text);
  const mark = marked?.[1] ?? "✖";
  const message = marked?.[2] ?? text;
  const severity = mark === "!" || mark === "⚠" ? "warning" : "error";
  reader.problems.push(
    problem(
      pending.path,
      pending.line,
      pending.column,
      severity,
      `${message} (${pending.rule})`,
      "biome",
    ),
  );
  return true;
}

function readIndented(reader: Reader, text: string): boolean {
  if (!/^\s/.test(text)) return false;
  const stylish = eslintStylish.exec(text);
  if (stylish && reader.stylishFile !== null) {
    const [, l = "", c = "", word = "", message = "", rule] = stylish;
    const shown = rule ? `${message} (${rule})` : message;
    reader.problems.push(
      problem(reader.stylishFile, l, c, severityOf(word), shown, "eslint"),
    );
    return true;
  }
  if (reader.tsc !== null && text.trim() !== "") {
    reader.tsc.message = `${reader.tsc.message}\n${text.trim()}`;
  }
  return true;
}

/** npm, pnpm and yarn echo the script they run as `> name` lines. */
const scriptEcho = /^> /;

function readLine(reader: Reader, text: string): void {
  if (scriptEcho.test(text)) return;
  if (readBiome(reader, text) || readIndented(reader, text)) return;
  reader.tsc = null;
  const header = biomeHeader.exec(text);
  if (header) {
    const [, path = "", line = "", column = "", rule = ""] = header;
    reader.biome = { path, line, column, rule };
    return;
  }
  const found = oneLine(text);
  if (found) {
    reader.problems.push(found);
    if (found.source === "tsc") reader.tsc = found;
    return;
  }
  reader.stylishFile = looksLikePath(text.trim()) ? text.trim() : null;
}

/**
 * The problems a check command printed, from the outputs of tsc, ESLint
 * (stylish and unix), Biome, rustc and Go, and the generic `file:l:c: error: …`
 * form.
 */
export function parseProblems(output: string): {
  problems: ProjectProblem[];
  truncated: boolean;
} {
  const reader: Reader = {
    problems: [],
    stylishFile: null,
    biome: null,
    tsc: null,
  };
  for (const raw of stripVTControlCharacters(output).split(/\r?\n/)) {
    readLine(reader, raw);
  }
  return {
    problems: reader.problems.slice(0, MAX_PROBLEMS),
    truncated: reader.problems.length > MAX_PROBLEMS,
  };
}
