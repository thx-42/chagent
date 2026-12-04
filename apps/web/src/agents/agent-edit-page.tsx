import type { AgentDetail } from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { type Dispatch, type SetStateAction, useState } from "react";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import {
  type AgentAnswers,
  initialAgentAnswers,
} from "../onboarding/agent-draft.ts";
import { AppearanceStep, ModelStep } from "../onboarding/agent-model-steps.tsx";
import { Button } from "../ui/button.tsx";
import { AgentIdentity, Field } from "./agent-identity.tsx";
import { type AgentForm, buildUpdateInput } from "./form.ts";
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
    description: header.description,
    provider: header.provider,
    model: header.model,
    body: detail.file.body,
    hue: header.appearance.hue,
    pattern: header.appearance.pattern,
  };
}

function answersFor(detail: AgentDetail, form: AgentForm): AgentAnswers {
  return {
    ...initialAgentAnswers,
    handle: detail.file.header.handle,
    name: form.name,
    provider: form.provider,
    model: form.model,
    hue: form.hue,
    pattern: form.pattern,
  };
}

function agentPatch(patch: Partial<AgentAnswers>): Partial<AgentForm> {
  return {
    ...(patch.name === undefined ? {} : { name: patch.name }),
    ...(patch.provider === undefined ? {} : { provider: patch.provider }),
    ...(patch.model === undefined ? {} : { model: patch.model }),
    ...(patch.hue === undefined ? {} : { hue: patch.hue }),
    ...(patch.pattern === undefined ? {} : { pattern: patch.pattern }),
  };
}

function AgentFormFields({
  form,
  setForm,
  answers,
  update,
  workspaceId,
  error,
  saved,
  pending,
  onSubmit,
}: {
  form: AgentForm;
  setForm: Dispatch<SetStateAction<AgentForm>>;
  answers: AgentAnswers;
  update: (patch: Partial<AgentAnswers>) => void;
  workspaceId: string;
  error: string | undefined;
  saved: boolean;
  pending: boolean;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Field
        id="agent-edit-name"
        label="Nom"
        value={form.name}
        onChange={(name) => update({ name })}
        maxLength={64}
      />
      <Field
        id="agent-edit-description"
        label="Description"
        value={form.description}
        onChange={(description) =>
          setForm((current) => ({ ...current, description }))
        }
        maxLength={280}
      />
      <AppearanceStep answers={answers} update={update} />
      <ModelStep answers={answers} update={update} workspaceId={workspaceId} />
      <label htmlFor="agent-edit-body" className={fieldClass}>
        Corps du fichier .md
        <textarea
          id="agent-edit-body"
          value={form.body}
          onChange={(event) => {
            const body = event.target.value;
            setForm((current) => ({ ...current, body }));
          }}
          maxLength={20000}
          rows={12}
          className="w-full rounded-md border border-line bg-sunken px-3 py-2 font-mono text-sm font-normal text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </label>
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
      <Button onClick={onSubmit} disabled={pending} className="self-start">
        {pending ? "Enregistrement…" : "Enregistrer"}
      </Button>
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

  function update(patch: Partial<AgentAnswers>) {
    setSaved(false);
    setForm((current) => ({ ...current, ...agentPatch(patch) }));
  }

  async function submit() {
    setError(undefined);
    setSaved(false);
    const parsed = parseUpdate(buildUpdateInput(form));
    if (!parsed.success) {
      setError("Vérifiez le nom, le fournisseur, le modèle et l’apparence.");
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

  const answers = answersFor(detail, form);

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4">
      <AgentIdentity
        detail={detail}
        onSendDm={() => void sendDm()}
        sending={openDm.isPending}
      />
      <AgentFormFields
        form={form}
        setForm={setForm}
        answers={answers}
        update={update}
        workspaceId={detail.workspaceId}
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
