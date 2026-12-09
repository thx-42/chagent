import type { Project, ProjectSession } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FormDialog, fieldClass } from "../app-views/form-dialog.tsx";
import { useSidebar } from "../app-views/queries.ts";
import {
  useProjectAgentRights,
  useProjectLead,
} from "../projects/agent-queries.ts";
import { useCreateSession } from "./sessions-queries.ts";

/**
 * A new session of a project (D-172): who works in it, and whether it keeps a
 * branch of its own. Only agents that may edit the project are offered.
 */
export function NewSessionDialog({
  workspaceId,
  project,
  card,
  onClose,
  onCreated,
}: {
  workspaceId: string;
  project: Project;
  /** The task card the session works for: it follows the session (D-179). */
  card?: { id: string; title: string };
  onClose: () => void;
  onCreated: (session: ProjectSession) => void;
}) {
  const { t } = useTranslation("projects");
  const members = useSidebar(workspaceId).data?.members ?? [];
  const rights = useProjectAgentRights(workspaceId, project.id).data;
  const lead = useProjectLead(workspaceId, project.id).data?.lead;
  const editors = members.filter(
    (member) =>
      member.kind === "agent" &&
      rights?.agents.some(
        (entry) => entry.agentId === member.agentId && entry.right === "edit",
      ),
  );
  const [title, setTitle] = useState(card?.title ?? t("code.defaultTitle"));
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const [ownBranch, setOwnBranch] = useState(true);
  const create = useCreateSession(workspaceId, project.id);
  // The project's lead when it may edit, else the first agent that may.
  const leadId = lead?.kind === "agent" ? lead.memberId : undefined;
  const agentMemberId =
    chosen ??
    editors.find((member) => member.id === leadId)?.id ??
    editors[0]?.id;
  return (
    <FormDialog
      title={t("code.newTitle", { name: project.name })}
      submitLabel={t("code.start")}
      canSubmit={agentMemberId !== undefined && title.trim() !== ""}
      state={create}
      onClose={onClose}
      onSubmit={() => {
        if (agentMemberId === undefined) return;
        create.mutate(
          {
            agentMemberId,
            title: title.trim(),
            ownBranch,
            ...(card && { cardId: card.id }),
          },
          { onSuccess: onCreated },
        );
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="label">{t("code.titleLabel")}</span>
        <input
          className={fieldClass}
          value={title}
          maxLength={120}
          onChange={(event) => setTitle(event.target.value)}
        />
      </label>
      {editors.length === 0 ? (
        <p role="note" className="t3 text-sm">
          {t("code.noEditor")}
        </p>
      ) : (
        <label className="flex flex-col gap-1.5 text-sm">
          <span className="label">{t("code.agentLabel")}</span>
          <select
            className={fieldClass}
            value={agentMemberId}
            onChange={(event) => setChosen(event.target.value)}
          >
            {editors.map((member) => (
              <option key={member.id} value={member.id}>
                {member.displayName}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          checked={ownBranch}
          onChange={(event) => setOwnBranch(event.target.checked)}
          className="mt-1"
        />
        <span>
          <span className="font-medium">{t("code.ownBranch")}</span>
          <span className="t3 block">{t("code.ownBranchHint")}</span>
        </span>
      </label>
    </FormDialog>
  );
}
