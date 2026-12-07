const byExtension: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  md: "markdown",
  css: "css",
  scss: "scss",
  less: "less",
  html: "html",
  py: "python",
  rs: "rust",
  go: "go",
  sh: "shell",
  yml: "yaml",
  yaml: "yaml",
  sql: "sql",
  toml: "ini",
  xml: "xml",
  svg: "xml",
};

/** Monaco's language id of a file, from its extension; plaintext if unknown. */
export function languageOf(path: string): string {
  const name = path.split("/").pop() ?? path;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) return name === "Dockerfile" ? "dockerfile" : "plaintext";
  return byExtension[name.slice(dot + 1).toLowerCase()] ?? "plaintext";
}
