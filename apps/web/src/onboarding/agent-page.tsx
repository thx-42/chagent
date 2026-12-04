import { birthResponseSchema, birthSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { ModelPicker } from "../agents/model-picker.tsx";
import { ApiError, api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";

function failureText(failure: Error | null): string | undefined {
  if (failure === null) return undefined;
  if (failure instanceof ApiError) return failure.message;
  return "La création de l’agent a échoué. Réessayez dans un instant.";
}

function useBirth(workspaceId: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { provider: string; model: string }) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agents/birth`,
        birthResponseSchema,
        { body },
      ),
    onSuccess: async ({ threadId }) => {
      await queryClient.invalidateQueries();
      await navigate({
        to: "/bienvenue/$workspaceId/naissance/$threadId",
        params: { workspaceId, threadId },
      });
    },
  });
}

/** All an agent needs before it can talk: the model that makes it think. */
export function AgentPage() {
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const [choice, setChoice] = useState({ provider: "", model: "" });
  const birth = useBirth(workspaceId);
  const body = birthSchema.safeParse(choice);
  const error = failureText(birth.error);

  return (
    <OnboardingLayout step={3} title="Un nouvel agent">
      <p className="text-sm text-muted">
        Choisis le modèle qui le fera penser. Le reste, vous le déciderez
        ensemble en discutant. Prends un modèle capable d’appeler des outils.
      </p>
      <ModelPicker
        workspaceId={workspaceId}
        provider={choice.provider}
        model={choice.model}
        onChange={(patch) => setChoice((now) => ({ ...now, ...patch }))}
      />
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        disabled={!body.success || birth.isPending}
        onClick={() => body.success && birth.mutate(body.data)}
      >
        {birth.isPending ? "Création…" : "Faire sa connaissance"}
      </Button>
    </OnboardingLayout>
  );
}
