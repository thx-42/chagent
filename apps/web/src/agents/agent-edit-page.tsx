import type { AgentDetail } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { ComputerSettings } from "../computer/computer-settings.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { AgentIdentity, Field } from "./agent-identity.tsx";
import { EffortPicker } from "./effort-picker.tsx";
import { type AgentForm, buildUpdateInput } from "./form.ts";
import { ModelPicker } from "./model-picker.tsx";
import { parseUpdate, useAgent, useUpdateAgent } from "./queries.ts";

const fieldClass = "flex flex-col gap-1 text-sm font-semibold";

function failureText(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  return "L’enregistrement a échoué. Réessayez dans un instant.";
}

function initialForm(detail: AgentDetail): AgentForm {
  const { header } = detail.file;
  return {
    name: header.name,
    title: header.title ?? "",
    // Older files could hold several lines; the profile shows one.
    description: header.description.replace(/\s*\n\s*/g, " "),
    provider: header.provider,
    model: header.model,
    body: detail.file.body,
    appearance: header.appearance,
    effort: header.effort ?? "",
    effortMax: header.effortMax ?? "high",
  };
}

type FieldsProps = {
  detail: AgentDetail;
  form: AgentForm;
  update: (patch: Partial<AgentForm>) => void;
};

/** Left column: who the agent is and how it works. */
function SettingsColumn({ detail, form, update }: FieldsProps) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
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
      <label htmlFor="agent-edit-body" className={fieldClass}>
        Corps du fichier .md
        <textarea
          id="agent-edit-body"
          value={form.body}
          onChange={(event) => update({ body: event.target.value })}
          maxLength={20000}
          rows={14}
          className="w-full rounded-md border border-line bg-sunken px-3 py-2 font-mono text-sm font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </label>
    </div>
  );
}

function SaveBar({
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

function AgentEditForm({ detail }: { detail: AgentDetail }) {
  const [form, setForm] = useState<AgentForm>(() => initialForm(detail));
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);
  const mutation = useUpdateAgent(detail.id);
  const navigate = useNavigate();
  const openDm = useOpenDm();
  const dms = useDms();

  function update(patch: Partial<AgentForm>) {
    setSaved(false);
    setForm((current) => ({ ...current, ...patch }));
  }

  async function submit() {
    setError(undefined);
    setSaved(false);
    const parsed = parseUpdate(buildUpdateInput(form));
    if (!parsed.success) {
      setError(
        "Vérifiez le nom, le titre, la description (120 caractères, une ligne), le fournisseur et le modèle.",
      );
      return;
    }
    try {
      await mutation.mutateAsync(parsed.data);
      setSaved(true);
    } catch (failure) {
      setError(failureText(failure));
    }
  }

  async function sendDm() {
    setError(undefined);
    try {
      const result = await openDm.mutateAsync(detail.id);
      await dms.refetch();
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: {
          workspaceId: detail.workspaceId,
          threadId: result.threadId,
        },
      });
    } catch (failure) {
      setError(failureText(failure));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 p-4 lg:p-6">
      <AgentIdentity
        detail={detail}
        onSendDm={() => void sendDm()}
        sending={openDm.isPending}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <SettingsColumn detail={detail} form={form} update={update} />
        <div className="flex flex-col gap-4 lg:sticky lg:top-4">
          <CatStudio
            seed={detail.file.header.handle}
            kind="agent"
            appearance={form.appearance}
            onChange={(appearance) => update({ appearance })}
          />
          <ComputerSettings
            agentId={detail.id}
            agentName={detail.file.header.name}
          />
        </div>
      </div>
      <SaveBar
        error={error}
        saved={saved}
        pending={mutation.isPending}
        onSubmit={() => void submit()}
      />
    </section>
  );
}

export function AgentEditPage({ agentId }: { agentId: string }) {
  const query = useAgent(agentId);
  if (query.isPending) {
    return <p className="p-6 text-center text-sm text-muted">Chargement…</p>;
  }
  if (query.isError) {
    return (
      <p role="alert" className="p-6 text-center text-sm text-danger">
        Cet agent est introuvable.
      </p>
    );
  }
  return <AgentEditForm detail={query.data} />;
}
