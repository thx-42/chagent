import { type Birth, birthResponseSchema, birthSchema } from "@chagent/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ModelPicker } from "../agents/model-picker.tsx";
import { i18n } from "../i18n/i18n.ts";
import { ApiError, api } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import { KindChoice } from "./kind-choice.tsx";
import { OnboardingLayout } from "./onboarding-layout.tsx";

function failureText(failure: Error | null): string | undefined {
  if (failure === null) return undefined;
  if (failure instanceof ApiError) return failure.message;
  return i18n.t("onboarding:agent.createFailed");
}

function useBirth(workspaceId: string) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: Birth) =>
      api(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/agents/birth`,
        birthResponseSchema,
        { body },
      ),
    onSuccess: async ({ threadId }) => {
      await queryClient.invalidateQueries();
      await navigate({
        to: "/welcome/$workspaceId/birth/$threadId",
        params: { workspaceId, threadId },
      });
    },
  });
}

/** All an agent needs before it can talk: the model that makes it think. */
export function AgentPage() {
  const { t } = useTranslation("onboarding");
  const params = useParams({ strict: false });
  const workspaceId = params.workspaceId ?? "";
  const [choice, setChoice] = useState({
    provider: "",
    model: "",
    personal: false,
  });
  const birth = useBirth(workspaceId);
  const body = birthSchema.safeParse(choice);
  const error = failureText(birth.error);

  return (
    <OnboardingLayout step={3} title={t("agent.title")}>
      <p className="text-sm text-muted">{t("agent.intro")}</p>
      <KindChoice
        personal={choice.personal}
        onChange={(personal) => setChoice((now) => ({ ...now, personal }))}
      />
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
        {birth.isPending ? t("agent.creating") : t("agent.submit")}
      </Button>
    </OnboardingLayout>
  );
}
