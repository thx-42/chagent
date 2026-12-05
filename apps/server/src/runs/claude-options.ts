import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { Options } from "@anthropic-ai/claude-agent-sdk";
import type { Locale } from "@chagent/shared";
import type { provider } from "../db/schema.ts";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { claudeEnv } from "../providers/claude/env.ts";
import { apiKeyRefOf } from "../providers/presets.ts";
import { subscriptionDir } from "../providers/subscriptions.ts";
import { type claudeServer, claudeServerName } from "./claude-tools.ts";
import type { effortFor } from "./effort.ts";
import type { ExecuteDeps } from "./execute.ts";

/** Everything Claude gets: our tools only, no settings from the machine. */
export async function claudeOptions(
  deps: Pick<ExecuteDeps, "dataDir" | "vault">,
  input: {
    source: typeof provider.$inferSelect;
    model: string;
    effort?: ReturnType<typeof effortFor>;
    instructions: string;
    tools: ReturnType<typeof claudeServer>;
    controller: AbortController;
    locale: Locale;
  },
): Promise<Options> {
  if (!deps.dataDir) throw new AppError("NO_CLAUDE", "runs:errors.noClaude");
  const { source, effort, locale } = input;
  const configDir = subscriptionDir(deps.dataDir, source.id);
  const workDir = join(configDir, "work");
  await mkdir(workDir, { recursive: true, mode: 0o700 });
  return {
    cwd: workDir,
    env: claudeEnv({
      configDir,
      token: deps.vault.resolve(source.workspaceId, apiKeyRefOf(source)),
    }),
    tools: [],
    settingSources: [],
    mcpServers: { [claudeServerName]: input.tools },
    allowedTools: [`mcp__${claudeServerName}__*`],
    // Anything else asks: refuse it, Claude's own tools never run here (D-040).
    canUseTool: async () => ({
      behavior: "deny",
      message: translate(locale, "runs:model.toolNotAllowed"),
    }),
    systemPrompt: input.instructions,
    model: input.model,
    includePartialMessages: true,
    abortController: input.controller,
    ...(effort && { effort }),
  };
}
