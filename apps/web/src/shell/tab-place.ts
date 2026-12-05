import { type AgentTab, agentTabSchema } from "../agents/agent-tabs.tsx";
import {
  type SettingsSection,
  settingsSectionSchema,
} from "../settings/settings-sections.ts";

/** What a tab shows, read from its address. */
export type TabPlace =
  | { type: "thread"; workspaceId: string; threadId: string }
  | { type: "workspace"; workspaceId: string }
  | { type: "agent"; agentId: string; tab: AgentTab | undefined }
  | { type: "agents" }
  | { type: "messages" }
  | { type: "settings"; section: SettingsSection }
  | { type: "other" };

export function tabPlace(href: string): TabPlace {
  const url = new URL(href, "http://chagent.invalid");
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [first, second, third, fourth] = parts;
  if (first === "w" && second !== undefined) {
    if (third === "t" && fourth !== undefined) {
      return { type: "thread", workspaceId: second, threadId: fourth };
    }
    return { type: "workspace", workspaceId: second };
  }
  if (first === "agents") {
    if (second === undefined) return { type: "agents" };
    const tab = agentTabSchema.safeParse(url.searchParams.get("tab")).data;
    return { type: "agent", agentId: second, tab };
  }
  if (first === "messages") return { type: "messages" };
  if (first === "settings") {
    const section = settingsSectionSchema.safeParse(
      url.searchParams.get("section"),
    ).data;
    return { type: "settings", section: section ?? "profile" };
  }
  return { type: "other" };
}
