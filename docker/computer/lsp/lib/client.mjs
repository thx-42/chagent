import { spawn } from "node:child_process";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createMessageConnection } from "vscode-jsonrpc/node";
import { CliError } from "./errors.mjs";
import { findExecutable, resolveTsserverPath } from "./languages.mjs";

const STOP_GRACE_MS = 1000;
const STDERR_LIMIT = 8000;
const SYMBOL_KINDS = Array.from({ length: 26 }, (_, index) => index + 1);

const CLIENT_CAPABILITIES = {
  workspace: {
    configuration: true,
    workspaceFolders: true,
    didChangeConfiguration: { dynamicRegistration: false },
    didChangeWatchedFiles: { dynamicRegistration: false },
  },
  textDocument: {
    synchronization: {
      dynamicRegistration: false,
      didSave: false,
      willSave: false,
      willSaveWaitUntil: false,
    },
    definition: { linkSupport: false, dynamicRegistration: false },
    references: { dynamicRegistration: false },
    hover: {
      contentFormat: ["markdown", "plaintext"],
      dynamicRegistration: false,
    },
    documentSymbol: {
      hierarchicalDocumentSymbolSupport: true,
      dynamicRegistration: false,
      symbolKind: { valueSet: SYMBOL_KINDS },
    },
    publishDiagnostics: {
      relatedInformation: true,
      versionSupport: false,
      tagSupport: { valueSet: [1, 2] },
    },
  },
  window: { workDoneProgress: true, showMessage: {} },
  general: { positionEncodings: ["utf-16"] },
};

export async function startSession(options) {
  const { language, root, file, text, scriptDirectory, signal } = options;
  const executable = findExecutable(language.server.command);
  if (!executable) {
    throw new CliError(
      `Cannot find ${language.server.command} in PATH. ` +
        "Install the language server in the computer image.",
    );
  }
  const tsserverPath =
    language.family === "typescript"
      ? resolveTsserverPath(executable, scriptDirectory)
      : null;
  const child = spawn(executable, language.server.args, {
    detached: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const session = createSession(child);
  const connection = createMessageConnection(
    child.stdout,
    child.stdin,
    createLogger(),
  );
  session.connection = connection;
  connection.onNotification("textDocument/publishDiagnostics", (params) =>
    session.publishDiagnostics(params),
  );
  registerServerHandlers(connection, root);
  connection.listen();
  const startup = watchStartup(child, signal);
  try {
    await Promise.race([
      connection.sendRequest(
        "initialize",
        initializeParams(language, root, tsserverPath),
      ),
      startup.promise,
    ]);
  } catch (error) {
    await stopSession(session);
    throw serverError(error, session.stderr);
  } finally {
    startup.dispose();
  }
  connection.sendNotification("initialized", {});
  connection.sendNotification("textDocument/didOpen", {
    textDocument: {
      uri: pathToFileURL(file).href,
      languageId: language.languageId,
      version: 1,
      text,
    },
  });
  return session;
}

export async function stopSession(session) {
  if (!session || session.stopped) return;
  session.stopped = true;
  try {
    session.connection?.dispose();
  } catch {
    // The connection may already be closed by the server.
  }
  const { child } = session;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  killProcessGroup(child, "SIGTERM");
  await Promise.race([onceExit(child), delay(STOP_GRACE_MS)]);
  if (child.exitCode === null && child.signalCode === null) {
    killProcessGroup(child, "SIGKILL");
  }
}

function createSession(child) {
  const diagnosticsByUri = new Map();
  const diagnosticListeners = new Set();
  const session = {
    child,
    connection: null,
    stderr: "",
    stopped: false,
    latestDiagnostics(uri) {
      return diagnosticsByUri.get(uri);
    },
    onDiagnostics(listener) {
      diagnosticListeners.add(listener);
      return () => diagnosticListeners.delete(listener);
    },
    publishDiagnostics(params) {
      if (typeof params?.uri !== "string") return;
      diagnosticsByUri.set(params.uri, params.diagnostics ?? []);
      for (const listener of diagnosticListeners) listener(params);
    },
  };
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    if (session.stderr.length < STDERR_LIMIT) session.stderr += chunk;
  });
  return session;
}

function watchStartup(child, signal) {
  let rejectStartup = () => {};
  const promise = new Promise((_, reject) => {
    rejectStartup = reject;
  });
  const onError = (error) => rejectStartup(error);
  const onAbort = () => rejectStartup(new CliError("Timed out after 60 s."));
  child.once("error", onError);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener("abort", onAbort, { once: true });
  return {
    promise,
    dispose() {
      child.off("error", onError);
      signal?.removeEventListener("abort", onAbort);
    },
  };
}

function registerServerHandlers(connection, root) {
  const workspaceFolders = [
    { uri: pathToFileURL(root).href, name: path.basename(root) },
  ];
  connection.onRequest("workspace/configuration", (params) => {
    const items = Array.isArray(params?.items) ? params.items : [];
    return items.map((item) => configurationFor(item?.section));
  });
  connection.onRequest("workspace/workspaceFolders", () => workspaceFolders);
  connection.onRequest("window/workDoneProgress/create", () => null);
  connection.onRequest("client/registerCapability", () => null);
  connection.onRequest("window/showMessageRequest", () => null);
  connection.onRequest("workspace/applyEdit", () => ({ applied: false }));
  connection.onRequest("window/showDocument", () => ({ success: false }));
}

function configurationFor(section) {
  if (section === "python") return { pythonPath: "python3" };
  if (section === "formattingOptions") {
    return { tabSize: 2, insertSpaces: true };
  }
  return {};
}

function initializeParams(language, root, tsserverPath) {
  const rootUri = pathToFileURL(root).href;
  const params = {
    processId: process.pid,
    clientInfo: { name: "chagent", version: "1.0.0" },
    rootPath: root,
    rootUri,
    workspaceFolders: [{ uri: rootUri, name: path.basename(root) }],
    capabilities: CLIENT_CAPABILITIES,
  };
  if (language.family === "typescript") {
    params.initializationOptions = {
      tsserver: { path: tsserverPath, useSyntaxServer: "never" },
      plugins: [],
    };
  }
  return params;
}

function createLogger() {
  const debug = process.env.CHAGENT_LSP_DEBUG === "1";
  const write = (level) => (message) => {
    if (debug) process.stderr.write(`[chagent-lsp ${level}] ${message}\n`);
  };
  return {
    error: write("error"),
    warn: write("warn"),
    info: write("info"),
    log: write("log"),
  };
}

function onceExit(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    child.once("exit", resolve);
  });
}

function killProcessGroup(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // The process is already gone.
    }
  }
}

function serverError(error, stderr) {
  if (error instanceof CliError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const detail = stderr.trim();
  return new CliError(
    `Language server failed: ${message}${detail ? `\n${detail}` : ""}`,
  );
}
