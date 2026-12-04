import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Every Codex tool that could act on the server machine is turned off (D-041).
const configToml = `cli_auth_credentials_store = "file"
approval_policy = "on-request"
sandbox_mode = "read-only"
web_search = "disabled"
check_for_update_on_startup = false

[features]
shell_tool = false
unified_exec = false
view_image = false
apps = false
plugins = false
remote_plugin = false
plugin_sharing = false
memories = false
browser_use = false
browser_use_external = false
browser_use_full_cdp_access = false
in_app_browser = false
computer_use = false
code_mode_host = false
hooks = false
image_generation = false
multi_agent = false
goals = false
tool_suggest = false
skill_search = false
skill_mcp_dependency_install = false
workspace_dependencies = false
in_app_local_automation = false
daemon_auto_start = false
daemon_updates = false
in_app_updates = false
shell_snapshot = false
`;

/** Writes the config.toml that disables every Codex tool acting on the server machine (D-041). */
export async function writeCodexConfig(codexHome: string): Promise<void> {
  await mkdir(codexHome, { recursive: true, mode: 0o700 });
  await writeFile(join(codexHome, "config.toml"), configToml, { mode: 0o600 });
}
