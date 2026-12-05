import { readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function canonicalPath(file) {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

export function uriFor(file) {
  return pathToFileURL(canonicalPath(file)).href;
}

export function uriToPath(uri) {
  if (typeof uri !== "string" || !uri.startsWith("file:")) return null;
  try {
    return fileURLToPath(uri);
  } catch {
    return null;
  }
}

export function displayPath(file, cwd) {
  const target = canonicalPath(file);
  const relative = path.relative(canonicalPath(cwd), target);
  if (relative === "") return ".";
  if (!relative.startsWith("..") && !path.isAbsolute(relative)) return relative;
  return target;
}

export function createSourceReader() {
  const cache = new Map();
  return {
    line(file, lineIndex) {
      let lines = cache.get(file);
      if (!lines) {
        try {
          lines = readFileSync(file, "utf8").split(/\r?\n/);
        } catch {
          lines = [];
        }
        cache.set(file, lines);
      }
      return (lines[lineIndex] ?? "").trim();
    },
  };
}

export function formatUriLocation(uri, start, cwd, reader) {
  const file = uriToPath(uri);
  const line = start.line + 1;
  const column = start.character + 1;
  if (!file) return `${uri}:${line}:${column}`;
  const target = canonicalPath(file);
  return `${displayPath(target, cwd)}:${line}:${column}  ${reader.line(target, start.line)}`;
}

export function oneLine(value) {
  return String(value ?? "")
    .replace(/\s*\r?\n\s*/g, " ")
    .trim();
}
