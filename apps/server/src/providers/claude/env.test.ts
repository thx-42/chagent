import { expect, test } from "vitest";
import { claudeEnv } from "./env.ts";

function restore(name: string, value: string | undefined): void {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
}

test("builds a clean environment with only its six keys", () => {
  const previousApiKey = process.env.ANTHROPIC_API_KEY;
  const previousToken = process.env.CLAUDE_CODE_OAUTH_TOKEN;
  process.env.ANTHROPIC_API_KEY = "sk-ant-api03-must-not-leak";
  process.env.CLAUDE_CODE_OAUTH_TOKEN = "stale-oauth-token";
  try {
    const configDir = "/tmp/chagent-claude-test";
    const token = "sk-ant-oat01-new-token";
    const env = claudeEnv({ configDir, token });
    expect(Object.keys(env).sort()).toEqual(
      [
        "PATH",
        "LANG",
        "HOME",
        "CLAUDE_CONFIG_DIR",
        "CLAUDE_CODE_OAUTH_TOKEN",
        "DISABLE_AUTOUPDATER",
      ].sort(),
    );
    expect(env).toEqual({
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      LANG: "C.UTF-8",
      HOME: configDir,
      CLAUDE_CONFIG_DIR: configDir,
      CLAUDE_CODE_OAUTH_TOKEN: token,
      DISABLE_AUTOUPDATER: "1",
    });
    expect(env).not.toHaveProperty("ANTHROPIC_API_KEY");
  } finally {
    restore("ANTHROPIC_API_KEY", previousApiKey);
    restore("CLAUDE_CODE_OAUTH_TOKEN", previousToken);
  }
});
