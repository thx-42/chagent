import { accessSync, constants, realpathSync, statSync } from "node:fs";
import path from "node:path";
import { CliError, usageError } from "./errors.mjs";

const TYPESCRIPT_SERVER = {
  command: "typescript-language-server",
  args: ["--stdio"],
};
const PYTHON_SERVER = {
  command: "pyright-langserver",
  args: ["--stdio"],
};

const EXTENSIONS = new Map([
  [
    ".ts",
    {
      family: "typescript",
      languageId: "typescript",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [
    ".tsx",
    {
      family: "typescript",
      languageId: "typescriptreact",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [
    ".js",
    {
      family: "typescript",
      languageId: "javascript",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [
    ".jsx",
    {
      family: "typescript",
      languageId: "javascriptreact",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [
    ".mjs",
    {
      family: "typescript",
      languageId: "javascript",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [
    ".cjs",
    {
      family: "typescript",
      languageId: "javascript",
      server: TYPESCRIPT_SERVER,
    },
  ],
  [".py", { family: "python", languageId: "python", server: PYTHON_SERVER }],
  [".pyi", { family: "python", languageId: "python", server: PYTHON_SERVER }],
]);

const TYPESCRIPT_MARKERS = ["tsconfig.json", "jsconfig.json", "package.json"];
const PYTHON_MARKERS = ["pyproject.toml", "setup.py", "requirements.txt"];

export const SUPPORTED_EXTENSIONS = [...EXTENSIONS.keys()];

export function languageFor(file) {
  const extension = path.extname(file).toLowerCase();
  const language = EXTENSIONS.get(extension);
  if (!language) {
    throw usageError(
      `Unsupported file extension "${extension || "(none)"}". ` +
        `Supported extensions: ${SUPPORTED_EXTENSIONS.join(", ")}.`,
    );
  }
  return language;
}

export function findWorkspaceRoot(file, family) {
  const markers = family === "python" ? PYTHON_MARKERS : TYPESCRIPT_MARKERS;
  let directory = path.dirname(file);
  while (true) {
    if (markers.some((marker) => isFile(path.join(directory, marker)))) {
      return canonical(directory);
    }
    const parent = path.dirname(directory);
    if (parent === directory) break;
    directory = parent;
  }
  return canonical(process.cwd());
}

export function findExecutable(name, pathValue = process.env.PATH ?? "") {
  for (const entry of pathValue.split(path.delimiter)) {
    if (!entry) continue;
    const candidate = path.join(entry, name);
    if (!isFile(candidate)) continue;
    try {
      accessSync(candidate, constants.X_OK);
      return canonical(candidate);
    } catch {
      // Not executable: keep looking in the next PATH entry.
    }
  }
  return null;
}

export function resolveTsserverPath(executablePath, scriptDirectory) {
  const packageDirectory = path.dirname(path.dirname(executablePath));
  const candidates = [
    path.join(
      scriptDirectory,
      "node_modules",
      "typescript",
      "lib",
      "tsserver.js",
    ),
    path.join(
      path.dirname(packageDirectory),
      "typescript",
      "lib",
      "tsserver.js",
    ),
  ];
  for (const candidate of candidates) {
    if (isFile(candidate)) return canonical(candidate);
  }
  throw new CliError(
    "Cannot find tsserver. Install TypeScript globally next to " +
      "typescript-language-server (npm install --global typescript).",
  );
}

function canonical(file) {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
}

function isFile(file) {
  try {
    return statSync(file).isFile();
  } catch {
    return false;
  }
}
