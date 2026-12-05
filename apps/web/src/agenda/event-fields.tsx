import { eventRepeatSchema, type SidebarMember } from "@chagent/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { type EventDraft, withStart } from "./event-draft.ts";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is the child
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

type Props = {
  draft: EventDraft;
  agents: readonly SidebarMember[];
  onChange: (draft: EventDraft) => void;
};

function When({ draft, onChange }: Omit<Props, "agents">) {
  const { t } = useTranslation("rooms");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("agenda.event.start")}>
        <input
          type="datetime-local"
          className={fieldClass}
          value={draft.start}
          onChange={(event) => onChange(withStart(draft, event.target.value))}
        />
      </Field>
      <Field label={t("agenda.event.end")}>
        <input
          type="datetime-local"
          className={fieldClass}
          value={draft.end}
          min={draft.start}
          onChange={(event) => onChange({ ...draft, end: event.target.value })}
        />
      </Field>
    </div>
  );
}

function Who({ draft, agents, onChange }: Props) {
  const { t } = useTranslation("rooms");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={t("agenda.event.repeat")}>
        <select
          className={fieldClass}
          value={draft.repeat}
          onChange={(event) =>
            onChange({
              ...draft,
              repeat: eventRepeatSchema.parse(event.target.value),
            })
          }
        >
          {eventRepeatSchema.options.map((repeat) => (
            <option key={repeat} value={repeat}>
              {t(`agenda.event.repeats.${repeat}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("agenda.event.agent")}>
        <select
          className={fieldClass}
          value={draft.agentMemberId}
          onChange={(event) =>
            onChange({ ...draft, agentMemberId: event.target.value })
          }
        >
          <option value="">{t("agenda.event.pickAgent")}</option>
          {agents.map((agent) => (
            <option key={agent.id} value={agent.id}>
              {agent.displayName}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

export function EventFields({ draft, agents, onChange }: Props) {
  const { t } = useTranslation("rooms");
  return (
    <>
      <Field label={t("agenda.event.title")}>
        <input
          className={fieldClass}
          value={draft.title}
          maxLength={120}
          autoComplete="off"
          onChange={(event) =>
            onChange({ ...draft, title: event.target.value })
          }
        />
      </Field>
      <Field label={t("agenda.event.description")}>
        <textarea
          className={`${fieldClass} py-2`}
          rows={4}
          maxLength={4000}
          value={draft.description}
          placeholder={t("agenda.event.descriptionPlaceholder")}
          onChange={(event) =>
            onChange({ ...draft, description: event.target.value })
          }
        />
      </Field>
      <When draft={draft} onChange={onChange} />
      <Who draft={draft} agents={agents} onChange={onChange} />
    </>
  );
}
