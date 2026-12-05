import type { ToolCall } from "@chagent/shared";
import { i18n } from "../i18n/i18n.ts";

type Call = Pick<ToolCall, "toolName" | "summary" | "input">;

// A skill's folder as `use_skill` copies it: at the home of the computer, so a
// `src/skills/…` of some project is not mistaken for it.
const folder =
  /(?:^|[\s'"=;&|(])(?:\.\/|~\/|\/home\/agent\/)?skills\/([a-z][a-z0-9-]{1,63})(?=[/\s'";&|)]|$)/;

function skillRunBy(call: Call): string | undefined {
  const field = { bash: "command", python: "code" }[call.toolName];
  if (field === undefined) return undefined;
  for (const value of [call.input?.[field], call.input?.cwd]) {
    const name =
      typeof value === "string" ? folder.exec(value)?.[1] : undefined;
    if (name) return name;
  }
  return undefined;
}

function readable(name: string): string {
  const words = name.replaceAll("-", " ");
  return words.slice(0, 1).toUpperCase() + words.slice(1);
}

/**
 * The sentence of a call about a skill: listing, loading, publishing, or
 * running one of its files. Undefined for any other call.
 */
export function skillSentence(call: Call): string | undefined {
  if (call.toolName === "list_skills") return i18n.t("chat:tool.listSkills");
  if (call.toolName === "use_skill") {
    return i18n.t("chat:tool.skill", { name: readable(call.summary) });
  }
  if (call.toolName === "publish_skill") {
    return i18n.t("chat:tool.publishSkill", { name: readable(call.summary) });
  }
  const name = skillRunBy(call);
  if (name === undefined) return undefined;
  const detail = call.input?.description;
  return typeof detail === "string" && detail !== ""
    ? i18n.t("chat:tool.skillCommand", { name: readable(name), detail })
    : i18n.t("chat:tool.skill", { name: readable(name) });
}
