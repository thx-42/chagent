import {
  type ProjectAgentRight,
  projectAgentRightSchema,
  type SidebarMember,
} from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { errorText } from "../settings/errors.ts";
import {
  useProjectAgentRights,
  useSetProjectAgentRight,
} from "./agent-queries.ts";
import { Choice, Section } from "./new-project-dialog.tsx";

const rights = projectAgentRightSchema.options;

function AgentRow(props: {
  member: SidebarMember | undefined;
  name: string;
  right: ProjectAgentRight;
  disabled: boolean;
  onChange: (right: ProjectAgentRight) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex min-h-[46px] items-center gap-4 border-b border-line text-[13px]">
      <span className="flex w-[180px] flex-none items-center gap-2.5 truncate">
        <MemberAvatar member={props.member} size={22} />
        <span className="truncate">{props.name}</span>
      </span>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own frame and legend. */}
      <div role="group" aria-label={props.name}>
        <Choice<ProjectAgentRight>
          values={rights}
          value={props.right}
          disabled={props.disabled}
          label={(right) => t(`settings.rights.${right}`)}
          onChange={props.onChange}
        />
      </div>
    </div>
  );
}

/**
 * What each agent of the workspace may do in the project (D-141). A choice is
 * saved at once: it is not part of the form's « Enregistrer ».
 */
export function AgentsSection({
  workspaceId,
  projectId,
  readOnly,
}: {
  workspaceId: string;
  projectId: string;
  readOnly: boolean;
}) {
  const { t } = useTranslation("projects");
  const list = useProjectAgentRights(workspaceId, projectId);
  const set = useSetProjectAgentRight(workspaceId, projectId);
  const members = useSidebar(workspaceId).data?.members ?? [];
  const agents = list.data?.agents ?? [];
  const error = list.error ?? set.error;
  return (
    <Section title={t("settings.agents")}>
      <div className="flex flex-col">
        {agents.map((agent) => {
          const member = members.find((m) => m.agentId === agent.agentId);
          return (
            <AgentRow
              key={agent.agentId}
              member={member}
              name={member?.displayName ?? agent.agentId}
              right={agent.right}
              disabled={readOnly || set.isPending}
              onChange={(right) =>
                set.mutate({ agentId: agent.agentId, right })
              }
            />
          );
        })}
      </div>
      {list.isSuccess && agents.length === 0 ? (
        <p className="t3 text-xs">{t("settings.noAgents")}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {errorText(error)}
        </p>
      ) : null}
    </Section>
  );
}
