/** The whole environment of a Claude process: never process.env, so no inherited ANTHROPIC_API_KEY or CLAUDE_CODE_OAUTH_* (D-040). */
export function claudeEnv(input: {
  configDir: string;
  token: string;
}): Record<string, string> {
  return {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    LANG: "C.UTF-8",
    HOME: input.configDir,
    CLAUDE_CONFIG_DIR: input.configDir,
    CLAUDE_CODE_OAUTH_TOKEN: input.token,
    DISABLE_AUTOUPDATER: "1",
  };
}
