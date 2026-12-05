import type { ComputerAccess } from "../computers/access.ts";
import { AppError } from "../errors.ts";
import type { TextKey, TextParams } from "../i18n/i18n.ts";

export const shellQuote = (text: string) =>
  `'${text.replaceAll("'", `'\\''`)}'`;

function refusal(key: TextKey, params: TextParams): AppError {
  return new AppError("SKILL_PUBLISH_REFUSED", key, { params });
}

const parsers = [
  { extension: ".sh", command: "bash -n --" },
  {
    extension: ".py",
    command: `python3 -c 'import ast,sys; ast.parse(open(sys.argv[1]).read())'`,
  },
];

type Script = { source: string; path: string; content: string };

/**
 * The least a published script owes the agents who will run it: a shebang, a
 * syntax that parses and, in shell, stopping at the first failure.
 */
export async function checkScript(
  computers: ComputerAccess,
  agentId: string,
  { source, path, content }: Script,
): Promise<void> {
  const parser = parsers.find(({ extension }) => path.endsWith(extension));
  if (!parser) return;
  if (!content.startsWith("#!")) {
    throw refusal("skills:publish.noShebang", { path });
  }
  if (path.endsWith(".sh") && !/^set -euo pipefail\b/m.test(content)) {
    throw refusal("skills:publish.noStrictMode", { path });
  }
  const result = await computers.exec(agentId, {
    command: `${parser.command} ${shellQuote(source)}`,
    timeoutMs: 30_000,
  });
  if (result.exitCode !== 0) {
    throw refusal("skills:publish.syntax", { path, detail: result.stderr });
  }
}
