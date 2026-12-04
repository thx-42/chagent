import { execFile } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { z } from "zod";
import { AppError } from "../../errors.ts";

const catalogSchema = z.object({
  models: z.array(z.record(z.string(), z.unknown())).min(1),
});

/**
 * Codex's catalog makes its models call every tool from inside its own code
 * runtime, next to its sub-agents and shell. Here they call ours directly, and
 * the only instructions are chagent's (D-055).
 */
const plainModel = {
  tool_mode: "direct",
  shell_type: "disabled",
  apply_patch_tool_type: null,
  experimental_supported_tools: [],
  supports_search_tool: false,
  multi_agent_version: null,
  multi_agent_reasoning_effort: null,
  base_instructions: "",
  model_messages: null,
};

/** Writes the account's model catalog without Codex's own tools; returns its path. */
export async function writeModelCatalog(options: {
  codexBin: string;
  codexHome: string;
  env: NodeJS.ProcessEnv;
}): Promise<string> {
  const path = join(options.codexHome, "chagent-models.json");
  try {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [options.codexBin, "debug", "models"],
      { env: options.env, timeout: 30_000, maxBuffer: 32 * 1024 * 1024 },
    );
    const catalog = catalogSchema.parse(JSON.parse(stdout));
    const models = catalog.models.map((model) => ({ ...model, ...plainModel }));
    await writeFile(path, JSON.stringify({ models }), { mode: 0o600 });
  } catch (cause) {
    throw new AppError(
      "CODEX_START_FAILED",
      "Codex n’a pas donné sa liste de modèles. Vérifiez l’installation de @openai/codex, puis relancez.",
      { cause },
    );
  }
  return path;
}
