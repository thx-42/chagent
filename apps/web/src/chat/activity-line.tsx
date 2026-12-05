import { isMcpToolName, type Run, type SidebarMember } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { i18n } from "../i18n/i18n.ts";
import { Button } from "../ui/button.tsx";
import { humanize, toolView } from "./tool-view.ts";
import { useWaitingForComputer } from "./waiting-computer.ts";

export type ActiveAgent = {
  name: string;
  /** "writing", the tool being used, or null when thinking. */
  doing: string | null;
  /** The agent is queued for a computer instead of working. */
  waitingForComputer?: boolean;
};

function phrase(agent: ActiveAgent): string {
  if (agent.waitingForComputer === true) {
    return i18n.t("chat:activity.waitingComputer");
  }
  const doing = agent.doing;
  if (doing === null) return i18n.t("chat:activity.thinking");
  if (isMcpToolName(doing)) {
    const { name, provider } = toolView({ toolName: doing, summary: "" });
    return i18n.t("chat:activity.mcpTool", {
      tool: `${provider?.title} · ${name}`,
    });
  }
  switch (doing) {
    case "bash":
      return i18n.t("chat:activity.bash");
    case "read_file":
      return i18n.t("chat:activity.readFile");
    case "write_file":
      return i18n.t("chat:activity.writeFile");
    case "edit_file":
      return i18n.t("chat:activity.editFile");
    case "python":
      return i18n.t("chat:activity.python");
    case "lsp":
      return i18n.t("chat:activity.lsp");
    case "delegate_task":
      return i18n.t("chat:activity.delegate");
    case "use_skill":
    case "list_skills":
      return i18n.t("chat:activity.skill");
    case "find_tools":
      return i18n.t("chat:activity.findTools");
    case "propose_mcp_server":
      return i18n.t("chat:activity.proposeMcp");
    case "writing":
      return i18n.t("chat:activity.writing");
    case "show_ui":
      return i18n.t("chat:activity.showUi");
    case "show_html":
      return i18n.t("chat:activity.showHtml");
    case "ask_user":
      return i18n.t("chat:activity.askUser");
    case "ask_choices":
      return i18n.t("chat:activity.askChoices");
    case "propose_profile":
      return i18n.t("chat:activity.proposeProfile");
    default:
      return i18n.t("chat:activity.otherTool", { tool: humanize(doing) });
  }
}

/** Human sentence shown above the composer while agents work. */
export function activityText(agents: readonly ActiveAgent[]): string {
  const [first, second] = agents;
  if (first === undefined) return "";
  if (agents.length >= 3 && second !== undefined) {
    return i18n.t("chat:activity.others", {
      count: agents.length - 2,
      first: first.name,
      second: second.name,
    });
  }
  const parts = agents.map((agent) => `${agent.name} ${phrase(agent)}`);
  return i18n.t("chat:activity.line", { parts: parts.join(" · ") });
}

function nameOf(member: SidebarMember | undefined, fallback: string): string {
  return member?.displayName ?? fallback;
}

/** A task paused until the human allows an action or answers. */
function WaitingLine({
  runs,
  members,
  onCancel,
}: {
  runs: readonly Run[];
  members: readonly SidebarMember[];
  onCancel: (runId: string) => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  const unknownAgent = t("activity.unknownAgent");
  const names = runs.map((run) =>
    nameOf(
      members.find((member) => member.id === run.agentMemberId),
      unknownAgent,
    ),
  );
  return (
    <div className="flex min-h-6 flex-none items-center gap-2 bg-surface px-4 text-xs text-warn">
      <span className="min-w-0 truncate">
        {t("activity.waiting", {
          count: runs.length,
          names: names.join(", "),
        })}
      </span>
      <Button
        variant="ghost"
        className="ml-auto min-h-0 px-2 py-0 text-xs text-danger"
        onClick={() => {
          for (const run of runs) void onCancel(run.id);
        }}
      >
        {t("activity.stopTask")}
      </Button>
    </div>
  );
}

export function ActivityLine({
  runs,
  members,
  onCancel,
}: {
  runs: readonly Run[];
  members: readonly SidebarMember[];
  onCancel: (runId: string) => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  const active = runs.filter((run) => run.status === "running");
  const waiting = runs.filter((run) => run.status === "waiting");
  const byId = new Map(members.map((member) => [member.id, member]));
  const agentIds = [
    ...new Set(
      active.flatMap((run) => {
        const agentId = byId.get(run.agentMemberId)?.agentId;
        return agentId === undefined ? [] : [agentId];
      }),
    ),
  ];
  const waitingComputers = useWaitingForComputer(agentIds);
  if (active.length === 0) {
    return waiting.length === 0 ? null : (
      <WaitingLine runs={waiting} members={members} onCancel={onCancel} />
    );
  }

  const agents: ActiveAgent[] = active.map((run) => {
    const member = byId.get(run.agentMemberId);
    const agentId = member?.agentId;
    const waitingForComputer =
      agentId !== undefined && waitingComputers.has(agentId);
    return {
      name: nameOf(member, t("activity.unknownAgent")),
      doing: run.doing ?? null,
      ...(waitingForComputer ? { waitingForComputer: true } : {}),
    };
  });

  return (
    <div className="flex min-h-6 flex-none items-center gap-2 bg-surface px-4 text-xs text-muted">
      <span className="flex flex-none -space-x-1" aria-hidden="true">
        {active.map((run) => {
          const member = byId.get(run.agentMemberId);
          return (
            <CatAvatar
              key={run.id}
              seed={member?.handle ?? run.agentMemberId}
              kind="agent"
              size={16}
              writing={run.doing === "writing"}
              {...(member?.appearance === undefined
                ? {}
                : { appearance: member.appearance })}
            />
          );
        })}
      </span>
      <span className="min-w-0 truncate">{activityText(agents)}</span>
      <span className="flex flex-none items-center gap-0.5" aria-hidden="true">
        <i className="size-[3px] animate-pulse rounded-full bg-muted" />
        <i className="size-[3px] animate-pulse rounded-full bg-muted [animation-delay:150ms]" />
        <i className="size-[3px] animate-pulse rounded-full bg-muted [animation-delay:300ms]" />
      </span>
      <Button
        variant="ghost"
        className="ml-auto min-h-0 px-2 py-0 text-xs text-danger"
        onClick={() => {
          for (const run of active) void onCancel(run.id);
        }}
      >
        {t("activity.stop")}
      </Button>
    </div>
  );
}
