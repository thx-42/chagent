import {
  type CreateAgent,
  createAgentResponseSchema,
  createAgentSchema,
} from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { ApiError, api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import {
  type AgentAnswers,
  buildAgent,
  initialAgentAnswers,
} from "./agent-draft.ts";
import { AgentPreview } from "./agent-preview.tsx";
import { AgentStep } from "./agent-steps.tsx";
import { markArrival } from "./arrival.ts";
import { OnboardingLayout } from "./onboarding-layout.tsx";

const STEP_TITLES = [
  "Comment s’appelle ton agent ?",
  "À quoi doit-il t’aider ?",
  "Sa personnalité",
  "Ce qu’il doit savoir sur toi",
  "Son modèle",
  "Son apparence",
] as const;

const STEP_COUNT = STEP_TITLES.length;

function errorMessage(failure: unknown): string {
  if (failure instanceof ApiError) return failure.message;
  if (failure instanceof Error) return failure.message;
  return "La création de l’agent a échoué. Réessayez dans un instant.";
}

function StepActions({
  step,
  pending,
  onPrevious,
  onNext,
  onSubmit,
}: {
  step: number;
  pending: boolean;
  onPrevious: () => void;
  onNext: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex justify-between gap-2">
      <Button variant="secondary" disabled={step === 0} onClick={onPrevious}>
        ‹ Précédent
      </Button>
      {step === STEP_COUNT - 1 ? (
        <Button onClick={onSubmit} disabled={pending}>
          {pending ? "Création…" : "Créer l’agent"}
        </Button>
      ) : (
        <Button onClick={onNext}>Suivant ›</Button>
      )}
    </div>
  );
}

export function AgentPage() {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const navigate = useNavigate();
  const [answers, setAnswers] = useState<AgentAnswers>(initialAgentAnswers);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string>();
  const mutation = useMutation({
    mutationFn: (body: CreateAgent) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agents`,
        createAgentResponseSchema,
        { body },
      ),
    onSuccess: () => {
      markArrival(localStorage);
      return navigate({ to: "/" });
    },
  });

  function update(patch: Partial<AgentAnswers>) {
    setAnswers((current) => ({ ...current, ...patch }));
  }

  async function submit() {
    setError(undefined);
    const parsed = createAgentSchema.safeParse(buildAgent(answers));
    if (!parsed.success) {
      setError(
        "Vérifie le nom, l’identifiant, les missions, le modèle et l’apparence, puis réessaye.",
      );
      return;
    }
    try {
      await mutation.mutateAsync(parsed.data);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  if (workspaceId === "") {
    return (
      <OnboardingLayout step={3} title="Premier agent">
        <p className="text-sm text-danger">
          Workspace introuvable. Revenez à l’étape précédente.
        </p>
      </OnboardingLayout>
    );
  }

  const agent = buildAgent(answers);
  return (
    <OnboardingLayout step={3} title="Premier agent">
      <div className="flex flex-col gap-4">
        <p className="font-mono text-xs uppercase tracking-wide text-muted">
          Question {step + 1} sur {STEP_COUNT}
        </p>
        <h2 className="text-lg font-semibold">{STEP_TITLES[step] ?? ""}</h2>
        <AgentStep
          step={step}
          answers={answers}
          update={update}
          workspaceId={workspaceId}
        />
        {error === undefined ? null : (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <StepActions
          step={step}
          pending={mutation.isPending}
          onPrevious={() => setStep((current) => Math.max(0, current - 1))}
          onNext={() =>
            setStep((current) => Math.min(STEP_COUNT - 1, current + 1))
          }
          onSubmit={submit}
        />
      </div>
      <AgentPreview agent={agent} />
    </OnboardingLayout>
  );
}
