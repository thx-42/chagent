import { isMcpToolName, type ToolCall } from "@chagent/shared";
import { i18n } from "../i18n/i18n.ts";

/** How a call introduces itself: what is used, and who provides it. */
export type ToolView = {
  name: string;
  /** Only for the tool of an MCP server. */
  provider?: { server: string; title: string };
};

/** `search_threads`, `listFiles`: as words. */
export function humanize(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words.slice(0, 1).toUpperCase() + words.slice(1);
}

type Call = Pick<ToolCall, "toolName" | "summary" | "input" | "source">;

function ownName(call: Call): string {
  switch (call.toolName) {
    case "bash": {
      // What the agent says the command does; the command itself is unfolded.
      const told = call.input?.description;
      return typeof told === "string" && told !== ""
        ? told
        : i18n.t("chat:tool.terminal");
    }
    case "read_file":
      return i18n.t("chat:tool.readFile");
    case "write_file":
      return i18n.t("chat:tool.writeFile");
    case "edit_file":
      return i18n.t("chat:tool.editFile");
    case "python": {
      const told = call.input?.description;
      return typeof told === "string" && told !== ""
        ? told
        : i18n.t("chat:tool.python");
    }
    case "lsp":
      return i18n.t("chat:tool.lsp");
    case "use_skill":
      return i18n.t("chat:tool.skill", { name: humanize(call.summary) });
    case "list_skills":
      return i18n.t("chat:tool.listSkills");
    case "find_tools":
      return i18n.t("chat:tool.findTools");
    default:
      return humanize(call.toolName);
  }
}

export function toolView(call: Call): ToolView {
  if (!isMcpToolName(call.toolName)) return { name: ownName(call) };
  const [server = "", ...tool] = call.toolName.split("__");
  return {
    name: call.source?.tool ?? humanize(tool.join("__")),
    provider: {
      server: call.source?.server ?? server,
      title: call.source?.title ?? humanize(server),
    },
  };
}
