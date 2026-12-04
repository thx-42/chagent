import {
  type AgentAppearance,
  type ApplyProfile,
  agentDetailSchema,
  applyProfileSchema,
} from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";
import { CatStudio } from "../avatar/cat-studio.tsx";
import { ApiError, api } from "../lib/api.ts";
import { useHandleAvailability } from "../onboarding/queries.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";

type Identity = { name: string; handle: string; appearance: AgentAppearance };

function useApply(agentId: string, onApplied: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: ApplyProfile) =>
      api(
        `/api/agents/${encodeURIComponent(agentId)}/profile`,
        agentDetailSchema,
        { body },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      onApplied();
    },
  });
}

function handleStatus(handle: string, current: string, available?: boolean) {
  if (handle === current) return "";
  if (available === undefined) return "";
  return available ? "disponible" : "déjà pris";
}

function Field({
  label,
  value,
  note,
  onChange,
}: {
  label: string;
  value: string;
  note?: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-semibold">
      {label}
      <Input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={64}
        autoComplete="off"
        spellCheck={false}
        className="font-normal"
      />
      {note ? (
        <span role="status" className="text-xs font-normal text-muted">
          {note}
        </span>
      ) : null}
    </label>
  );
}

function failureText(failure: unknown): string | undefined {
  if (failure === null) return undefined;
  if (failure instanceof ApiError) return failure.message;
  return "L’enregistrement a échoué. Réessayez dans un instant.";
}

/** An agent's identity, editable, saved only when the human says so. */
export function ProposalForm({
  agentId,
  currentHandle,
  initial,
  messageId,
  onApplied,
}: {
  agentId: string;
  currentHandle: string;
  initial: Identity;
  messageId?: string;
  onApplied: () => void;
}) {
  const [name, setName] = useState(initial.name);
  const [handle, setHandle] = useState(initial.handle);
  const [appearance, setAppearance] = useState(initial.appearance);
  const [studio, setStudio] = useState(false);
  const availability = useHandleAvailability(handle);
  const apply = useApply(agentId, onApplied);
  const body = applyProfileSchema.safeParse({
    name,
    handle,
    appearance,
    ...(messageId === undefined ? {} : { messageId }),
  });
  const status = handleStatus(
    handle,
    currentHandle,
    availability.data?.available,
  );
  const error = failureText(apply.error);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (body.success) apply.mutate(body.data);
  }

  return (
    <form
      onSubmit={submit}
      aria-label="Profil proposé"
      className="mt-2 flex max-w-xl flex-col gap-3 rounded-md border border-ink bg-surface p-3 shadow-hard"
    >
      <Field label="Pseudo" value={name} onChange={setName} />
      <Field
        label="@handle"
        value={handle}
        note={body.success ? status : "minuscules, chiffres ou tiret bas"}
        onChange={(value) => setHandle(value.replace(/^@/, "").toLowerCase())}
      />
      {studio ? (
        <CatStudio
          seed={handle}
          kind="agent"
          appearance={appearance}
          onChange={setAppearance}
        />
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          disabled={!body.success || status === "déjà pris" || apply.isPending}
        >
          {apply.isPending ? "Application…" : "Appliquer"}
        </Button>
        <Button variant="secondary" onClick={() => setStudio((open) => !open)}>
          {studio ? "Fermer le studio" : "Ouvrir le studio"}
        </Button>
      </div>
    </form>
  );
}
