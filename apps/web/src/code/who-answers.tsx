import type { ProjectSession, SessionResponder } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelPicker } from "../agents/model-picker.tsx";
import { FormDialog } from "../app-views/form-dialog.tsx";
import { useSidebar } from "../app-views/queries.ts";
import { cn } from "../lib/cn.ts";
import { useSetResponder } from "./sessions-queries.ts";

const efforts = ["low", "medium", "high", "xhigh"] as const;

/** The chip that says who answers, and the dialog that changes it (D-175). */
export function WhoAnswers({
  workspaceId,
  session,
}: {
  workspaceId: string;
  session: ProjectSession;
}) {
  const { t } = useTranslation("projects");
  const [open, setOpen] = useState(false);
  const members = useSidebar(workspaceId).data?.members ?? [];
  const agent = members.find((member) => member.id === session.agentMemberId);
  const now = session.responder;
  const label =
    now.kind === "model"
      ? now.model
      : (agent?.displayName ?? t("code.who.agent"));
  return (
    <>
      <button
        type="button"
        className="chip h-6 text-[12px]"
        disabled={session.state !== "active"}
        onClick={() => setOpen(true)}
      >
        {t("code.who.as", { name: label })}
      </button>
      {open ? (
        <WhoDialog
          workspaceId={workspaceId}
          session={session}
          agentName={agent?.displayName ?? ""}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

function WhoDialog({
  workspaceId,
  session,
  agentName,
  onClose,
}: {
  workspaceId: string;
  session: ProjectSession;
  agentName: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const set = useSetResponder(workspaceId, session);
  const start = session.responder;
  const [kind, setKind] = useState<SessionResponder["kind"]>(start.kind);
  const [provider, setProvider] = useState(
    start.kind === "model" ? start.provider : "",
  );
  const [model, setModel] = useState(start.kind === "model" ? start.model : "");
  const [effort, setEffort] = useState<(typeof efforts)[number] | undefined>(
    start.kind === "model" ? start.effort : undefined,
  );
  const ready = kind === "agent" || (provider !== "" && model !== "");
  return (
    <FormDialog
      title={t("code.who.title")}
      submitLabel={t("code.who.apply")}
      canSubmit={ready}
      state={set}
      onClose={onClose}
      onSubmit={() =>
        set.mutate(
          kind === "agent"
            ? { kind: "agent" }
            : { kind: "model", provider, model, ...(effort && { effort }) },
          { onSuccess: onClose },
        )
      }
    >
      <div className="seg">
        {(["agent", "model"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={kind === option}
            className={cn(kind === option && "on")}
            onClick={() => setKind(option)}
          >
            {option === "agent"
              ? agentName || t("code.who.agent")
              : t("code.who.model")}
          </button>
        ))}
      </div>
      {kind === "model" ? (
        <>
          <ModelPicker
            workspaceId={workspaceId}
            provider={provider}
            model={model}
            onChange={(patch) => {
              if (patch.provider !== undefined) setProvider(patch.provider);
              if (patch.model !== undefined) setModel(patch.model);
            }}
          />
          <div className="flex items-center gap-2 text-sm">
            <span className="label">{t("code.who.effort")}</span>
            <div className="seg">
              <button
                type="button"
                className={cn(effort === undefined && "on")}
                onClick={() => setEffort(undefined)}
              >
                {t("code.who.effortNone")}
              </button>
              {efforts.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={cn(effort === level && "on")}
                  onClick={() => setEffort(level)}
                >
                  {t(`code.who.effortLevels.${level}`)}
                </button>
              ))}
            </div>
          </div>
          <p className="t3 text-sm">{t("code.who.hint")}</p>
        </>
      ) : null}
    </FormDialog>
  );
}
