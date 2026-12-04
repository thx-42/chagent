import type { AgentDetail } from "@chagent/shared";
import { ComputerSettings } from "../computer/computer-settings.tsx";
import { Button } from "../ui/button.tsx";
import { Field } from "./agent-identity.tsx";
import type { AgentTab } from "./agent-tabs.tsx";
import { EffortPicker } from "./effort-picker.tsx";
import type { AgentForm } from "./form.ts";
import { ModelPicker } from "./model-picker.tsx";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

type FieldsProps = {
  detail: AgentDetail;
  form: AgentForm;
  update: (patch: Partial<AgentForm>) => void;
};

function ProfilePanel({ form, update }: FieldsProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="agent-edit-name"
          label="Nom"
          value={form.name}
          onChange={(name) => update({ name })}
          maxLength={64}
        />
        <Field
          id="agent-edit-title"
          label="Titre (son rôle)"
          value={form.title}
          onChange={(title) => update({ title })}
          maxLength={40}
        />
      </div>
      <Field
        id="agent-edit-description"
        label="Description (une ligne)"
        value={form.description}
        onChange={(description) => update({ description })}
        maxLength={120}
      />
    </>
  );
}

function ModelPanel({ detail, form, update }: FieldsProps) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <ModelPicker
          workspaceId={detail.workspaceId}
          provider={form.provider}
          model={form.model}
          onChange={update}
        />
      </div>
      <EffortPicker
        effort={form.effort}
        effortMax={form.effortMax}
        onChange={update}
      />
    </>
  );
}

function InstructionsPanel({ form, update }: FieldsProps) {
  return (
    <label htmlFor="agent-edit-body" className={fieldClass}>
      Son fichier .md : rôle, personnalité, consignes
      <textarea
        id="agent-edit-body"
        value={form.body}
        onChange={(event) => update({ body: event.target.value })}
        maxLength={20000}
        rows={22}
        className="w-full rounded-md border border-line bg-sunken px-3 py-2 font-mono text-sm font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
    </label>
  );
}

/** What one tab shows, in the left column. */
export function TabPanel(props: FieldsProps & { tab: AgentTab }) {
  const { tab, detail } = props;
  if (tab === "ordinateur") {
    return (
      <ComputerSettings
        agentId={detail.id}
        agentName={detail.file.header.name}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {tab === "profil" ? <ProfilePanel {...props} /> : null}
      {tab === "modele" ? <ModelPanel {...props} /> : null}
      {tab === "instructions" ? <InstructionsPanel {...props} /> : null}
    </div>
  );
}

export function SaveBar({
  error,
  saved,
  pending,
  onSubmit,
}: {
  error: string | undefined;
  saved: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button onClick={onSubmit} disabled={pending}>
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {saved ? (
        <p role="status" className="text-sm text-accent">
          Modifications enregistrées.
        </p>
      ) : null}
    </div>
  );
}
