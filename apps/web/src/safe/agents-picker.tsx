import type { SidebarMember } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { AgentChecks } from "../picker/agent-checks.tsx";

type Access = { allAgents: boolean; agentIds: string[] };

/** Which agents may use an item: none by default, some, or all. */
export function AgentsPicker(props: {
  members: SidebarMember[];
  value: Access;
  onChange: (value: Access) => void;
}) {
  const { t } = useTranslation("safe");
  const { value, onChange } = props;
  const agents = props.members.filter((member) => member.kind === "agent");
  function toggle(id: string, on: boolean) {
    const others = value.agentIds.filter((agentId) => agentId !== id);
    onChange({ ...value, agentIds: on ? [...others, id] : others });
  }
  return (
    <fieldset className="flex flex-col gap-1 text-sm">
      <legend className="mb-1 font-semibold">{t("form.agents")}</legend>
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.allAgents}
          onChange={(event) =>
            onChange({ ...value, allAgents: event.target.checked })
          }
        />
        {t("form.allAgents")}
      </label>
      {value.allAgents ? null : (
        <AgentChecks
          legend={t("form.agents")}
          hideLegend
          options={agents}
          picked={value.agentIds}
          onToggle={toggle}
        />
      )}
      <small className="text-xs text-muted">{t("form.agentsHint")}</small>
    </fieldset>
  );
}
