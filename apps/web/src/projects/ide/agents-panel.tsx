import type { ProjectAgentRight, SidebarMember } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../../avatar/member-avatar.tsx";
import { errorText } from "../../settings/errors.ts";
import { useProjectAgentRights } from "../agent-queries.ts";
import { type FileWrites, writesByFile } from "./agent-edits-model.ts";
import { RelativeTime } from "./git/relative-time.tsx";
import type { AgentActivity } from "./use-agent-activity.tsx";

type Open = (path: string, line: number, column: number) => void;

function WriteRow({ write, onOpen }: { write: FileWrites; onOpen: Open }) {
  const { t } = useTranslation("projects");
  const name = write.path.split("/").pop() ?? write.path;
  return (
    <button
      type="button"
      title={write.path}
      onClick={() => onOpen(write.path, write.startLine, 1)}
      className="row min-h-8 w-full items-center gap-2 rounded-sm px-2 text-left text-[12.5px]"
    >
      <span className="min-w-0 flex-1 truncate">{name}</span>
      <span className="t3 mono flex-none text-[11.5px]">
        {t("ide.agents.lines", {
          start: write.startLine,
          end: write.endLine,
        })}
      </span>
      <span className="t3 flex-none text-[11.5px]">
        <RelativeTime date={write.at} />
      </span>
    </button>
  );
}

function AgentBlock(props: {
  member: SidebarMember | undefined;
  name: string;
  right: ProjectAgentRight;
  writes: FileWrites[];
  onOpen: Open;
}) {
  const { t } = useTranslation("projects");
  return (
    <section className="flex flex-col gap-0.5">
      <div className="flex h-9 items-center gap-2.5 px-2">
        <MemberAvatar member={props.member} size={22} />
        <span className="min-w-0 flex-1 truncate font-medium">
          {props.name}
        </span>
        <span className="chip">{t(`settings.rights.${props.right}`)}</span>
      </div>
      {props.writes.length === 0 ? (
        <p className="t3 px-2 pb-1 text-xs">{t("ide.agents.noWrites")}</p>
      ) : (
        props.writes.map((write) => (
          <WriteRow key={write.path} write={write} onOpen={props.onOpen} />
        ))
      )}
    </section>
  );
}

/** The agents allowed in the project, their right, and where each wrote last. */
export function AgentsPanel(props: {
  workspaceId: string;
  projectId: string;
  agents: AgentActivity;
  onOpen: Open;
}) {
  const { t } = useTranslation("projects");
  const rights = useProjectAgentRights(props.workspaceId, props.projectId);
  const allowed = (rights.data?.agents ?? []).filter(
    (agent) => agent.right !== "none",
  );
  const members = [...props.agents.members.values()];
  return (
    <aside className="flex min-h-0 w-[248px] flex-none flex-col border-r border-line bg-panel text-[13px]">
      <div className="flex h-10 flex-none items-center px-3.5">
        <span className="eyebrow flex-1 truncate">{t("ide.views.agents")}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1.5 pb-2">
        {rights.isError ? (
          <p role="alert" className="px-2 text-xs text-danger">
            {errorText(rights.error)}
          </p>
        ) : null}
        {rights.isSuccess && allowed.length === 0 ? (
          <p className="t3 px-2 text-xs">{t("ide.agents.none")}</p>
        ) : null}
        {allowed.map((agent) => {
          const member = members.find((m) => m.agentId === agent.agentId);
          return (
            <AgentBlock
              key={agent.agentId}
              member={member}
              name={member?.displayName ?? agent.agentId}
              right={agent.right}
              writes={member ? writesByFile(props.agents.edits, member.id) : []}
              onOpen={props.onOpen}
            />
          );
        })}
      </div>
    </aside>
  );
}
